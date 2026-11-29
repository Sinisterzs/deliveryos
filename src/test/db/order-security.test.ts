import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildTenantFixture } from '../fixtures/disposable-tenant';
import { rpc, TestDb, type Actor } from './harness';

/** Tabelas cuja escrita pertence exclusivamente às RPCs. */
const ORDER_TABLES = [
  'orders',
  'order_items',
  'order_status_history',
  'audit_logs',
  'tenant_order_counters',
  'order_rate_limits',
];

const ROLES = ['staff', 'manager', 'owner'] as const;
type Role = (typeof ROLES)[number];

interface Order {
  order_id: string;
  total_cents: number;
}

let db: TestDb;
const shop = buildTenantFixture({ acceptingOrders: true });
const otherShop = buildTenantFixture({ acceptingOrders: true });
const members = {} as Record<Role, Actor>;
const outsiders = {} as Record<Role, Actor>;
let superadmin: Actor;
let superadminAal1: Actor;
let target: Order;
let phone = 0;

/** Pedido criado pelo caminho público, com telefone próprio (limite por telefone). */
async function placeOrder(extra: Record<string, unknown> = {}): Promise<Order> {
  phone += 1;
  return db.as(
    null,
    rpc<Order>('create_order', {
      p_payload: {
        tenant_slug: shop.slug,
        idempotency_key: randomUUID(),
        fulfillment_type: 'pickup',
        payment_method: 'cash',
        customer_name: 'Cliente Teste',
        customer_phone: `4799000${String(phone).padStart(4, '0')}`,
        items: [{ kind: 'standard', product_id: shop.ids.drink, quantity: 3 }],
        ...extra,
      },
    }),
  );
}

const transition = (order: Order, to: string, version: number, note?: string) =>
  rpc('transition_order_status', {
    p_order_id: order.order_id,
    p_to_status: to,
    p_expected_version: version,
    p_note: note ?? null,
  });

const confirmPayment = (order: Order, version: number) =>
  rpc('confirm_order_payment', {
    p_order_id: order.order_id,
    p_expected_version: version,
  });

const anonymize = (order: Order) =>
  rpc('anonymize_order_pii', { p_order_id: order.order_id });

async function snapshot() {
  const state: Record<string, unknown> = {};
  for (const table of ORDER_TABLES) {
    state[table] = await db.sql(
      `SELECT to_jsonb(t) AS row FROM public.${table} t ORDER BY to_jsonb(t)::text`,
    );
  }
  return state;
}

/** Toda escrita direta que a API (PostgREST) conseguiria expressar. */
function directWrites(actor: Actor | null): Array<[sql: string, params: unknown[]]> {
  const id = target.order_id;
  const tenant = shop.tenantId;
  const actorId = actor?.id ?? null;
  // Um membro de outro estabelecimento usa o próprio tenant_id no pedido alheio.
  const ownTenant = Object.values(outsiders).includes(actor as Actor)
    ? otherShop.tenantId
    : tenant;

  return [
    ...[
      'total_cents = 1',
      'subtotal_cents = 1, discount_cents = 0, delivery_fee_cents = 0',
      "status = 'delivered'",
      'payment_confirmed_at = now()',
      "payment_method = 'pix_on_delivery'",
      'version = 99',
      "customer_name = 'Outro'",
    ].map((set): [string, unknown[]] => [
      `UPDATE public.orders SET ${set} WHERE id = $1`,
      [id],
    ]),
    [
      `INSERT INTO public.orders (tenant_id, order_number, idempotency_key, customer_name,
         customer_phone, fulfillment_type, payment_method, subtotal_cents, total_cents)
       VALUES ($1, 9000, 'forjado', 'Forjado', '47999990000', 'pickup', 'cash', 1, 1)`,
      [tenant],
    ],
    ['DELETE FROM public.orders WHERE id = $1', [id]],
    ['UPDATE public.order_items SET unit_price_cents = 0 WHERE order_id = $1', [id]],
    [
      `INSERT INTO public.order_items (tenant_id, order_id, item_name, quantity,
         unit_price_cents, total_price_cents) VALUES ($1, $2, 'Forjado', 1, 0, 0)`,
      [ownTenant, id],
    ],
    ['DELETE FROM public.order_items WHERE order_id = $1', [id]],
    [
      `INSERT INTO public.order_status_history (tenant_id, order_id, to_status, note)
       VALUES ($1, $2, 'delivered', 'Linha do tempo forjada')`,
      [ownTenant, id],
    ],
    ["UPDATE public.order_status_history SET note = 'x' WHERE order_id = $1", [id]],
    ['DELETE FROM public.order_status_history WHERE order_id = $1', [id]],
    [
      `INSERT INTO public.audit_logs (tenant_id, actor_id, action, entity_type, entity_id)
       VALUES ($1, $2, 'order.payment_confirmed', 'order', $3)`,
      [ownTenant, actorId, id],
    ],
    ["UPDATE public.audit_logs SET action = 'x' WHERE entity_id = $1", [id]],
    ['DELETE FROM public.audit_logs WHERE entity_id = $1', [id]],
    ['UPDATE public.tenant_order_counters SET last_number = 0', []],
    ['INSERT INTO public.tenant_order_counters (tenant_id) VALUES ($1)', [ownTenant]],
    ['DELETE FROM public.tenant_order_counters', []],
    [
      "INSERT INTO public.order_rate_limits (tenant_id, rate_key) VALUES ($1, 'x')",
      [ownTenant],
    ],
    ["UPDATE public.order_rate_limits SET rate_key = 'x'", []],
    ['DELETE FROM public.order_rate_limits', []],
    ...ORDER_TABLES.map((table): [string, unknown[]] => [
      `TRUNCATE public.${table} CASCADE`,
      [],
    ]),
  ];
}

beforeAll(async () => {
  db = await TestDb.create();
  await db.seedFixture(shop);
  await db.seedFixture(otherShop);
  for (const role of ROLES) {
    members[role] = await db.addMember(shop.tenantId, role);
    outsiders[role] = await db.addMember(otherShop.tenantId, role);
  }
  superadmin = await db.createSuperadmin();
  superadminAal1 = { ...superadmin, aal: 'aal1' };
  target = await placeOrder();
  // Garante linha de histórico, auditoria, contador e limite para as tentativas.
  await db.as(members.owner, transition(target, 'confirmed', 1));
});

afterAll(async () => {
  await db.close();
});

describe('0022: escrita direta em pedidos', () => {
  it('anon e authenticated não têm privilégio nem política de escrita', async () => {
    const privileges = await db.sql(
      `SELECT t.name AS table_name, r.name AS role, p.name AS privilege
       FROM unnest($1::text[]) AS t(name),
            unnest(ARRAY['anon','authenticated']) AS r(name),
            unnest(ARRAY['INSERT','UPDATE','DELETE','TRUNCATE']) AS p(name)
       WHERE has_table_privilege(r.name, 'public.' || t.name, p.name)`,
      [ORDER_TABLES],
    );
    expect(privileges).toEqual([]);

    const policies = await db.sql(
      `SELECT tablename, policyname FROM pg_policies
       WHERE schemaname = 'public' AND tablename = ANY($1) AND cmd <> 'SELECT'`,
      [ORDER_TABLES],
    );
    expect(policies).toEqual([]);
  });

  it.each([
    ['anon', () => null],
    ['staff', () => members.staff],
    ['manager', () => members.manager],
    ['owner', () => members.owner],
    ['staff de outro estabelecimento', () => outsiders.staff],
    ['manager de outro estabelecimento', () => outsiders.manager],
    ['owner de outro estabelecimento', () => outsiders.owner],
    ['SuperAdmin sem MFA', () => superadminAal1],
    ['SuperAdmin com MFA', () => superadmin],
  ] as Array<[string, () => Actor | null]>)(
    '%s não altera valores, pagamento, status nem trilhas',
    async (_label, who) => {
      const actor = who();
      const before = await snapshot();

      for (const [sql, params] of directWrites(actor)) {
        await expect(
          db.as(actor, (s) => s.query(sql, params)),
          sql,
        ).rejects.toThrow(/permission denied/);
      }

      expect(await snapshot()).toEqual(before);
    },
  );

  it('mantém a leitura somente para o próprio estabelecimento', async () => {
    const visible = async (actor: Actor | null) => {
      const counts: number[] = [];
      for (const table of ['orders', 'order_items', 'order_status_history']) {
        const column = table === 'orders' ? 'id' : 'order_id';
        const result = await db.as(actor, (s) =>
          s.query(`SELECT 1 FROM public.${table} WHERE ${column} = $1`, [
            target.order_id,
          ]),
        );
        counts.push(result.rowCount ?? 0);
      }
      return counts.every((count) => count > 0);
    };

    for (const role of ROLES) {
      expect(await visible(members[role])).toBe(true);
      expect(await visible(outsiders[role])).toBe(false);
    }
    expect(await visible(null)).toBe(false);
    expect(await visible(superadmin)).toBe(true);
  });
});

describe('Operações legítimas continuam pelas RPCs', () => {
  it.each(ROLES)(
    '%s segue a máquina de estados, confirma pagamento e fica auditado',
    async (role) => {
      const actor = members[role];
      const order = await placeOrder();

      await expect(db.as(actor, transition(order, 'delivered', 1))).rejects.toThrow(
        'INVALID_STATUS_TRANSITION',
      );
      await db.as(actor, transition(order, 'confirmed', 1));
      await expect(db.as(actor, transition(order, 'preparing', 1))).rejects.toThrow(
        'CONCURRENT_MODIFICATION',
      );
      await expect(db.as(actor, transition(order, 'cancelled', 2))).rejects.toThrow(
        'CANCELLATION_REASON_REQUIRED',
      );
      await db.as(actor, confirmPayment(order, 2));

      const [row] = await db.sql(
        `SELECT status, version, total_cents, payment_confirmed_by
         FROM public.orders WHERE id = $1`,
        [order.order_id],
      );
      expect(row).toEqual({
        status: 'confirmed',
        version: 3,
        total_cents: order.total_cents,
        payment_confirmed_by: actor.id,
      });
      const history = await db.sql(
        `SELECT to_status, changed_by FROM public.order_status_history
         WHERE order_id = $1 AND from_status IS NOT NULL`,
        [order.order_id],
      );
      expect(history).toEqual([{ to_status: 'confirmed', changed_by: actor.id }]);
      const audit = await db.sql(
        `SELECT action, actor_id FROM public.audit_logs
         WHERE entity_id = $1 ORDER BY action`,
        [order.order_id],
      );
      expect(audit).toEqual([
        { action: 'order.payment_confirmed', actor_id: actor.id },
        { action: 'order.status_changed', actor_id: actor.id },
      ]);
    },
  );

  it('recusa anon, outro estabelecimento e SuperAdmin sem MFA', async () => {
    const order = await placeOrder();
    const calls = [
      transition(order, 'confirmed', 1),
      confirmPayment(order, 1),
      anonymize(order),
    ];
    const before = await snapshot();

    for (const call of calls) {
      await expect(db.as(null, call)).rejects.toThrow(/permission denied/);
      for (const role of ROLES) {
        await expect(db.as(outsiders[role], call)).rejects.toThrow('UNAUTHORIZED');
      }
    }
    await expect(db.as(superadminAal1, calls[0]!)).rejects.toThrow('UNAUTHORIZED');
    await expect(db.as(superadminAal1, calls[1]!)).rejects.toThrow('UNAUTHORIZED');
    await expect(db.as(superadminAal1, calls[2]!)).rejects.toThrow('MFA_AAL2_REQUIRED');

    expect(await snapshot()).toEqual(before);
  });

  it('anonimização continua restrita a owner e SuperAdmin com MFA', async () => {
    const order = await placeOrder();
    for (const role of ['staff', 'manager'] as const) {
      await expect(db.as(members[role], anonymize(order))).rejects.toThrow(
        'UNAUTHORIZED',
      );
    }
    await db.as(members.owner, anonymize(order));
    await db.as(superadmin, anonymize(order));
    await db.as(superadmin, transition(order, 'confirmed', 1));

    const [row] = await db.sql(
      'SELECT customer_name, total_cents FROM public.orders WHERE id = $1',
      [order.order_id],
    );
    expect(row).toEqual({
      customer_name: 'Cliente Anonimizado',
      total_cents: order.total_cents,
    });
  });

  it('excluir cupom, bairro e produto usados continua possível sem mudar valores', async () => {
    const order = await placeOrder({
      fulfillment_type: 'delivery',
      delivery_street: 'Rua X',
      delivery_number: '1',
      delivery_zone_id: shop.ids.zone,
      coupon_code: 'DEMO10',
    });

    for (const [table, id] of [
      ['coupons', shop.ids.coupon],
      ['delivery_zones', shop.ids.zone],
      ['products', shop.ids.drink],
    ]) {
      const result = await db.as(members.manager, (s) =>
        s.query(`DELETE FROM public.${table} WHERE id = $1`, [id]),
      );
      expect(result.rowCount).toBe(1);
    }

    const [row] = await db.sql(
      `SELECT o.total_cents, o.coupon_id, o.delivery_zone_id, i.product_id
       FROM public.orders o JOIN public.order_items i ON i.order_id = o.id
       WHERE o.id = $1`,
      [order.order_id],
    );
    expect(row).toEqual({
      total_cents: order.total_cents,
      coupon_id: null,
      delivery_zone_id: null,
      product_id: null,
    });
  });
});
