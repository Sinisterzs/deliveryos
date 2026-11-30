import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Json } from '@/types/database';
import type { TenantFixture } from '../fixtures/disposable-tenant';
import { createIntegrationContext, type Client, type IntegrationContext } from './helpers';

describe('Phase 4 — Real Order Creation, Price Authority & Security', () => {
  let ctx: IntegrationContext;
  let anonClient: Client;
  let ownerBClient: Client;
  /** Loja com recebimento desabilitado. */
  let closedTenant: TenantFixture;
  /** Loja que aceita pedidos. */
  let shop: TenantFixture;

  beforeAll(async () => {
    ctx = createIntegrationContext();
    anonClient = ctx.client();
    closedTenant = await ctx.createTenant();
    shop = await ctx.createTenant({ acceptingOrders: true });
    ownerBClient = (await ctx.createMember(shop.tenantId, 'owner')).client;
  });

  afterAll(async () => {
    await ctx?.cleanup();
  });

  const createOrder = (payload: Record<string, unknown>) =>
    anonClient.rpc('create_order', { p_payload: payload as unknown as Json });

  it('recusa pedido em loja com recebimento desabilitado', async () => {
    const { error } = await createOrder({
      tenant_slug: closedTenant.slug,
      idempotency_key: 'p4-disabled',
      fulfillment_type: 'pickup',
      payment_method: 'pix_on_delivery',
      customer_name: 'Teste Fictício',
      customer_phone: '47999990001',
      items: [{ kind: 'standard', product_id: closedTenant.ids.drink, quantity: 1 }],
    });

    expect(error).not.toBeNull();
    expect(error?.message).toContain('ORDERS_DISABLED');
  });

  it('cria pedido real com pizza multi-sabor, borda, adicional, cupom e ignora preços manipulados', async () => {
    const { ids } = shop;
    const { data, error } = await createOrder({
      tenant_slug: shop.slug,
      idempotency_key: 'it-chave-p4-real',
      fulfillment_type: 'delivery',
      payment_method: 'pix_on_delivery',
      customer_name: 'Consumidor Fictício Teste',
      customer_phone: '47999991111',
      delivery_street: 'Rua Fictícia',
      delivery_number: '100',
      delivery_zone_id: ids.zone,
      coupon_code: 'DEMO10',
      // Tentativa maliciosa de manipulação de preço
      subtotal_cents: 1,
      total_cents: 1,
      items: [
        {
          kind: 'pizza',
          size_id: ids.size,
          flavor_ids: [ids.margherita, ids.calabresa],
          crust_id: ids.crust,
          extra_ids: [ids.extra],
          quantity: 1,
          unit_price_cents: 1,
        },
        { kind: 'standard', product_id: ids.drink, quantity: 1, unit_price_cents: 1 },
      ],
    });

    expect(error).toBeNull();
    const res = data as Record<string, unknown>;

    // average_flavor: (6000 + 6400)/2 = 6200 + borda 1000 + extra 700 = 7900 + refri 1200 = 9100
    expect(res.subtotal_cents).toBe(9100);
    // Cupom DEMO10: 10% de 9100 = 910
    expect(res.discount_cents).toBe(910);
    // Taxa Centro: 700
    expect(res.delivery_fee_cents).toBe(700);
    // Total: 9100 - 910 + 700 = 8890
    expect(res.total_cents).toBe(8890);
    expect(res.order_number).toBeGreaterThanOrEqual(1);

    // Verifica acompanhamento por token e atualização de status pelo proprietário
    const track = () =>
      anonClient.rpc('get_order_by_token', {
        p_slug: shop.slug,
        p_token: String(res.tracking_token),
      });
    const { data: tracked } = await track();
    expect((tracked as Record<string, unknown>).total_cents).toBe(8890);

    // Desde a 0022 nem o proprietário altera o pedido fora das RPCs.
    const { error: directErr } = await ownerBClient
      .from('orders')
      .update({ status: 'delivered', total_cents: 1 })
      .eq('id', String(res.order_id));
    expect(directErr?.message).toContain('permission denied');

    const { error: rpcErr } = await ownerBClient.rpc('transition_order_status', {
      p_order_id: String(res.order_id),
      p_to_status: 'confirmed',
      p_expected_version: 1,
    });
    expect(rpcErr).toBeNull();

    const { data: trackedUpdated } = await track();
    expect((trackedUpdated as Record<string, unknown>).status).toBe('confirmed');
  });

  it('garante idempotência em requisições simultâneas duplicadas', async () => {
    const payload = {
      tenant_slug: shop.slug,
      idempotency_key: 'p4-concurrent',
      fulfillment_type: 'pickup',
      payment_method: 'card_on_delivery',
      customer_name: 'Concorrente Teste',
      customer_phone: '47999992222',
      items: [{ kind: 'standard', product_id: shop.ids.drink, quantity: 1 }],
    };

    const [r1, r2] = await Promise.all([createOrder(payload), createOrder(payload)]);

    expect(r1.error).toBeNull();
    expect(r2.error).toBeNull();
    const d1 = r1.data as Record<string, unknown>;
    const d2 = r2.data as Record<string, unknown>;
    expect(d1.order_id).toBe(d2.order_id);
  });

  it('rejeita mistura de tenants, excesso de sabores, quantidade negativa e produto indisponível', async () => {
    const { ids } = shop;
    const base = {
      tenant_slug: shop.slug,
      fulfillment_type: 'pickup',
      payment_method: 'cash',
      customer_name: 'Validação Teste',
      customer_phone: '47999993333',
    };

    const cross = await createOrder({
      ...base,
      idempotency_key: 'it-chave-cross',
      items: [{ kind: 'combo', product_id: closedTenant.ids.combo, quantity: 1 }],
    });
    expect(cross.error?.message).toContain('CROSS_TENANT_REFERENCE');

    // Média permite até 2 sabores, enviando 3
    const excess = await createOrder({
      ...base,
      idempotency_key: 'it-chave-excess',
      items: [
        {
          kind: 'pizza',
          size_id: ids.size,
          flavor_ids: [ids.margherita, ids.calabresa, ids.chocolate],
          quantity: 1,
        },
      ],
    });
    expect(excess.error?.message).toContain('FLAVOR_LIMIT_EXCEEDED');

    const negQty = await createOrder({
      ...base,
      idempotency_key: 'it-chave-neg',
      items: [{ kind: 'standard', product_id: ids.drink, quantity: -2 }],
    });
    expect(negQty.error?.message).toContain('INVALID_QUANTITY');

    const setAvailable = (is_available: boolean) =>
      ctx.admin.from('products').update({ is_available }).eq('id', ids.drink);
    await setAvailable(false);
    const unavail = await createOrder({
      ...base,
      idempotency_key: 'it-chave-unavail',
      items: [{ kind: 'standard', product_id: ids.drink, quantity: 1 }],
    });
    expect(unavail.error?.message).toContain('PRODUCT_UNAVAILABLE');
    await setAvailable(true);
  });

  it('rejeita loja fechada, loja suspensa e zona de entrega inválida', async () => {
    const base = {
      tenant_slug: shop.slug,
      fulfillment_type: 'pickup',
      payment_method: 'pix_on_delivery',
      customer_name: 'Status Teste',
      customer_phone: '47999994444',
      items: [{ kind: 'standard', product_id: shop.ids.drink, quantity: 1 }],
    };

    const badZone = await createOrder({
      ...base,
      fulfillment_type: 'delivery',
      delivery_street: 'Rua X',
      delivery_number: '10',
      delivery_zone_id: '00000000-0000-4000-a000-000000000999',
      idempotency_key: 'it-chave-zone',
    });
    expect(badZone.error?.message).toContain('INVALID_DELIVERY_ZONE');

    const setOpen = (is_manually_open: boolean) =>
      ctx.admin.from('tenants').update({ is_manually_open }).eq('id', shop.tenantId);
    await setOpen(false);
    const closed = await createOrder({ ...base, idempotency_key: 'it-chave-closed' });
    expect(closed.error?.message).toContain('STORE_CLOSED');
    await setOpen(true);

    await ctx.admin
      .from('subscriptions')
      .update({ status: 'suspended' })
      .eq('tenant_id', shop.tenantId);
    const suspended = await createOrder({ ...base, idempotency_key: 'it-chave-susp' });
    expect(suspended.error?.message).toContain('TENANT_SUSPENDED');
  });
});
