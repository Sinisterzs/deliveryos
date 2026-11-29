import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { TenantFixture } from '../fixtures/disposable-tenant';
import { createIntegrationContext, type Client, type IntegrationContext } from './helpers';

describe('Fase 8A — Integração Real (cardápio e horários)', () => {
  let ctx: IntegrationContext;
  let anonClient: Client;
  let ownerClient: Client;
  let operatorClient: Client;
  let shop: TenantFixture;
  let otherShop: TenantFixture;

  beforeAll(async () => {
    ctx = createIntegrationContext();
    anonClient = ctx.client();
    shop = await ctx.createTenant();
    otherShop = await ctx.createTenant();
    ownerClient = (await ctx.createMember(shop.tenantId, 'owner')).client;
    operatorClient = (await ctx.createMember(shop.tenantId, 'staff')).client;
  });

  afterAll(async () => {
    await ctx?.cleanup();
  });

  it('permite CRUD de entidades do cardápio pelo owner e bloqueia staff', async () => {
    const { data: cat, error: catErr } = await ownerClient
      .from('categories')
      .insert({
        tenant_id: shop.tenantId,
        slug: 'cat-test',
        name: 'Categoria Teste 8A',
        sort_order: 99,
      })
      .select('id')
      .single();
    expect(catErr).toBeNull();

    const { data: staffUpdated, error: staffErr } = await operatorClient
      .from('categories')
      .update({ name: 'Invasão Staff' })
      .eq('id', cat!.id)
      .select('id');
    expect(staffErr === null ? (staffUpdated ?? []).length : 0).toBe(0);
  });

  it('executa admin_upsert_flavor_prices atomicamente e faz rollback em lote parcialmente inválido', async () => {
    const entry = (price_cents: number) => ({
      flavor_id: shop.ids.margherita,
      size_id: shop.ids.size,
      price_cents,
      is_available: true,
    });
    const upsert = (entries: ReturnType<typeof entry>[]) =>
      ownerClient.rpc(
        'admin_upsert_flavor_prices' as never,
        { p_tenant_id: shop.tenantId, p_entries: entries } as never,
      );

    const validRes = await upsert([entry(4990)]);
    expect(validRes.error).toBeNull();

    // Lote parcialmente inválido (preço negativo na 2ª entrada) deve reverter tudo
    const invalidRes = await upsert([entry(9999), entry(-100)]);
    expect(invalidRes.error).not.toBeNull();

    const { data: afterInvalid } = await ctx.admin
      .from('flavor_prices')
      .select('price_cents')
      .eq('flavor_id', shop.ids.margherita)
      .eq('size_id', shop.ids.size)
      .single();
    expect(afterInvalid?.price_cents).toBe(4990);
  });

  it('salva horários com virada de meia-noite, avalia is_tenant_within_business_hours e bloqueia staff/anon/cross-tenant', async () => {
    const schedule = Array.from({ length: 7 }, (_, d) => ({
      day_of_week: d,
      opens_at: '18:30',
      closes_at: d === 0 ? '01:00' : '23:30',
      is_closed: d === 1,
    }));
    const save = (client: Client, tenantId: string) =>
      client.rpc(
        'admin_save_business_hours' as never,
        { p_tenant_id: tenantId, p_hours: schedule } as never,
      );
    const isOpenAt = async (at: string) => {
      const res = await anonClient.rpc(
        'is_tenant_within_business_hours' as never,
        { p_tenant_id: shop.tenantId, p_at: at } as never,
      );
      return res.data;
    };

    expect((await save(ownerClient, shop.tenantId)).error).toBeNull();

    // Domingo 20:00 BRT (23:00 UTC) => aberto
    expect(await isOpenAt('2026-11-22T23:00:00Z')).toBe(true);
    // Segunda 00:30 BRT (03:30 UTC) => aberto pela virada de Domingo
    expect(await isOpenAt('2026-11-23T03:30:00Z')).toBe(true);
    // Segunda 20:00 BRT (23:00 UTC) => dia fechado
    expect(await isOpenAt('2026-11-23T23:00:00Z')).toBe(false);

    // Staff, anon e cross-tenant bloqueados
    expect((await save(operatorClient, shop.tenantId)).error).not.toBeNull();
    expect((await save(anonClient, shop.tenantId)).error).not.toBeNull();
    expect((await save(ownerClient, otherShop.tenantId)).error).not.toBeNull();
  });
});
