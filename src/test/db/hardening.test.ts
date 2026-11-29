import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildTenantFixture } from '../fixtures/disposable-tenant';
import { rpc, TestDb, type Actor } from './harness';

let db: TestDb;
let superadmin: Actor;

beforeAll(async () => {
  db = await TestDb.create();
  superadmin = await db.createSuperadmin();
});

afterAll(async () => {
  await db.close();
});

describe('0020: privilégios das RPCs de SuperAdmin', () => {
  it('nenhuma função superadmin_* é executável por anon e authenticated mantém acesso', async () => {
    const rows = await db.sql<{ name: string; anon: boolean; authenticated: boolean }>(
      `SELECT p.proname AS name,
              has_function_privilege('anon', p.oid, 'EXECUTE') AS anon,
              has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated
       FROM pg_proc p
       WHERE p.pronamespace = 'public'::regnamespace AND p.proname LIKE 'superadmin\\_%'`,
    );
    expect(rows).toHaveLength(8);
    expect(rows.filter((r) => r.anon || !r.authenticated)).toEqual([]);
  });

  it('preserva a autorização e a exigência de MFA', async () => {
    const { tenant_id } = await db.onboardTenant(superadmin);
    const owner = await db.addMember(tenant_id, 'owner');
    const outsider = await db.createUser({ aal: 'aal2' });
    const aal1: Actor = { ...superadmin, aal: 'aal1' };

    const privileged = [
      rpc('superadmin_set_tenant_status', {
        p_tenant_id: tenant_id,
        p_action: 'disable_orders',
      }),
      rpc('superadmin_update_subscription', { p_tenant_id: tenant_id, p_payload: {} }),
      rpc('superadmin_record_payment', {
        p_payload: { tenant_id, amount_cents: 100 },
      }),
      rpc('superadmin_confirm_payment', { p_payment_id: randomUUID() }),
      rpc('superadmin_manage_member', {
        p_action: 'activate',
        p_tenant_id: tenant_id,
        p_user_id: owner.id,
      }),
    ];
    const readOnly = [
      rpc('superadmin_platform_metrics'),
      rpc('superadmin_list_users'),
    ];

    for (const call of [...privileged, ...readOnly]) {
      await expect(db.as(null, call)).rejects.toThrow(/permission denied/);
      await expect(db.as(outsider, call)).rejects.toThrow('SUPERADMIN_REQUIRED');
    }
    for (const call of privileged) {
      await expect(db.as(aal1, call)).rejects.toThrow('MFA_AAL2_REQUIRED');
    }
    // As consultas continuam liberadas em AAL1, como antes da 0020.
    for (const call of readOnly) {
      await expect(db.as(aal1, call)).resolves.toBeTruthy();
    }

    const [setStatus, updateSub, recordPayment, , manageMember] = privileged;
    for (const call of [setStatus!, updateSub!, manageMember!]) {
      await expect(db.as(superadmin, call)).resolves.toBeTruthy();
    }
    const payment = (await db.as(superadmin, recordPayment!)) as { payment_id: string };
    await expect(
      db.as(
        superadmin,
        rpc('superadmin_confirm_payment', { p_payment_id: payment.payment_id }),
      ),
    ).resolves.toMatchObject({ status: 'paid' });
  });

  it('onboarding aceita horários enviados no payload', async () => {
    const { tenant_id } = await db.onboardTenant(superadmin, {
      business_hours: [{ day_of_week: 2, opens_at: '10:30', closes_at: '22:00' }],
    });
    const rows = await db.sql(
      `SELECT day_of_week, opens_at::text, closes_at::text
       FROM public.business_hours WHERE tenant_id = $1`,
      [tenant_id],
    );
    expect(rows).toEqual([
      { day_of_week: 2, opens_at: '10:30:00', closes_at: '22:00:00' },
    ]);
  });
});

describe('Estabelecimento descartável dos testes de integração', () => {
  const fixture = buildTenantFixture({ acceptingOrders: true });

  async function seed() {
    await db.asService(async (query) => {
      for (const [table, rows] of fixture.tables) {
        for (const row of rows) {
          const columns = Object.keys(row);
          await query(
            `INSERT INTO public.${table} (${columns.join(', ')})
             VALUES (${columns.map((_, i) => `$${i + 1}`).join(', ')})`,
            Object.values(row),
          );
        }
      }
    });
  }

  it('aceita o pedido de referência e é apagado por inteiro (0021)', async () => {
    await seed();
    const owner = await db.addMember(fixture.tenantId, 'owner');
    const { ids } = fixture;

    const order = await db.as(
      null,
      rpc<{ order_id: string; total_cents: number }>('create_order', {
        p_payload: {
          tenant_slug: fixture.slug,
          idempotency_key: randomUUID(),
          fulfillment_type: 'delivery',
          payment_method: 'pix_on_delivery',
          customer_name: 'Cliente Teste',
          customer_phone: '47999990000',
          delivery_street: 'Rua X',
          delivery_number: '1',
          delivery_zone_id: ids.zone,
          coupon_code: 'DEMO10',
          items: [
            {
              kind: 'pizza',
              size_id: ids.size,
              flavor_ids: [ids.margherita, ids.calabresa],
              crust_id: ids.crust,
              extra_ids: [ids.extra],
              quantity: 1,
            },
            { kind: 'standard', product_id: ids.drink, quantity: 1 },
          ],
        },
      }),
    );
    // (6000 + 6400) / 2 + 1000 + 700 + 1200 = 9100; -10% + 700 de entrega
    expect(order.total_cents).toBe(8890);

    await db.as(
      owner,
      rpc('transition_order_status', {
        p_order_id: order.order_id,
        p_to_status: 'confirmed',
        p_expected_version: 1,
      }),
    );
    await db.as(
      owner,
      rpc('admin_create_tenant_invite', {
        p_tenant_id: fixture.tenantId,
        p_email: 'convite@exemplo.local',
        p_role: 'staff',
      }),
    );
    await db.as(
      superadmin,
      rpc('superadmin_record_payment', {
        p_payload: { tenant_id: fixture.tenantId, amount_cents: 100 },
      }),
    );
    await db.as(
      superadmin,
      rpc('superadmin_set_tenant_status', {
        p_tenant_id: fixture.tenantId,
        p_action: 'suspend',
      }),
    );

    // A proteção continua valendo enquanto o estabelecimento existe.
    await expect(
      db.asService((query) =>
        query('DELETE FROM public.tenant_members WHERE user_id = $1', [owner.id]),
      ),
    ).rejects.toThrow('LAST_OWNER_PROTECTED');
    await expect(
      db.sql('DELETE FROM auth.users WHERE id = $1', [owner.id]),
    ).rejects.toThrow('LAST_OWNER_PROTECTED');

    await db.asService((query) =>
      query('DELETE FROM public.tenants WHERE id = $1', [fixture.tenantId]),
    );

    const tables = await db.sql<{ table_name: string }>(
      `SELECT table_name FROM information_schema.columns
       WHERE table_schema = 'public' AND column_name = 'tenant_id'`,
    );
    expect(tables.length).toBeGreaterThan(15);
    for (const { table_name } of tables) {
      const [row] = await db.sql(
        `SELECT count(*)::int AS total FROM public.${table_name} WHERE tenant_id = $1`,
        [fixture.tenantId],
      );
      expect({ table_name, ...row }).toEqual({ table_name, total: 0 });
    }
  });
});
