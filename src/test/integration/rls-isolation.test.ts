import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { TenantFixture } from '../fixtures/disposable-tenant';
import { createIntegrationContext, type Client, type IntegrationContext } from './helpers';

describe('Supabase RLS & Multi-Tenant Isolation', () => {
  let ctx: IntegrationContext;
  let anonClient: Client;
  let ownerAClient: Client;
  let ownerBClient: Client;
  let staffAClient: Client;
  let tenantA: TenantFixture;
  let tenantB: TenantFixture;
  let seededOrderBToken = '';

  beforeAll(async () => {
    ctx = createIntegrationContext();
    anonClient = ctx.client();
    tenantA = await ctx.createTenant();
    tenantB = await ctx.createTenant();
    ownerAClient = (await ctx.createMember(tenantA.tenantId, 'owner')).client;
    ownerBClient = (await ctx.createMember(tenantB.tenantId, 'owner')).client;
    staffAClient = (await ctx.createMember(tenantA.tenantId, 'staff')).client;

    // Pedido no Tenant B via service_role para testar isolamento
    const { data: orderB, error } = await ctx.admin
      .from('orders')
      .insert({
        tenant_id: tenantB.tenantId,
        order_number: 999999,
        idempotency_key: `test-iso-${tenantB.slug}`,
        customer_name: 'Cliente Isolado B',
        customer_phone: '47999990000',
        fulfillment_type: 'pickup',
        payment_method: 'pix_on_delivery',
        subtotal_cents: 5800,
        total_cents: 5800,
      })
      .select('id, tracking_token')
      .single();
    expect(error).toBeNull();
    seededOrderBToken = orderB!.tracking_token;
  });

  afterAll(async () => {
    await ctx?.cleanup();
  });

  it('permite leitura pública apenas do catálogo e bloqueia pedidos/assinaturas/membros', async () => {
    const { data: tenants } = await anonClient
      .from('tenants')
      .select('slug, accepting_orders')
      .in('slug', [tenantA.slug, tenantB.slug]);

    expect(tenants).toHaveLength(2);
    expect(tenants?.every((t) => t.accepting_orders === false)).toBe(true);

    const { data: orders } = await anonClient.from('orders').select('id');
    expect(orders ?? []).toHaveLength(0);

    const { data: subs } = await anonClient.from('subscriptions').select('id');
    expect(subs ?? []).toHaveLength(0);

    const { error: insertOrderErr } = await anonClient.from('orders').insert({
      tenant_id: tenantA.tenantId,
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

  it('mantém recebimento desabilitado (can_tenant_accept_orders = false)', async () => {
    for (const tenant of [tenantA, tenantB]) {
      const { data } = await anonClient.rpc('can_tenant_accept_orders', {
        p_tenant_id: tenant.tenantId,
      });
      expect(data).toBe(false);
    }
  });

  it('impede owner do Tenant A de ler pedidos ou alterar dados do Tenant B', async () => {
    const { data: ordersBForOwnerA } = await ownerAClient
      .from('orders')
      .select('id')
      .eq('tenant_id', tenantB.tenantId);
    expect(ordersBForOwnerA ?? []).toHaveLength(0);

    // ownerB autenticado consegue ler o pedido do próprio estabelecimento
    const { data: ordersBForOwnerB } = await ownerBClient
      .from('orders')
      .select('id')
      .eq('tenant_id', tenantB.tenantId);
    expect(ordersBForOwnerB?.length).toBeGreaterThanOrEqual(1);

    const { data: updatedRows, error: updateTenantBErr } = await ownerAClient
      .from('tenants')
      .update({ name: 'Invadido' })
      .eq('id', tenantB.tenantId)
      .select('id');
    expect(updateTenantBErr).toBeNull();
    expect(updatedRows ?? []).toHaveLength(0);

    // Verifica via ownerB autenticado que o nome do Tenant B permanece intacto
    const { data: tenantBCheck } = await ownerBClient
      .from('tenants')
      .select('name')
      .eq('id', tenantB.tenantId)
      .single();
    expect(tenantBCheck?.name).toBe(tenantB.name);
  });

  it('impede staff do Tenant A de alterar catálogo e impede escalação para superadmin', async () => {
    const { error: staffCatErr } = await staffAClient.from('categories').insert({
      tenant_id: tenantA.tenantId,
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
    const validPath = `${tenantA.tenantId}/products/teste.png`;
    const crossTenantPath = `${tenantB.tenantId}/products/invasao.png`;
    const validBPath = `${tenantB.tenantId}/products/teste-b.png`;
    ctx.trackStorage(validPath, crossTenantPath, validBPath);

    const { error: okErr } = await ownerAClient.storage
      .from('tenant-assets')
      .upload(validPath, samplePng, { contentType: 'image/png' });
    expect(okErr).toBeNull();

    const { error: deniedErr } = await ownerAClient.storage
      .from('tenant-assets')
      .upload(crossTenantPath, samplePng, { contentType: 'image/png' });
    expect(deniedErr).not.toBeNull();

    // ownerB consegue ler/gravar apenas no próprio prefixo
    const { error: okBErr } = await ownerBClient.storage
      .from('tenant-assets')
      .upload(validBPath, samplePng, { contentType: 'image/png' });
    expect(okBErr).toBeNull();
  });

  it('permite owner do Tenant A gerenciar apenas seu próprio catálogo', async () => {
    const { data: createdCat, error: createOwnErr } = await ownerAClient
      .from('categories')
      .insert({
        tenant_id: tenantA.tenantId,
        slug: 'temp-cat-a',
        name: 'Categoria Temporária A',
      })
      .select('id')
      .single();
    expect(createOwnErr).toBeNull();
    expect(createdCat?.id).toBeTruthy();

    const { error: delOwnErr } = await ownerAClient
      .from('categories')
      .delete()
      .eq('id', createdCat!.id);
    expect(delOwnErr).toBeNull();

    const { error: crossInsertErr } = await ownerAClient.from('categories').insert({
      tenant_id: tenantB.tenantId,
      slug: 'hack-b',
      name: 'Invasão B',
    });
    expect(crossInsertErr).not.toBeNull();
  });

  it('get_order_by_token retorna apenas dados sanitizados do token válido', async () => {
    const { data: validOrder } = await anonClient.rpc('get_order_by_token', {
      p_slug: tenantB.slug,
      p_token: seededOrderBToken,
    });
    expect(validOrder).not.toBeNull();
    const orderObj = validOrder as Record<string, unknown>;
    expect(orderObj.total_cents).toBe(5800);
    expect(orderObj.customer_phone).toBeUndefined();
    expect(orderObj.delivery_street).toBeUndefined();

    const { data: invalidOrder } = await anonClient.rpc('get_order_by_token', {
      p_slug: tenantB.slug,
      p_token: 'token-inexistente',
    });
    expect(invalidOrder).toBeNull();
  });
});
