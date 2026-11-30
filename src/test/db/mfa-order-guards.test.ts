import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildTenantFixture, type TenantFixture } from '../fixtures/disposable-tenant';
import { rpc, TestDb, type Actor } from './harness';

let db: TestDb;
const shop = buildTenantFixture({ acceptingOrders: true });
const ownShop = buildTenantFixture({ acceptingOrders: true });
let owner: Actor;
let manager: Actor;
let staff: Actor;
let superadmin: Actor;
let superadminAal1: Actor;
/** SuperAdmin que também é proprietário de `ownShop`, sem MFA na sessão. */
let ownerSuperadminAal1: Actor;
let phone = 0;

interface Order {
  order_id: string;
}

async function placeOrder(
  fulfillment: 'pickup' | 'delivery' = 'pickup',
  target: TenantFixture = shop,
): Promise<Order> {
  phone += 1;
  return db.as(
    null,
    rpc<Order>('create_order', {
      p_payload: {
        tenant_slug: target.slug,
        idempotency_key: randomUUID(),
        fulfillment_type: fulfillment,
        payment_method: 'cash',
        customer_name: 'Cliente Teste',
        customer_phone: `4798000${String(phone).padStart(4, '0')}`,
        items: [{ kind: 'standard', product_id: target.ids.drink, quantity: 3 }],
        ...(fulfillment === 'delivery'
          ? {
              delivery_street: 'Rua X',
              delivery_number: '1',
              delivery_zone_id: target.ids.zone,
            }
          : {}),
      },
    }),
  );
}

const transition = (order: Order, to: string, version?: number | null) =>
  rpc('transition_order_status', {
    p_order_id: order.order_id,
    p_to_status: to,
    p_note: 'Motivo do teste',
    ...(version === undefined ? {} : { p_expected_version: version }),
  });

const confirmPayment = (order: Order, version?: number | null) =>
  rpc('confirm_order_payment', {
    p_order_id: order.order_id,
    ...(version === undefined ? {} : { p_expected_version: version }),
  });

const run = (actor: Actor | null, sql: string, params: unknown[] = []) =>
  db.as(actor, async (s) => (await s.query(sql, params)).rowCount ?? 0);

/** Conteúdo de todas as tabelas, para provar que nada mudou. */
async function snapshot() {
  const tables = await db.sql<{ name: string }>(
    `SELECT format('%I.%I', schemaname, tablename) AS name FROM pg_tables
     WHERE schemaname IN ('public', 'storage') ORDER BY 1`,
  );
  const state: Record<string, unknown> = {};
  for (const { name } of tables) {
    state[name] = await db.sql(
      `SELECT to_jsonb(t) AS row FROM ${name} t ORDER BY to_jsonb(t)::text`,
    );
  }
  return state;
}

const CATALOG_TABLES = [
  'categories',
  'products',
  'pizza_sizes',
  'pizza_flavors',
  'flavor_prices',
  'crusts',
  'extras',
  'delivery_zones',
  'coupons',
];

const touch = (table: string) =>
  `UPDATE public.${table} SET tenant_id = tenant_id WHERE tenant_id = $1`;

const storageInsert = (actor: Actor, tenantId: string) =>
  run(
    actor,
    "INSERT INTO storage.objects (bucket_id, name) VALUES ('tenant-assets', $1)",
    [`${tenantId}/${randomUUID()}.png`],
  );

beforeAll(async () => {
  db = await TestDb.create();
  await db.seedFixture(shop);
  await db.seedFixture(ownShop);
  owner = await db.addMember(shop.tenantId, 'owner');
  manager = await db.addMember(shop.tenantId, 'manager');
  staff = await db.addMember(shop.tenantId, 'staff');
  superadmin = await db.createSuperadmin();
  superadminAal1 = { ...superadmin, aal: 'aal1' };
  const dual = await db.createSuperadmin();
  ownerSuperadminAal1 = { ...dual, aal: 'aal1' };
  await db.sql(
    "INSERT INTO public.tenant_members (tenant_id, user_id, role) VALUES ($1, $2, 'owner')",
    [ownShop.tenantId, dual.id],
  );
  await db.sql(
    "INSERT INTO public.promotions (tenant_id, title, starting_price_cents) VALUES ($1, 'Promo', 100)",
    [shop.tenantId],
  );

  await placeOrder();
});

afterAll(async () => {
  await db.close();
});

describe('0023: SuperAdmin sem MFA', () => {
  it('não altera nenhuma tabela pela API direta', async () => {
    const before = await snapshot();
    const tables = await db.sql<{ name: string; column: string }>(
      `SELECT t.tablename AS name, a.attname AS column
       FROM pg_tables t
       JOIN pg_attribute a ON a.attrelid = format('public.%I', t.tablename)::regclass
        AND a.attnum = 1
       WHERE t.schemaname = 'public'`,
    );
    expect(tables.length).toBeGreaterThan(20);

    for (const { name, column } of tables) {
      // O próprio perfil continua editável: é o único registro que ele possui.
      const others =
        name === 'profiles' ? ` WHERE id <> '${superadminAal1.id}'` : '';
      for (const sql of [
        `UPDATE public.${name} SET ${column} = ${column}${others}`,
        `DELETE FROM public.${name}${others}`,
      ]) {
        const changed = await run(superadminAal1, sql).catch((error: Error) => {
          expect(error.message, sql).toMatch(/permission denied|row-level security/);
          return 0;
        });
        expect(changed, sql).toBe(0);
      }
    }

    const inserts: Array<[string, unknown[]]> = [
      [
        "INSERT INTO public.categories (tenant_id, slug, name) VALUES ($1, 'x', 'X')",
        [shop.tenantId],
      ],
      [
        "INSERT INTO public.coupons (tenant_id, code, discount_type, discount_value) VALUES ($1, 'X', 'percentage', 99)",
        [shop.tenantId],
      ],
      [
        "INSERT INTO public.delivery_zones (tenant_id, neighborhood, fee_cents) VALUES ($1, 'X', 0)",
        [shop.tenantId],
      ],
      [
        "INSERT INTO public.promotions (tenant_id, title, starting_price_cents) VALUES ($1, 'X', 1)",
        [shop.tenantId],
      ],
      ["INSERT INTO public.tenants (slug, name) VALUES ('intruso', 'Intruso')", []],
      [
        "INSERT INTO public.tenant_members (tenant_id, user_id, role) VALUES ($1, $2, 'owner')",
        [shop.tenantId, superadminAal1.id],
      ],
    ];
    for (const [sql, params] of inserts) {
      await expect(run(superadminAal1, sql, params), sql).rejects.toThrow(
        /row-level security/,
      );
    }
    await expect(storageInsert(superadminAal1, shop.tenantId)).rejects.toThrow(
      /row-level security/,
    );

    expect(await snapshot()).toEqual(before);
  });

  it('não lê dados privados de outros estabelecimentos', async () => {
    for (const table of ['orders', 'order_items', 'audit_logs', 'coupons', 'subscriptions']) {
      expect(await run(superadminAal1, `SELECT 1 FROM public.${table}`), table).toBe(0);
    }
    expect(
      await run(superadminAal1, 'SELECT 1 FROM public.profiles WHERE id <> $1', [
        superadminAal1.id,
      ]),
    ).toBe(0);
    // O próprio perfil continua legível: o painel precisa dele para pedir o MFA.
    expect(
      await run(superadminAal1, 'SELECT 1 FROM public.profiles WHERE is_superadmin'),
    ).toBe(1);
  });

  it('é recusado em todas as RPCs privilegiadas', async () => {
    const order = await placeOrder();
    const calls = [
      rpc('superadmin_platform_metrics'),
      rpc('superadmin_list_users'),
      rpc('superadmin_onboard_tenant', { p_payload: { name: 'X', slug: 'x-loja' } }),
      rpc('admin_list_team_members', { p_tenant_id: shop.tenantId }),
      rpc('admin_list_tenant_invites', { p_tenant_id: shop.tenantId }),
      rpc('admin_create_tenant_invite', {
        p_tenant_id: shop.tenantId,
        p_email: 'a@exemplo.local',
        p_role: 'owner',
      }),
      rpc('admin_update_team_member', {
        p_tenant_id: shop.tenantId,
        p_user_id: staff.id,
        p_action: 'deactivate',
      }),
      rpc('admin_upsert_flavor_prices', {
        p_tenant_id: shop.tenantId,
        p_entries: JSON.stringify([]),
      }),
      rpc('admin_save_business_hours', {
        p_tenant_id: shop.tenantId,
        p_hours: JSON.stringify([]),
      }),
      transition(order, 'confirmed', 1),
      confirmPayment(order, 1),
      rpc('anonymize_order_pii', { p_order_id: order.order_id }),
    ];
    const before = await snapshot();
    for (const call of calls) {
      await expect(db.as(superadminAal1, call)).rejects.toThrow(
        /UNAUTHORIZED|SUPERADMIN_REQUIRED|MFA_AAL2_REQUIRED|FORBIDDEN/,
      );
    }
    expect(await snapshot()).toEqual(before);
  });

  it('continua sem privilégio mesmo com a antiga chave de MFA desligada', async () => {
    await db.sql(
      `UPDATE public.platform_settings
       SET value = '{"require_aal2_for_privileged_ops": false}' WHERE key = 'mfa_policy'`,
    );
    expect(await run(superadminAal1, touch('coupons'), [shop.tenantId])).toBe(0);
    await expect(
      db.as(superadminAal1, rpc('superadmin_platform_metrics')),
    ).rejects.toThrow('SUPERADMIN_REQUIRED');
  });

  it('com MFA, o SuperAdmin continua operando', async () => {
    for (const table of CATALOG_TABLES) {
      expect(await run(superadmin, touch(table), [shop.tenantId]), table).toBeGreaterThan(0);
    }
    expect(
      await run(superadmin, 'UPDATE public.tenants SET name = name WHERE id = $1', [
        shop.tenantId,
      ]),
    ).toBe(1);
    await expect(storageInsert(superadmin, shop.tenantId)).resolves.toBe(1);
    await expect(
      db.as(superadmin, rpc('superadmin_platform_metrics')),
    ).resolves.toBeTruthy();
  });
});

describe('0023: permissões dos lojistas preservadas', () => {
  it.each([
    ['owner', () => owner],
    ['manager', () => manager],
  ])('%s sem MFA mantém a escrita de catálogo, promoções, horários e arquivos', async (_role, who) => {
    for (const table of [...CATALOG_TABLES, 'promotions']) {
      expect(await run(who(), touch(table), [shop.tenantId]), table).toBeGreaterThan(0);
    }
    await db.as(
      who(),
      rpc('admin_save_business_hours', {
        p_tenant_id: shop.tenantId,
        p_hours: JSON.stringify([
          { day_of_week: 0, opens_at: '10:00', closes_at: '22:00', is_closed: true },
        ]),
      }),
    );
    // Sem horários cadastrados a loja volta a aceitar pedidos nos testes seguintes.
    expect(await run(who(), touch('business_hours'), [shop.tenantId])).toBe(1);
    await run(who(), 'DELETE FROM public.business_hours WHERE tenant_id = $1', [
      shop.tenantId,
    ]);
    await expect(storageInsert(who(), shop.tenantId)).resolves.toBe(1);
    await expect(storageInsert(who(), ownShop.tenantId)).rejects.toThrow(
      /row-level security/,
    );
  });

  it('owner altera os dados da loja usados pelo painel, sem driblar a plataforma', async () => {
    expect(
      await run(
        owner,
        `UPDATE public.tenants SET hours_display = 'x', pickup_enabled = pickup_enabled,
           pizza_pricing_rule = pizza_pricing_rule, is_manually_open = is_manually_open
         WHERE id = $1`,
        [shop.tenantId],
      ),
    ).toBe(1);
    await expect(
      run(owner, 'UPDATE public.tenants SET accepting_orders = false WHERE id = $1', [
        shop.tenantId,
      ]),
    ).rejects.toThrow('PLATFORM_LOCK_BYPASS_DENIED');
    expect(await run(staff, touch('products'), [shop.tenantId])).toBe(0);

    // A tela Equipe da main ainda grava o convite direto na tabela.
    const invite = (email: string) =>
      [
        "INSERT INTO public.tenant_invites (tenant_id, email, role) VALUES ($1, $2, 'staff')",
        [shop.tenantId, email],
      ] as const;
    const [sql, params] = invite('direto@exemplo.local');
    await expect(run(owner, sql, [...params])).resolves.toBe(1);
    await expect(run(manager, sql, [...invite('outro@exemplo.local')[1]])).rejects.toThrow(
      /row-level security/,
    );
  });

  it('SuperAdmin que é proprietário age só na própria loja enquanto não faz MFA', async () => {
    const actor = ownerSuperadminAal1;
    const own = await placeOrder('pickup', ownShop);
    // Depois do pedido: horários cadastrados podem fechar a loja no dia do teste.
    for (const tenant of [shop.tenantId, ownShop.tenantId]) {
      await db.sql(
        "INSERT INTO public.business_hours (tenant_id, day_of_week, opens_at, closes_at) VALUES ($1, 1, '10:00', '22:00')",
        [tenant],
      );
    }
    for (const table of [...CATALOG_TABLES, 'business_hours']) {
      expect(await run(actor, touch(table), [ownShop.tenantId]), table).toBeGreaterThan(0);
      expect(await run(actor, touch(table), [shop.tenantId]), table).toBe(0);
    }
    await expect(
      db.as(actor, rpc('admin_list_team_members', { p_tenant_id: ownShop.tenantId })),
    ).resolves.toBeTruthy();
    await db.as(actor, transition(own, 'confirmed', 1));
    await db.as(actor, confirmPayment(own, 2));
    await db.as(actor, rpc('anonymize_order_pii', { p_order_id: own.order_id }));
    await db.sql('DELETE FROM public.business_hours');
  });
});

describe('0023: controle de concorrência obrigatório', () => {
  it.each([
    ['omitida', undefined],
    ['nula', null],
  ])('recusa versão %s sem alterar nada', async (_label, version) => {
    const order = await placeOrder();
    const before = await snapshot();
    await expect(db.as(staff, transition(order, 'confirmed', version))).rejects.toThrow(
      'EXPECTED_VERSION_REQUIRED',
    );
    await expect(db.as(staff, confirmPayment(order, version))).rejects.toThrow(
      'EXPECTED_VERSION_REQUIRED',
    );
    expect(await snapshot()).toEqual(before);
  });

  it('recusa versão antiga, aceita a atual e não revela pedido a estranhos', async () => {
    const order = await placeOrder();
    const outsider = await db.addMember(ownShop.tenantId, 'staff');
    await expect(db.as(outsider, confirmPayment(order, null))).rejects.toThrow(
      'UNAUTHORIZED',
    );
    await db.as(staff, transition(order, 'confirmed', 1));
    await expect(db.as(staff, confirmPayment(order, 1))).rejects.toThrow(
      'CONCURRENT_MODIFICATION',
    );
    await db.as(staff, confirmPayment(order, 2));
    // Repetir a confirmação continua idempotente, mas também exige a versão.
    await expect(db.as(staff, confirmPayment(order, 2))).resolves.toMatchObject({
      already_confirmed: true,
    });
    await expect(db.as(staff, confirmPayment(order))).rejects.toThrow(
      'EXPECTED_VERSION_REQUIRED',
    );
  });
});

describe('0023: status compatível com entrega ou retirada', () => {
  it.each([
    ['pickup', 'ready_for_pickup', 'out_for_delivery'],
    ['delivery', 'out_for_delivery', 'ready_for_pickup'],
  ] as const)('pedido %s segue para %s e nunca para %s', async (type, right, wrong) => {
    const order = await placeOrder(type);
    await db.as(staff, transition(order, 'confirmed', 1));
    await db.as(staff, transition(order, 'preparing', 2));
    await expect(db.as(staff, transition(order, wrong, 3))).rejects.toThrow(
      'INVALID_STATUS_TRANSITION',
    );
    await db.as(staff, transition(order, right, 3));
    await db.as(staff, transition(order, 'delivered', 4));

    const cancelled = await placeOrder(type);
    await db.as(staff, transition(cancelled, 'confirmed', 1));
    await db.as(staff, transition(cancelled, 'preparing', 2));
    await db.as(staff, transition(cancelled, 'cancelled', 3));
  });

  it.each([
    ['delivery', 'ready_for_pickup', 'delivered'],
    ['pickup', 'out_for_delivery', 'cancelled'],
  ] as const)(
    'pedido antigo %s preso em %s ainda pode ir para %s',
    async (type, stored, next) => {
      const order = await placeOrder(type);
      await db.sql('UPDATE public.orders SET status = $2 WHERE id = $1', [
        order.order_id,
        stored,
      ]);
      await expect(db.as(staff, transition(order, next, 1))).resolves.toMatchObject({
        status: next,
      });
    },
  );
});
