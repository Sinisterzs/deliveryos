import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Json } from '@/types/database';
import type { TenantFixture } from '../fixtures/disposable-tenant';
import { createIntegrationContext, type Client, type IntegrationContext } from './helpers';

describe('Phase 5 — Admin Status Machine, RBAC & Platform Lock Security', () => {
  let ctx: IntegrationContext;
  let anonClient: Client;
  let ownerAClient: Client;
  let ownerBClient: Client;
  let staffBClient: Client;
  let tenantA: TenantFixture;
  let tenantB: TenantFixture;

  beforeAll(async () => {
    ctx = createIntegrationContext();
    anonClient = ctx.client();
    tenantA = await ctx.createTenant();
    tenantB = await ctx.createTenant({ acceptingOrders: true });
    ownerAClient = (await ctx.createMember(tenantA.tenantId, 'owner')).client;
    ownerBClient = (await ctx.createMember(tenantB.tenantId, 'owner')).client;
    staffBClient = (await ctx.createMember(tenantB.tenantId, 'staff')).client;
  });

  afterAll(async () => {
    await ctx?.cleanup();
  });

  it('valida transições de status, controle de concorrência e bloqueio cross-tenant', async () => {
    const { data: created } = await anonClient.rpc('create_order', {
      p_payload: {
        tenant_slug: tenantB.slug,
        idempotency_key: 'it-chave-p5-flow',
        fulfillment_type: 'pickup',
        payment_method: 'pix_on_delivery',
        customer_name: 'Cliente Fase 5',
        customer_phone: '47999997777',
        items: [{ kind: 'standard', product_id: tenantB.ids.drink, quantity: 1 }],
      } as unknown as Json,
    });

    const order = created as Record<string, unknown>;
    const orderId = String(order.order_id);
    const token = String(order.tracking_token);

    // ownerA não pode alterar pedido do Tenant B
    const { error: crossErr } = await ownerAClient.rpc('transition_order_status', {
      p_order_id: orderId,
      p_to_status: 'confirmed',
      p_expected_version: 1,
    });
    expect(crossErr?.message).toContain('UNAUTHORIZED');

    // Transição inválida (pending_confirmation -> delivered)
    const { error: invalidErr } = await ownerBClient.rpc('transition_order_status', {
      p_order_id: orderId,
      p_to_status: 'delivered',
      p_expected_version: 1,
    });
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
    const { error: staleErr } = await ownerBClient.rpc('transition_order_status', {
      p_order_id: orderId,
      p_to_status: 'preparing',
      p_expected_version: 1,
    });
    expect(staleErr?.message).toContain('CONCURRENT_MODIFICATION');

    // Cancelamento sem motivo rejeitado
    const { error: noReasonErr } = await ownerBClient.rpc('transition_order_status', {
      p_order_id: orderId,
      p_to_status: 'cancelled',
      p_expected_version: 2,
    });
    expect(noReasonErr?.message).toContain('CANCELLATION_REASON_REQUIRED');

    // Reflete no acompanhamento público
    const { data: tracked } = await anonClient.rpc('get_order_by_token', {
      p_slug: tenantB.slug,
      p_token: token,
    });
    expect((tracked as Record<string, unknown>).status).toBe('confirmed');
  });

  it('impede proprietário de contornar bloqueios da plataforma (accepting_orders)', async () => {
    const { error } = await ownerAClient
      .from('tenants')
      .update({ accepting_orders: true })
      .eq('id', tenantA.tenantId);

    expect(error).not.toBeNull();
    expect(error?.message).toContain('PLATFORM_LOCK_BYPASS_DENIED');
  });

  it('impede operador (staff) de criar convites ou alterar cardápio', async () => {
    const { error: inviteErr } = await staffBClient.from('tenant_invites').insert({
      tenant_id: tenantB.tenantId,
      email: 'invasor@exemplo.local',
      role: 'owner',
    });
    expect(inviteErr).not.toBeNull();

    const { error: catErr } = await staffBClient.from('categories').insert({
      tenant_id: tenantB.tenantId,
      slug: 'staff-hack',
      name: 'Hack',
    });
    expect(catErr).not.toBeNull();
  });
});
