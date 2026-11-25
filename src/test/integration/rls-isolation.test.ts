import fs from 'node:fs';
import path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Database } from '@/types/database';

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

const canRunLiveTests = Boolean(
  SUPABASE_URL && SUPABASE_ANON_KEY && SUPABASE_SERVICE_ROLE_KEY,
);

describe.skipIf(!canRunLiveTests)(
  'Supabase RLS & Multi-Tenant Isolation (Live Dev)',
  () => {
    let adminClient: SupabaseClient<Database>;
    let anonClient: SupabaseClient<Database>;
    let ownerAClient: SupabaseClient<Database>;
    let ownerBClient: SupabaseClient<Database>;
    let staffAClient: SupabaseClient<Database>;

    const createdUserIds: string[] = [];
    const createdStoragePaths: string[] = [];
    let seededOrderBId: string | null = null;
    let seededOrderBToken: string | null = null;

    beforeAll(async () => {
      adminClient = createClient<Database>(
        SUPABASE_URL,
        SUPABASE_SERVICE_ROLE_KEY,
        { auth: { autoRefreshToken: false, persistSession: false } },
      );
      anonClient = createClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: { autoRefreshToken: false, persistSession: false },
      });

      const suffix = Date.now().toString(36);
      const password = `TestPass!${suffix}99`;

      const createAndSignIn = async (
        email: string,
        tenantId: string,
        role: 'owner' | 'staff',
      ) => {
        const { data: created, error: createErr } =
          await adminClient.auth.admin.createUser({
            email,
            password,
            email_confirm: true,
          });
        if (createErr || !created.user) {
          throw new Error(`Falha ao criar usuário de teste: ${createErr?.message}`);
        }
        createdUserIds.push(created.user.id);

        const { error: memberErr } = await adminClient
          .from('tenant_members')
          .insert({
            tenant_id: tenantId,
            user_id: created.user.id,
            role,
            is_active: true,
          });
        if (memberErr) {
          throw new Error(`Falha ao vincular membro: ${memberErr.message}`);
        }

        const userClient = createClient<Database>(
          SUPABASE_URL,
          SUPABASE_ANON_KEY,
          { auth: { autoRefreshToken: false, persistSession: false } },
        );
        const { error: signInErr } = await userClient.auth.signInWithPassword({
          email,
          password,
        });
        if (signInErr) {
          throw new Error(`Falha ao autenticar usuário de teste: ${signInErr.message}`);
        }
        return userClient;
      };

      ownerAClient = await createAndSignIn(
        `owner-a-${suffix}@deliveryos.test`,
        TENANT_A_ID,
        'owner',
      );
      ownerBClient = await createAndSignIn(
        `owner-b-${suffix}@deliveryos.test`,
        TENANT_B_ID,
        'owner',
      );
      staffAClient = await createAndSignIn(
        `staff-a-${suffix}@deliveryos.test`,
        TENANT_A_ID,
        'staff',
      );

      // Criar um pedido de teste no Tenant B via service_role para testar isolamento
      const { data: orderB } = await adminClient
        .from('orders')
        .insert({
          tenant_id: TENANT_B_ID,
          order_number: 999999,
          idempotency_key: `test-iso-${suffix}`,
          customer_name: 'Cliente Isolado B',
          customer_phone: '47999990000',
          fulfillment_type: 'pickup',
          payment_method: 'pix_on_delivery',
          subtotal_cents: 5800,
          total_cents: 5800,
        })
        .select('id, tracking_token')
        .single();
      seededOrderBId = orderB?.id ?? null;
      seededOrderBToken = orderB?.tracking_token ?? null;
    });

    afterAll(async () => {
      if (seededOrderBId) {
        await adminClient.from('orders').delete().eq('id', seededOrderBId);
      }
      if (createdStoragePaths.length > 0) {
        await adminClient.storage
          .from('tenant-assets')
          .remove(createdStoragePaths);
      }
      for (const userId of createdUserIds) {
        await adminClient.auth.admin.deleteUser(userId);
      }
    });

    it('permite leitura pública apenas do catálogo e bloqueia pedidos/assinaturas/membros', async () => {
      const { data: tenants } = await anonClient
        .from('tenants')
        .select('slug, accepting_orders')
        .in('slug', ['campos-pizza', 'forno-sul-demo']);

      expect(tenants).toHaveLength(2);
      expect(tenants?.every((t) => t.accepting_orders === false)).toBe(true);

      const { data: orders } = await anonClient.from('orders').select('id');
      expect(orders ?? []).toHaveLength(0);

      const { data: subs } = await anonClient
        .from('subscriptions')
        .select('id');
      expect(subs ?? []).toHaveLength(0);

      const { error: insertOrderErr } = await anonClient.from('orders').insert({
        tenant_id: TENANT_A_ID,
        idempotency_key: 'anon-hack',
        customer_name: 'Anon',
        customer_phone: '00000000',
        fulfillment_type: 'pickup',
        payment_method: 'cash',
        subtotal_cents: 100,
        total_cents: 100,
      });
      expect(insertOrderErr).not.toBeNull();
    });

    it('mantém recebimento de pedidos reais desabilitado (can_tenant_accept_orders = false)', async () => {
      const { data: canA } = await anonClient.rpc('can_tenant_accept_orders', {
        p_tenant_id: TENANT_A_ID,
      });
      const { data: canB } = await anonClient.rpc('can_tenant_accept_orders', {
        p_tenant_id: TENANT_B_ID,
      });
      expect(canA).toBe(false);
      expect(canB).toBe(false);
    });

    it('impede owner do Tenant A de ler pedidos ou alterar dados do Tenant B', async () => {
      const { data: ordersBForOwnerA } = await ownerAClient
        .from('orders')
        .select('id')
        .eq('tenant_id', TENANT_B_ID);
      expect(ordersBForOwnerA ?? []).toHaveLength(0);

      // ownerB autenticado consegue ler o pedido do próprio estabelecimento
      const { data: ordersBForOwnerB } = await ownerBClient
        .from('orders')
        .select('id')
        .eq('tenant_id', TENANT_B_ID);
      expect(ordersBForOwnerB?.length).toBeGreaterThanOrEqual(1);

      const { data: updatedRows, error: updateTenantBErr } = await ownerAClient
        .from('tenants')
        .update({ name: 'Invadido' })
        .eq('id', TENANT_B_ID)
        .select('id');
      expect(updateTenantBErr).toBeNull();
      expect(updatedRows ?? []).toHaveLength(0);

      // Verifica via ownerB autenticado que o nome do Tenant B permanece intacto
      const { data: tenantBCheck } = await ownerBClient
        .from('tenants')
        .select('name')
        .eq('id', TENANT_B_ID)
        .single();
      expect(tenantBCheck?.name).toBe('Forno Sul Pizzaria (Demo)');
    });

    it('impede staff do Tenant A de alterar catálogo e impede escalação para superadmin', async () => {
      const { error: staffCatErr } = await staffAClient
        .from('categories')
        .insert({
          tenant_id: TENANT_A_ID,
          slug: 'hack-staff',
          name: 'Hack Staff',
        });
      expect(staffCatErr).not.toBeNull();

      const { data: me } = await ownerAClient.auth.getUser();
      const { error: escErr } = await ownerAClient
        .from('profiles')
        .update({ is_superadmin: true })
        .eq('id', me.user?.id ?? '');
      expect(escErr).not.toBeNull();
    });

    it('isola uploads de Storage por prefixo tenant_id', async () => {
      const samplePng = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
      const validPath = `${TENANT_A_ID}/products/teste-${Date.now()}.png`;
      const crossTenantPath = `${TENANT_B_ID}/products/invasao-${Date.now()}.png`;

      const { error: okErr } = await ownerAClient.storage
        .from('tenant-assets')
        .upload(validPath, samplePng, { contentType: 'image/png' });
      expect(okErr).toBeNull();
      createdStoragePaths.push(validPath);

      const { error: deniedErr } = await ownerAClient.storage
        .from('tenant-assets')
        .upload(crossTenantPath, samplePng, { contentType: 'image/png' });
      expect(deniedErr).not.toBeNull();

      // ownerB consegue ler/gravar apenas no próprio prefixo
      const validBPath = `${TENANT_B_ID}/products/teste-b-${Date.now()}.png`;
      const { error: okBErr } = await ownerBClient.storage
        .from('tenant-assets')
        .upload(validBPath, samplePng, { contentType: 'image/png' });
      expect(okBErr).toBeNull();
      createdStoragePaths.push(validBPath);
    });

    it('permite owner do Tenant A gerenciar apenas seu próprio catálogo', async () => {
      const tempSlug = `temp-cat-${Date.now()}`;
      const { data: createdCat, error: createOwnErr } = await ownerAClient
        .from('categories')
        .insert({
          tenant_id: TENANT_A_ID,
          slug: tempSlug,
          name: 'Categoria Temporária A',
        })
        .select('id')
        .single();
      expect(createOwnErr).toBeNull();
      expect(createdCat?.id).toBeTruthy();

      if (createdCat?.id) {
        const { error: delOwnErr } = await ownerAClient
          .from('categories')
          .delete()
          .eq('id', createdCat.id);
        expect(delOwnErr).toBeNull();
      }

      const { error: crossInsertErr } = await ownerAClient
        .from('categories')
        .insert({
          tenant_id: TENANT_B_ID,
          slug: `hack-${Date.now()}`,
          name: 'Invasão B',
        });
      expect(crossInsertErr).not.toBeNull();
    });

    it('get_order_by_token retorna apenas dados sanitizados do token válido', async () => {
      const { data: validOrder } = await anonClient.rpc('get_order_by_token', {
        p_slug: 'forno-sul-demo',
        p_token: seededOrderBToken ?? '',
      });
      expect(validOrder).not.toBeNull();
      const orderObj = validOrder as Record<string, unknown>;
      expect(orderObj.total_cents).toBe(5800);
      expect(orderObj.customer_phone).toBeUndefined();
      expect(orderObj.delivery_street).toBeUndefined();

      const { data: invalidOrder } = await anonClient.rpc(
        'get_order_by_token',
        {
          p_slug: 'forno-sul-demo',
          p_token: 'token-inexistente',
        },
      );
      expect(invalidOrder).toBeNull();
    });
  },
);
