import fs from 'node:fs';
import path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Database, Json } from '@/types/database';

function loadEnvFile(filename: string) {
  const fullPath = path.resolve(process.cwd(), filename);
  if (!fs.existsSync(fullPath)) return;
  const lines = fs.readFileSync(fullPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    const value = trimmed.slice(eqIndex + 1).trim();
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

loadEnvFile('.env.local');
loadEnvFile('.env.test.local');

const SUPABASE_URL = process.env.VITE_SUPABASE_URL ?? '';
const SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY ?? '';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';

const TENANT_A_ID = '00000000-0000-4000-a000-000000000001';
const TENANT_B_ID = '00000000-0000-4000-a000-000000000002';
const TENANT_B_PROD_REFRI = '40000000-0000-4000-a000-000000000103';

const canRun = Boolean(
  SUPABASE_URL && SUPABASE_ANON_KEY && SUPABASE_SERVICE_ROLE_KEY,
);

describe.skipIf(!canRun)(
  'Phase 5 — Admin Status Machine, RBAC & Platform Lock Security',
  () => {
    let adminClient: SupabaseClient<Database>;
    let anonClient: SupabaseClient<Database>;
    let ownerAClient: SupabaseClient<Database>;
    let ownerBClient: SupabaseClient<Database>;
    let staffBClient: SupabaseClient<Database>;

    const createdUserIds: string[] = [];
    const createdOrderIds: string[] = [];

    beforeAll(async () => {
      adminClient = createClient<Database>(
        SUPABASE_URL,
        SUPABASE_SERVICE_ROLE_KEY,
        { auth: { autoRefreshToken: false, persistSession: false } },
      );
      anonClient = createClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: { autoRefreshToken: false, persistSession: false },
      });

      await adminClient
        .from('tenants')
        .update({ accepting_orders: true, is_manually_open: true })
        .eq('id', TENANT_B_ID);

      const suffix = Date.now().toString(36);
      const pw = `TestPass!${suffix}99`;

      const makeUser = async (
        email: string,
        tenantId: string,
        role: 'owner' | 'staff',
      ) => {
        const { data: u } = await adminClient.auth.admin.createUser({
          email,
          password: pw,
          email_confirm: true,
        });
        if (!u.user) throw new Error('Falha ao criar usuário');
        createdUserIds.push(u.user.id);
        await adminClient.from('tenant_members').insert({
          tenant_id: tenantId,
          user_id: u.user.id,
          role,
          is_active: true,
        });
        const client = createClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY, {
          auth: { autoRefreshToken: false, persistSession: false },
        });
        await client.auth.signInWithPassword({ email, password: pw });
        return client;
      };

      ownerAClient = await makeUser(
        `p5-own-a-${suffix}@deliveryos.test`,
        TENANT_A_ID,
        'owner',
      );
      ownerBClient = await makeUser(
        `p5-own-b-${suffix}@deliveryos.test`,
        TENANT_B_ID,
        'owner',
      );
      staffBClient = await makeUser(
        `p5-stf-b-${suffix}@deliveryos.test`,
        TENANT_B_ID,
        'staff',
      );
    });

    afterAll(async () => {
      await adminClient
        .from('tenants')
        .update({ accepting_orders: false, is_manually_open: true })
        .eq('id', TENANT_B_ID);
      if (createdOrderIds.length > 0) {
        await adminClient.from('orders').delete().in('id', createdOrderIds);
      }
      await adminClient
        .from('order_rate_limits')
        .delete()
        .eq('tenant_id', TENANT_B_ID);
      for (const id of createdUserIds) {
        await adminClient.auth.admin.deleteUser(id);
      }
    });

    it('valida transições de status, controle de concorrência e bloqueio cross-tenant', async () => {
      const { data: created } = await anonClient.rpc('create_order', {
        p_payload: {
          tenant_slug: 'forno-sul-demo',
          idempotency_key: `p5-flow-${Date.now()}`,
          fulfillment_type: 'pickup',
          payment_method: 'pix_on_delivery',
          customer_name: 'Cliente Fase 5',
          customer_phone: '47999997777',
          items: [
            {
              kind: 'standard',
              product_id: TENANT_B_PROD_REFRI,
              quantity: 1,
            },
          ],
        } as unknown as Json,
      });

      const order = created as Record<string, unknown>;
      const orderId = String(order.order_id);
      const token = String(order.tracking_token);
      createdOrderIds.push(orderId);

      // ownerA não pode alterar pedido do Tenant B
      const { error: crossErr } = await ownerAClient.rpc(
        'transition_order_status',
        {
          p_order_id: orderId,
          p_to_status: 'confirmed',
          p_expected_version: 1,
        },
      );
      expect(crossErr?.message).toContain('UNAUTHORIZED');

      // Transição inválida (pending_confirmation -> delivered)
      const { error: invalidErr } = await ownerBClient.rpc(
        'transition_order_status',
        {
          p_order_id: orderId,
          p_to_status: 'delivered',
          p_expected_version: 1,
        },
      );
      expect(invalidErr?.message).toContain('INVALID_STATUS_TRANSITION');

      // staffB aceita o pedido (version 1 -> 2)
      const { data: accepted, error: accErr } = await staffBClient.rpc(
        'transition_order_status',
        {
          p_order_id: orderId,
          p_to_status: 'confirmed',
          p_expected_version: 1,
          p_estimated_minutes: 30,
        },
      );
      expect(accErr).toBeNull();
      expect((accepted as Record<string, unknown>).version).toBe(2);

      // Versão desatualizada rejeitada (concorrência)
      const { error: staleErr } = await ownerBClient.rpc(
        'transition_order_status',
        {
          p_order_id: orderId,
          p_to_status: 'preparing',
          p_expected_version: 1,
        },
      );
      expect(staleErr?.message).toContain('CONCURRENT_MODIFICATION');

      // Cancelamento sem motivo rejeitado
      const { error: noReasonErr } = await ownerBClient.rpc(
        'transition_order_status',
        {
          p_order_id: orderId,
          p_to_status: 'cancelled',
          p_expected_version: 2,
        },
      );
      expect(noReasonErr?.message).toContain('CANCELLATION_REASON_REQUIRED');

      // Reflete no acompanhamento público
      const { data: tracked } = await anonClient.rpc('get_order_by_token', {
        p_slug: 'forno-sul-demo',
        p_token: token,
      });
      expect((tracked as Record<string, unknown>).status).toBe('confirmed');
    });

    it('impede proprietário de contornar bloqueios da plataforma (accepting_orders)', async () => {
      const { error } = await ownerAClient
        .from('tenants')
        .update({ accepting_orders: true })
        .eq('id', TENANT_A_ID);

      expect(error).not.toBeNull();
      expect(error?.message).toContain('PLATFORM_LOCK_BYPASS_DENIED');
    });

    it('impede operador (staff) de criar convites ou alterar cardápio', async () => {
      const { error: inviteErr } = await staffBClient
        .from('tenant_invites')
        .insert({
          tenant_id: TENANT_B_ID,
          email: 'invasor@test.com',
          role: 'owner',
        });
      expect(inviteErr).not.toBeNull();

      const { error: catErr } = await staffBClient.from('categories').insert({
        tenant_id: TENANT_B_ID,
        slug: `staff-hack-${Date.now()}`,
        name: 'Hack',
      });
      expect(catErr).not.toBeNull();
    });
  },
);
