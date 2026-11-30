import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { rpc, TestDb, type Actor } from './harness';

function rejection(result: PromiseSettledResult<unknown>): string {
  return result.status === 'rejected' ? (result.reason as Error).message : 'fulfilled';
}

describe('Concorrência (duas transações sobrepostas no Postgres)', () => {
  let db: TestDb;
  let superadmin: Actor;

  beforeAll(async () => {
    db = await TestDb.create();
    superadmin = await db.createSuperadmin();
  });

  afterAll(async () => {
    await db.close();
  });

  async function orderFixture() {
    const tenant = await db.onboardTenant(superadmin);
    const operatorA = await db.addMember(tenant.tenant_id, 'staff');
    const operatorB = await db.addMember(tenant.tenant_id, 'staff');
    const order = await db.createOrder(tenant.tenant_id);
    return { tenant, operatorA, operatorB, order };
  }

  const orderState = async (id: string) =>
    (
      await db.sql(
        `SELECT o.status::text, o.version, o.payment_confirmed_at IS NOT NULL AS paid,
           (SELECT count(*)::int FROM public.order_status_history h WHERE h.order_id = o.id) AS history,
           (SELECT count(*)::int FROM public.audit_logs a
              WHERE a.entity_id = o.id::text AND a.action = 'order.payment_confirmed') AS payment_logs
         FROM public.orders o WHERE o.id = $1`,
        [id],
      )
    )[0];

  it('duas mudanças de status com a mesma versão: apenas uma vence', async () => {
    const { operatorA, operatorB, order } = await orderFixture();
    const move = (to: string, note?: string) =>
      rpc('transition_order_status', {
        p_order_id: order.id,
        p_to_status: to,
        p_expected_version: order.version,
        p_note: note ?? null,
      });

    const [, second] = await db.race(
      { actor: operatorA, call: move('confirmed') },
      { actor: operatorB, call: move('cancelled', 'Cliente desistiu') },
    );

    expect(rejection(second)).toContain('CONCURRENT_MODIFICATION');
    expect(await orderState(order.id)).toMatchObject({
      status: 'confirmed',
      version: order.version + 1,
      history: 1,
    });
  });

  it('confirmação dupla de pagamento é idempotente e auditada uma vez', async () => {
    const { operatorA, operatorB, order } = await orderFixture();
    const pay = rpc('confirm_order_payment', {
      p_order_id: order.id,
      p_expected_version: order.version,
    });

    const [first, second] = await db.race(
      { actor: operatorA, call: pay },
      { actor: operatorB, call: pay },
    );

    expect(first).toMatchObject({ already_confirmed: false });
    expect(second).toMatchObject({
      status: 'fulfilled',
      value: { already_confirmed: true },
    });
    expect(await orderState(order.id)).toMatchObject({
      paid: true,
      version: order.version + 1,
      payment_logs: 1,
    });
  });

  it('pagamento concorrente com cancelamento não confirma pedido cancelado', async () => {
    const { operatorA, operatorB, order } = await orderFixture();

    const [, second] = await db.race(
      {
        actor: operatorA,
        call: rpc('transition_order_status', {
          p_order_id: order.id,
          p_to_status: 'cancelled',
          p_expected_version: order.version,
          p_note: 'Sem estoque',
        }),
      },
      {
        actor: operatorB,
        call: rpc('confirm_order_payment', {
          p_order_id: order.id,
          p_expected_version: order.version,
        }),
      },
    );

    expect(rejection(second)).toContain('CANCELLED_ORDER_CANNOT_CONFIRM_PAYMENT');
    expect(await orderState(order.id)).toMatchObject({ status: 'cancelled', paid: false });
  });

  it('status com versão antiga é recusado depois da confirmação de pagamento', async () => {
    const { operatorA, operatorB, order } = await orderFixture();

    const [, second] = await db.race(
      {
        actor: operatorA,
        call: rpc('confirm_order_payment', {
          p_order_id: order.id,
          p_expected_version: order.version,
        }),
      },
      {
        actor: operatorB,
        call: rpc('transition_order_status', {
          p_order_id: order.id,
          p_to_status: 'confirmed',
          p_expected_version: order.version,
        }),
      },
    );

    expect(rejection(second)).toContain('CONCURRENT_MODIFICATION');
  });

  it('aceite simultâneo do mesmo convite cria um único vínculo', async () => {
    const created = await db.onboardTenant(superadmin, {
      owner_email: 'corrida@exemplo.local',
    });
    const invitee = await db.createUser({ email: 'corrida@exemplo.local' });
    const accept = rpc('accept_tenant_invite', { p_invite_token: created.invite_token });

    const [, second] = await db.race(
      { actor: invitee, call: accept },
      { actor: invitee, call: accept },
    );

    expect(rejection(second)).toContain('INVITE_ALREADY_USED_OR_REVOKED');
    const members = await db.sql(
      'SELECT 1 FROM public.tenant_members WHERE tenant_id = $1',
      [created.tenant_id],
    );
    expect(members).toHaveLength(1);
  });

  it('convites simultâneos para o mesmo e-mail deixam apenas um pendente', async () => {
    const tenant = await db.onboardTenant(superadmin);
    const owner = await db.addMember(tenant.tenant_id, 'owner');
    const create = rpc('admin_create_tenant_invite', {
      p_tenant_id: tenant.tenant_id,
      p_email: 'duplicado@exemplo.local',
      p_role: 'staff',
    });

    const [, second] = await db.race(
      { actor: owner, call: create },
      { actor: owner, call: create },
    );

    expect(rejection(second)).toContain('INVITE_ALREADY_PENDING');
  });

  const activeOwners = async (tenantId: string) =>
    db.sql(
      `SELECT user_id FROM public.tenant_members
       WHERE tenant_id = $1 AND role = 'owner' AND is_active`,
      [tenantId],
    );

  it('dois proprietários desativando um ao outro mantêm um proprietário ativo', async () => {
    const tenant = await db.onboardTenant(superadmin);
    const a = await db.addMember(tenant.tenant_id, 'owner');
    const b = await db.addMember(tenant.tenant_id, 'owner');
    const deactivate = (userId: string) =>
      rpc('admin_update_team_member', {
        p_tenant_id: tenant.tenant_id,
        p_user_id: userId,
        p_action: 'deactivate',
      });

    const [, second] = await db.race(
      { actor: a, call: deactivate(b.id) },
      { actor: b, call: deactivate(a.id) },
    );

    expect(rejection(second)).toMatch(/LAST_OWNER_PROTECTED|UNAUTHORIZED/);
    expect(await activeOwners(tenant.tenant_id)).toEqual([{ user_id: a.id }]);
  });

  it('o trigger protege o último proprietário mesmo sem passar pela RPC', async () => {
    const tenant = await db.onboardTenant(superadmin);
    const a = await db.addMember(tenant.tenant_id, 'owner');
    const b = await db.addMember(tenant.tenant_id, 'owner');
    // Cada proprietário sai por escrita direta (RLS), em linhas diferentes.
    const leave = (userId: string) => (s: Parameters<ReturnType<typeof rpc>>[0]) =>
      s.query(
        'UPDATE public.tenant_members SET is_active = false WHERE tenant_id = $1 AND user_id = $2',
        [tenant.tenant_id, userId],
      );

    const [, second] = await db.race(
      { actor: a, call: leave(a.id) },
      { actor: b, call: leave(b.id) },
    );

    expect(rejection(second)).toContain('LAST_OWNER_PROTECTED');
    expect(await activeOwners(tenant.tenant_id)).toEqual([{ user_id: b.id }]);
  });

  async function storeFixture() {
    const tenant = await db.onboardTenant(superadmin);
    await db.sql('DELETE FROM public.business_hours WHERE tenant_id = $1', [tenant.tenant_id]);
    await db.as(
      superadmin,
      rpc('superadmin_set_tenant_status', {
        p_tenant_id: tenant.tenant_id,
        p_action: 'enable_orders',
      }),
    );
    const [category] = await db.sql<{ id: string }>(
      `INSERT INTO public.categories (tenant_id, slug, name) VALUES ($1, 'bebidas', 'Bebidas')
       RETURNING id`,
      [tenant.tenant_id],
    );
    const [product] = await db.sql<{ id: string }>(
      `INSERT INTO public.products (tenant_id, category_id, slug, name, starting_price_cents)
       VALUES ($1, $2, 'agua', 'Água', 500) RETURNING id`,
      [tenant.tenant_id, category!.id],
    );
    const payload = (overrides: Record<string, unknown> = {}) => ({
      tenant_slug: tenant.slug,
      idempotency_key: randomUUID(),
      fulfillment_type: 'pickup',
      payment_method: 'cash',
      customer_name: 'Cliente Teste',
      customer_phone: '47999990000',
      items: [{ kind: 'standard', product_id: product!.id, quantity: 1 }],
      ...overrides,
    });
    return { tenant, payload };
  }

  it('reenvio simultâneo com a mesma chave de idempotência cria um só pedido', async () => {
    const { tenant, payload } = await storeFixture();
    const order = rpc('create_order', { p_payload: payload() });

    const [first, second] = await db.race(
      { actor: null, call: order },
      { actor: null, call: order },
    );

    expect(second).toMatchObject({
      status: 'fulfilled',
      value: {
        idempotent_replay: true,
        order_id: (first as { order_id: string }).order_id,
      },
    });
    const orders = await db.sql('SELECT 1 FROM public.orders WHERE tenant_id = $1', [
      tenant.tenant_id,
    ]);
    expect(orders).toHaveLength(1);
  });

  it('pedidos simultâneos recebem números distintos', async () => {
    const { payload } = await storeFixture();

    const [first, second] = await db.race(
      { actor: null, call: rpc('create_order', { p_payload: payload() }) },
      { actor: null, call: rpc('create_order', { p_payload: payload() }) },
    );

    expect((first as { order_number: number }).order_number).toBe(1);
    expect(second).toMatchObject({ status: 'fulfilled', value: { order_number: 2 } });
  });

  it('cupom de uso único não é consumido duas vezes', async () => {
    const { tenant, payload } = await storeFixture();
    await db.sql(
      `INSERT INTO public.coupons (tenant_id, code, discount_type, discount_value, max_uses)
       VALUES ($1, 'UNICO', 'percentage', 10, 1)`,
      [tenant.tenant_id],
    );
    const order = () => rpc('create_order', { p_payload: payload({ coupon_code: 'UNICO' }) });

    const [, second] = await db.race(
      { actor: null, call: order() },
      { actor: null, call: order() },
    );

    expect(rejection(second)).toContain('INVALID_COUPON');
  });
});
