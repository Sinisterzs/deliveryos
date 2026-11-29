import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { TenantFixture } from '../fixtures/disposable-tenant';
import { createIntegrationContext, type Client, type IntegrationContext } from './helpers';

// A demonstração só participa quando pedida: exige as migrations até a 0021 nela.
describe.skipIf(process.env.RUN_DEMO_INTEGRATION !== 'true')(
  'DeliveryOS Demo Environment — Isolated Validation',
  () => {
    let ctx: IntegrationContext;
    let anonClient: Client;
    let ownerClient: Client;
    let operatorClient: Client;
    let shop: TenantFixture;
    let otherShop: TenantFixture;

    beforeAll(async () => {
      ctx = createIntegrationContext('demo');
      anonClient = ctx.client();
      shop = await ctx.createTenant({ acceptingOrders: true });
      otherShop = await ctx.createTenant();
      ownerClient = (await ctx.createMember(shop.tenantId, 'owner')).client;
      operatorClient = (await ctx.createMember(shop.tenantId, 'staff')).client;
    });

    afterAll(async () => {
      await ctx?.cleanup();
    });

    it('mantém a base demonstrativa sem Campos Pizza, com is_demo=true e pedidos desligados', async () => {
      // Somente leitura. Os tenants "it-" são os descartáveis destes testes.
      const { data: tenants, error } = await ctx.admin
        .from('tenants')
        .select('slug, name, is_demo, accepting_orders')
        .not('slug', 'like', 'it-%');

      expect(error).toBeNull();
      expect(tenants?.length).toBe(2);
      for (const t of tenants ?? []) {
        expect(t.slug).not.toContain('campos-pizza');
        expect(t.name.toLowerCase()).not.toContain('campos pizza');
        expect(t.is_demo).toBe(true);
        expect(t.accepting_orders).toBe(false);
      }
    });

    it('valida RLS e isolamento multi-tenant', async () => {
      const { data: pubTenants } = await anonClient
        .from('tenants')
        .select('slug')
        .eq('slug', shop.slug);
      expect(pubTenants?.length).toBe(1);

      const { data: anonOrders } = await anonClient.from('orders').select('id');
      expect(anonOrders ?? []).toHaveLength(0);

      const { error: crossUpdateError, data: crossUpdated } = await ownerClient
        .from('tenants')
        .update({ name: 'Invasão' })
        .eq('id', otherShop.tenantId)
        .select('id');
      expect(crossUpdateError === null ? (crossUpdated ?? []).length : 0).toBe(0);

      const { error: staffCatalogError } = await operatorClient.from('products').insert({
        tenant_id: shop.tenantId,
        category_id: shop.ids.category,
        slug: 'tentativa-staff',
        kind: 'standard',
        name: 'Bloqueado',
        starting_price_cents: 1000,
      });
      expect(staffCatalogError).not.toBeNull();
    });

    it('valida isolamento de Storage por prefixo tenant_id', async () => {
      const ownPath = `${shop.tenantId}/isolation-test.png`;
      const otherPath = `${otherShop.tenantId}/isolation-test.png`;
      ctx.trackStorage(ownPath, otherPath);
      const blob = new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], {
        type: 'image/png',
      });

      const ownUpload = await ownerClient.storage
        .from('tenant-assets')
        .upload(ownPath, blob, { upsert: true });
      expect(ownUpload.error).toBeNull();

      const otherUpload = await ownerClient.storage
        .from('tenant-assets')
        .upload(otherPath, blob, { upsert: true });
      expect(otherUpload.error).not.toBeNull();
    });

    it('exige MFA AAL2 no servidor para operações privilegiadas de SuperAdmin', async () => {
      const superadmin = await ctx.createSuperAdmin();
      const reactivate = (client: Client) =>
        client.rpc('superadmin_set_tenant_status', {
          p_tenant_id: otherShop.tenantId,
          p_action: 'reactivate',
          p_reason: 'Demo MFA test',
        });

      expect((await reactivate(superadmin.aal1)).error?.message).toContain(
        'MFA_AAL2_REQUIRED',
      );
      expect((await reactivate(superadmin.aal2)).error).toBeNull();
    });

    it('valida o fluxo completo de um pedido fictício', async () => {
      const { ids } = shop;
      const { data: created, error: createError } = await anonClient.rpc('create_order', {
        p_payload: {
          tenant_slug: shop.slug,
          idempotency_key: 'demo-flow',
          fulfillment_type: 'delivery',
          customer_name: 'Cliente Teste Demo',
          customer_phone: '(00) 00000-0000',
          delivery_zone_id: ids.zone,
          delivery_street: 'Rua Fictícia',
          delivery_number: '10',
          payment_method: 'pix_on_delivery',
          coupon_code: 'DEMO10',
          items: [
            {
              kind: 'pizza',
              size_id: ids.size,
              flavor_ids: [ids.margherita, ids.calabresa],
              crust_id: ids.crust,
              extra_ids: [ids.extra],
              quantity: 1,
              client_unit_price_cents: 1,
            },
          ],
        },
      });

      expect(createError).toBeNull();
      const result = created as {
        order_id: string;
        tracking_token: string;
        total_cents: number;
      };
      expect(result.total_cents).toBeGreaterThan(5000);

      const { data: tracked, error: trackError } = await anonClient.rpc(
        'get_order_by_token',
        { p_slug: shop.slug, p_token: result.tracking_token },
      );
      expect(trackError).toBeNull();
      expect(tracked).toBeTruthy();

      const { error: statusError } = await ownerClient.rpc('transition_order_status', {
        p_order_id: result.order_id,
        p_to_status: 'confirmed',
        p_expected_version: 1,
      });
      expect(statusError).toBeNull();

      const { error: payError } = await ownerClient.rpc('confirm_order_payment', {
        p_order_id: result.order_id,
        p_expected_version: 2,
      });
      expect(payError).toBeNull();
    });
  },
);
