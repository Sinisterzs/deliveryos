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
    if (!process.env[key]) process.env[key] = value;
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
  'Phase 7 — Concurrency, Idempotency, LGPD Anonymization & Hardening',
  () => {
    let adminClient: SupabaseClient<Database>;
    let anonClient: SupabaseClient<Database>;
    let ownerBClient: SupabaseClient<Database>;
    let ownerAClient: SupabaseClient<Database>;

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
      const pw = `P7Pass!${suffix}99`;

      const makeOwner = async (email: string, tenantId: string) => {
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
          role: 'owner',
          is_active: true,
        });
        const client = createClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY, {
          auth: { autoRefreshToken: false, persistSession: false },
        });
        await client.auth.signInWithPassword({ email, password: pw });
        return client;
      };

      ownerAClient = await makeOwner(`p7-a-${suffix}@deliveryos.test`, TENANT_A_ID);
      ownerBClient = await makeOwner(`p7-b-${suffix}@deliveryos.test`, TENANT_B_ID);
    });

    afterAll(async () => {
      await adminClient
        .from('tenants')
        .update({ accepting_orders: false, is_manually_open: true })
        .eq('id', TENANT_B_ID);

      if (createdOrderIds.length > 0) {
        await adminClient.from('orders').delete().in('id', createdOrderIds);
      }
      for (const uid of createdUserIds) {
        await adminClient.auth.admin.deleteUser(uid);
      }
    });

    it('handles concurrent catalog reads and idempotent concurrent order creation without duplicates', async () => {
      // 1. 5 leituras simultâneas de catálogo
      const catalogCalls = Array.from({ length: 5 }).map(() =>
        anonClient
          .from('products')
          .select('id, name')
          .eq('tenant_id', TENANT_B_ID)
          .limit(20),
      );
      const catalogResults = await Promise.all(catalogCalls);
      for (const res of catalogResults) {
        expect(res.error).toBeNull();
      }

      // 2. 3 criações simultâneas com a mesma idempotency_key
      const idemKey = `p7-idem-${Date.now()}`;
      const payload = {
        tenant_slug: 'forno-sul-demo',
        idempotency_key: idemKey,
        customer_name: 'Cliente Concorrência',
        customer_phone: '47999991111',
        fulfillment_type: 'pickup',
        payment_method: 'pix_on_delivery',
        items: [{ kind: 'standard', product_id: TENANT_B_PROD_REFRI, quantity: 1 }],
      } as Json;

      const orderResults = await Promise.all([
        anonClient.rpc('create_order', { p_payload: payload }),
        anonClient.rpc('create_order', { p_payload: payload }),
        anonClient.rpc('create_order', { p_payload: payload }),
      ]);

      const orderIds = new Set<string>();
      for (const res of orderResults) {
        expect(res.error).toBeNull();
        const id = (res.data as { order_id: string }).order_id;
        orderIds.add(id);
      }
      expect(orderIds.size).toBe(1);
      const singleOrderId = Array.from(orderIds)[0]!;
      createdOrderIds.push(singleOrderId);

      // 3. 2 transições simultâneas com a mesma version (optimistic locking)
      const [t1, t2] = await Promise.all([
        ownerBClient.rpc('transition_order_status', {
          p_order_id: singleOrderId,
          p_to_status: 'confirmed',
          p_expected_version: 1,
        }),
        ownerBClient.rpc('transition_order_status', {
          p_order_id: singleOrderId,
          p_to_status: 'confirmed',
          p_expected_version: 1,
        }),
      ]);

      const errors = [t1.error, t2.error].filter(Boolean);
      expect(errors.length).toBe(1);
    });

    it('enforces RBAC on anonymize_order_pii and blocks anon from privileged helpers', async () => {
      const orderId = createdOrderIds[0]!;

      // Anon e Owner A não podem anonimizar pedido do Tenant B
      const anonRes = await anonClient.rpc('anonymize_order_pii', {
        p_order_id: orderId,
      });
      expect(anonRes.error).not.toBeNull();

      const crossRes = await ownerAClient.rpc('anonymize_order_pii', {
        p_order_id: orderId,
      });
      expect(crossRes.error).not.toBeNull();

      // Owner B pode anonimizar
      const okRes = await ownerBClient.rpc('anonymize_order_pii', {
        p_order_id: orderId,
      });
      expect(okRes.error).toBeNull();

      const { data: ord } = await ownerBClient
        .from('orders')
        .select('customer_name, customer_phone')
        .eq('id', orderId)
        .single();
      expect(ord?.customer_name).toBe('Cliente Anonimizado');
      expect(ord?.customer_phone).toBe('00000000000');
    });
  },
);
