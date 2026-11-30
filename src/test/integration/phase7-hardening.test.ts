import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Json } from '@/types/database';
import type { TenantFixture } from '../fixtures/disposable-tenant';
import { createIntegrationContext, type Client, type IntegrationContext } from './helpers';

describe('Phase 7 — Concurrency, Idempotency, LGPD Anonymization & Hardening', () => {
  let ctx: IntegrationContext;
  let anonClient: Client;
  let ownerBClient: Client;
  let ownerAClient: Client;
  let tenantB: TenantFixture;
  let singleOrderId = '';

  beforeAll(async () => {
    ctx = createIntegrationContext();
    anonClient = ctx.client();
    const tenantA = await ctx.createTenant();
    tenantB = await ctx.createTenant({ acceptingOrders: true });
    ownerAClient = (await ctx.createMember(tenantA.tenantId, 'owner')).client;
    ownerBClient = (await ctx.createMember(tenantB.tenantId, 'owner')).client;
  });

  afterAll(async () => {
    await ctx?.cleanup();
  });

  it('handles concurrent catalog reads and idempotent concurrent order creation without duplicates', async () => {
    // 1. 5 leituras simultâneas de catálogo
    const catalogCalls = Array.from({ length: 5 }).map(() =>
      anonClient
        .from('products')
        .select('id, name')
        .eq('tenant_id', tenantB.tenantId)
        .limit(20),
    );
    const catalogResults = await Promise.all(catalogCalls);
    for (const res of catalogResults) {
      expect(res.error).toBeNull();
    }

    // 2. 3 criações simultâneas com a mesma idempotency_key
    const payload = {
      tenant_slug: tenantB.slug,
      idempotency_key: 'it-chave-p7-idem',
      customer_name: 'Cliente Concorrência',
      customer_phone: '47999991111',
      fulfillment_type: 'pickup',
      payment_method: 'pix_on_delivery',
      items: [{ kind: 'standard', product_id: tenantB.ids.drink, quantity: 1 }],
    } as Json;

    const orderResults = await Promise.all([
      anonClient.rpc('create_order', { p_payload: payload }),
      anonClient.rpc('create_order', { p_payload: payload }),
      anonClient.rpc('create_order', { p_payload: payload }),
    ]);

    const orderIds = new Set<string>();
    for (const res of orderResults) {
      expect(res.error).toBeNull();
      orderIds.add((res.data as { order_id: string }).order_id);
    }
    expect(orderIds.size).toBe(1);
    singleOrderId = Array.from(orderIds)[0]!;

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
    // Anon e Owner A não podem anonimizar pedido do Tenant B
    const anonRes = await anonClient.rpc('anonymize_order_pii', {
      p_order_id: singleOrderId,
    });
    expect(anonRes.error).not.toBeNull();

    const crossRes = await ownerAClient.rpc('anonymize_order_pii', {
      p_order_id: singleOrderId,
    });
    expect(crossRes.error).not.toBeNull();

    // Owner B pode anonimizar
    const okRes = await ownerBClient.rpc('anonymize_order_pii', {
      p_order_id: singleOrderId,
    });
    expect(okRes.error).toBeNull();

    const { data: ord } = await ownerBClient
      .from('orders')
      .select('customer_name, customer_phone')
      .eq('id', singleOrderId)
      .single();
    expect(ord?.customer_name).toBe('Cliente Anonimizado');
    expect(ord?.customer_phone).toBe('00000000000');
  });
});
