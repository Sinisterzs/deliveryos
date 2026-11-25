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

const TENANT_B_ID = '00000000-0000-4000-a000-000000000002'; // forno-sul-demo (usado para testes)

const TENANT_B_SIZE_MEDIA = '20000000-0000-4000-a000-000000000102'; // Média (6000, max 2)
const TENANT_B_FLAV_MARGHERITA = '30000000-0000-4000-a000-000000000101'; // 6000
const TENANT_B_FLAV_CALABRESA = '30000000-0000-4000-a000-000000000102'; // 6400
const TENANT_B_FLAV_CHOC = '30000000-0000-4000-a000-000000000103'; // 6600
const TENANT_B_CRUST_CATUPIRY = '70000000-0000-4000-a000-000000000102'; // 1000
const TENANT_B_EXTRA_BACON = '80000000-0000-4000-a000-000000000101'; // 700
const TENANT_B_PROD_REFRI = '40000000-0000-4000-a000-000000000103'; // 1200
const TENANT_B_ZONE_CENTRO = '90000000-0000-4000-a000-000000000101'; // 700
const TENANT_A_PROD_COMBO = '40000000-0000-4000-a000-000000000001';

const canRunLiveTests = Boolean(
  SUPABASE_URL && SUPABASE_ANON_KEY && SUPABASE_SERVICE_ROLE_KEY,
);

describe.skipIf(!canRunLiveTests)(
  'Phase 4 — Real Order Creation, Price Authority & Security (forno-sul-demo)',
  () => {
    let adminClient: SupabaseClient<Database>;
    let anonClient: SupabaseClient<Database>;
    let ownerBClient: SupabaseClient<Database>;

    const createdOrderIds: string[] = [];
    const createdUserIds: string[] = [];

    beforeAll(async () => {
      adminClient = createClient<Database>(
        SUPABASE_URL,
        SUPABASE_SERVICE_ROLE_KEY,
        { auth: { autoRefreshToken: false, persistSession: false } },
      );
      anonClient = createClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: { autoRefreshToken: false, persistSession: false } },
      );

      // Habilita temporariamente APENAS forno-sul-demo para testes reais
      await adminClient
        .from('tenants')
        .update({ accepting_orders: true, is_manually_open: true })
        .eq('id', TENANT_B_ID);

      // Cria ownerB para testar transição de status autenticada
      const suffix = Date.now().toString(36);
      const email = `p4-owner-b-${suffix}@deliveryos.test`;
      const password = `TestPass!${suffix}99`;
      const { data: created } = await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      });
      if (created.user) {
        createdUserIds.push(created.user.id);
        await adminClient.from('tenant_members').insert({
          tenant_id: TENANT_B_ID,
          user_id: created.user.id,
          role: 'owner',
          is_active: true,
        });
        ownerBClient = createClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY, {
          auth: { autoRefreshToken: false, persistSession: false },
        });
        await ownerBClient.auth.signInWithPassword({ email, password });
      }
    });

    afterAll(async () => {
      // Sempre restaura forno-sul-demo para estado seguro padrão
      await adminClient
        .from('tenants')
        .update({ accepting_orders: false, is_manually_open: true })
        .eq('id', TENANT_B_ID);
      await adminClient
        .from('subscriptions')
        .update({ status: 'active' })
        .eq('tenant_id', TENANT_B_ID);
      await adminClient
        .from('products')
        .update({ is_available: true })
        .eq('id', TENANT_B_PROD_REFRI);

      if (createdOrderIds.length > 0) {
        await adminClient.from('orders').delete().in('id', createdOrderIds);
      }
      await adminClient
        .from('order_rate_limits')
        .delete()
        .eq('tenant_id', TENANT_B_ID);

      for (const uid of createdUserIds) {
        await adminClient.auth.admin.deleteUser(uid);
      }
    });

    it('mantém campos-pizza com recebimento de pedidos desabilitado', async () => {
      const { error } = await anonClient.rpc('create_order', {
        p_payload: {
          tenant_slug: 'campos-pizza',
          idempotency_key: `cp-disabled-${Date.now()}`,
          fulfillment_type: 'pickup',
          payment_method: 'pix_on_delivery',
          customer_name: 'Teste Fictício',
          customer_phone: '47999990001',
          items: [
            {
              kind: 'combo',
              product_id: TENANT_A_PROD_COMBO,
              quantity: 1,
            },
          ],
        } as unknown as Json,
      });

      expect(error).not.toBeNull();
      expect(error?.message).toContain('ORDERS_DISABLED');
    });

    it('cria pedido real com pizza multi-sabor, borda, adicional, cupom e ignora preços manipulados', async () => {
      const idempKey = `p4-real-${Date.now()}`;
      const { data, error } = await anonClient.rpc('create_order', {
        p_payload: {
          tenant_slug: 'forno-sul-demo',
          idempotency_key: idempKey,
          fulfillment_type: 'delivery',
          payment_method: 'pix_on_delivery',
          customer_name: 'Consumidor Fictício Teste',
          customer_phone: '47999991111',
          delivery_street: 'Rua Fictícia',
          delivery_number: '100',
          delivery_zone_id: TENANT_B_ZONE_CENTRO,
          coupon_code: 'DEMO10',
          // Tentativa maliciosa de manipulação de preço
          subtotal_cents: 1,
          total_cents: 1,
          items: [
            {
              kind: 'pizza',
              size_id: TENANT_B_SIZE_MEDIA,
              flavor_ids: [TENANT_B_FLAV_MARGHERITA, TENANT_B_FLAV_CALABRESA],
              crust_id: TENANT_B_CRUST_CATUPIRY,
              extra_ids: [TENANT_B_EXTRA_BACON],
              quantity: 1,
              unit_price_cents: 1,
            },
            {
              kind: 'standard',
              product_id: TENANT_B_PROD_REFRI,
              quantity: 1,
              unit_price_cents: 1,
            },
          ],
        } as unknown as Json,
      });

      expect(error).toBeNull();
      const res = data as Record<string, unknown>;
      createdOrderIds.push(String(res.order_id));

      // forno-sul-demo usa average_flavor: (6000 + 6400)/2 = 6200 + borda 1000 + extra 700 = 7900 + refri 1200 = 9100
      expect(res.subtotal_cents).toBe(9100);
      // Cupom DEMO10: 10% de 9100 = 910
      expect(res.discount_cents).toBe(910);
      // Taxa Centro BC: 700
      expect(res.delivery_fee_cents).toBe(700);
      // Total: 9100 - 910 + 700 = 8890
      expect(res.total_cents).toBe(8890);
      expect(res.order_number).toBeGreaterThanOrEqual(1);

      // Verifica acompanhamento por token e atualização de status por ownerB
      const { data: tracked } = await anonClient.rpc('get_order_by_token', {
        p_slug: 'forno-sul-demo',
        p_token: String(res.tracking_token),
      });
      expect((tracked as Record<string, unknown>).total_cents).toBe(8890);

      await ownerBClient
        .from('orders')
        .update({ status: 'confirmed' })
        .eq('id', String(res.order_id));

      const { data: trackedUpdated } = await anonClient.rpc(
        'get_order_by_token',
        {
          p_slug: 'forno-sul-demo',
          p_token: String(res.tracking_token),
        },
      );
      expect((trackedUpdated as Record<string, unknown>).status).toBe(
        'confirmed',
      );
    });

    it('garante idempotência em requisições simultâneas duplicadas', async () => {
      const idempKey = `p4-concurrent-${Date.now()}`;
      const payload = {
        tenant_slug: 'forno-sul-demo',
        idempotency_key: idempKey,
        fulfillment_type: 'pickup',
        payment_method: 'card_on_delivery',
        customer_name: 'Concorrente Teste',
        customer_phone: '47999992222',
        items: [
          {
            kind: 'standard',
            product_id: TENANT_B_PROD_REFRI,
            quantity: 1,
          },
        ],
      } as unknown as Json;

      const [r1, r2] = await Promise.all([
        anonClient.rpc('create_order', { p_payload: payload }),
        anonClient.rpc('create_order', { p_payload: payload }),
      ]);

      expect(r1.error).toBeNull();
      expect(r2.error).toBeNull();
      const d1 = r1.data as Record<string, unknown>;
      const d2 = r2.data as Record<string, unknown>;
      expect(d1.order_id).toBe(d2.order_id);
      createdOrderIds.push(String(d1.order_id));
    });

    it('rejeita mistura de tenants, excesso de sabores, quantidade negativa e produto indisponível', async () => {
      const base = {
        tenant_slug: 'forno-sul-demo',
        fulfillment_type: 'pickup',
        payment_method: 'cash',
        customer_name: 'Validação Teste',
        customer_phone: '47999993333',
      };

      // Mistura de tenant
      const cross = await anonClient.rpc('create_order', {
        p_payload: {
          ...base,
          idempotency_key: `cross-${Date.now()}`,
          items: [{ kind: 'combo', product_id: TENANT_A_PROD_COMBO, quantity: 1 }],
        } as unknown as Json,
      });
      expect(cross.error?.message).toContain('CROSS_TENANT_REFERENCE');

      // Excesso de sabores (Média permite até 2, enviando 3)
      const excess = await anonClient.rpc('create_order', {
        p_payload: {
          ...base,
          idempotency_key: `excess-${Date.now()}`,
          items: [
            {
              kind: 'pizza',
              size_id: TENANT_B_SIZE_MEDIA,
              flavor_ids: [
                TENANT_B_FLAV_MARGHERITA,
                TENANT_B_FLAV_CALABRESA,
                TENANT_B_FLAV_CHOC,
              ],
              quantity: 1,
            },
          ],
        } as unknown as Json,
      });
      expect(excess.error?.message).toContain('FLAVOR_LIMIT_EXCEEDED');

      // Quantidade negativa
      const negQty = await anonClient.rpc('create_order', {
        p_payload: {
          ...base,
          idempotency_key: `neg-${Date.now()}`,
          items: [{ kind: 'standard', product_id: TENANT_B_PROD_REFRI, quantity: -2 }],
        } as unknown as Json,
      });
      expect(negQty.error?.message).toContain('INVALID_QUANTITY');

      // Produto indisponível
      await adminClient
        .from('products')
        .update({ is_available: false })
        .eq('id', TENANT_B_PROD_REFRI);

      const unavail = await anonClient.rpc('create_order', {
        p_payload: {
          ...base,
          idempotency_key: `unavail-${Date.now()}`,
          items: [{ kind: 'standard', product_id: TENANT_B_PROD_REFRI, quantity: 1 }],
        } as unknown as Json,
      });
      expect(unavail.error?.message).toContain('PRODUCT_UNAVAILABLE');

      await adminClient
        .from('products')
        .update({ is_available: true })
        .eq('id', TENANT_B_PROD_REFRI);
    });

    it('rejeita loja fechada, loja suspensa e zona de entrega inválida', async () => {
      const base = {
        tenant_slug: 'forno-sul-demo',
        fulfillment_type: 'pickup',
        payment_method: 'pix_on_delivery',
        customer_name: 'Status Teste',
        customer_phone: '47999994444',
        items: [{ kind: 'standard', product_id: TENANT_B_PROD_REFRI, quantity: 1 }],
      };

      // Zona inválida
      const badZone = await anonClient.rpc('create_order', {
        p_payload: {
          ...base,
          fulfillment_type: 'delivery',
          delivery_street: 'Rua X',
          delivery_number: '10',
          delivery_zone_id: '00000000-0000-4000-a000-000000000999',
          idempotency_key: `zone-${Date.now()}`,
        } as unknown as Json,
      });
      expect(badZone.error?.message).toContain('INVALID_DELIVERY_ZONE');

      // Loja fechada
      await adminClient
        .from('tenants')
        .update({ is_manually_open: false })
        .eq('id', TENANT_B_ID);

      const closed = await anonClient.rpc('create_order', {
        p_payload: { ...base, idempotency_key: `closed-${Date.now()}` } as unknown as Json,
      });
      expect(closed.error?.message).toContain('STORE_CLOSED');

      await adminClient
        .from('tenants')
        .update({ is_manually_open: true })
        .eq('id', TENANT_B_ID);

      // Loja suspensa
      await adminClient
        .from('subscriptions')
        .update({ status: 'suspended' })
        .eq('tenant_id', TENANT_B_ID);

      const suspended = await anonClient.rpc('create_order', {
        p_payload: { ...base, idempotency_key: `susp-${Date.now()}` } as unknown as Json,
      });
      expect(suspended.error?.message).toContain('TENANT_SUSPENDED');

      await adminClient
        .from('subscriptions')
        .update({ status: 'active' })
        .eq('tenant_id', TENANT_B_ID);
    });
  },
);
