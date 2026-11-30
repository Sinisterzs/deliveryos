import { randomUUID } from 'node:crypto';

/**
 * Estabelecimento descartável, com catálogo próprio e IDs aleatórios.
 * Usado pelos testes remotos e validado contra o schema em `npm run test:db`.
 */
export function buildTenantFixture(options: { acceptingOrders?: boolean } = {}) {
  const tenantId = randomUUID();
  const slug = `it-${tenantId.slice(0, 13)}`;
  const ids = {
    category: randomUUID(),
    size: randomUUID(),
    margherita: randomUUID(),
    calabresa: randomUUID(),
    chocolate: randomUUID(),
    crust: randomUUID(),
    extra: randomUUID(),
    drink: randomUUID(),
    combo: randomUUID(),
    zone: randomUUID(),
    coupon: randomUUID(),
  };
  const owned = <T extends object>(row: T) => ({ tenant_id: tenantId, ...row });
  const flavors = [
    { id: ids.margherita, slug: 'margherita', name: 'Margherita', price: 6000 },
    { id: ids.calabresa, slug: 'calabresa', name: 'Calabresa', price: 6400 },
    { id: ids.chocolate, slug: 'chocolate', name: 'Chocolate', price: 6600 },
  ];

  /** Na ordem de inserção exigida pelas chaves estrangeiras. */
  const tables: Array<[table: string, rows: Record<string, unknown>[]]> = [
    [
      'tenants',
      [
        {
          id: tenantId,
          slug,
          name: `Teste descartável ${slug}`,
          pizza_pricing_rule: 'average_flavor',
          accepting_orders: options.acceptingOrders ?? false,
          is_manually_open: true,
          is_demo: true,
        },
      ],
    ],
    ['subscriptions', [owned({ status: 'active' })]],
    ['categories', [owned({ id: ids.category, slug: 'geral', name: 'Geral' })]],
    [
      'pizza_sizes',
      [
        owned({
          id: ids.size,
          slug: 'media',
          name: 'Média',
          diameter_cm: 30,
          slices: 6,
          max_flavors: 2,
          starting_price_cents: 6000,
        }),
      ],
    ],
    [
      'pizza_flavors',
      flavors.map(({ id, slug: flavorSlug, name }) =>
        owned({ id, slug: flavorSlug, name }),
      ),
    ],
    [
      'flavor_prices',
      flavors.map(({ id, price }) =>
        owned({ flavor_id: id, size_id: ids.size, price_cents: price }),
      ),
    ],
    ['crusts', [owned({ id: ids.crust, name: 'Catupiry', price_cents: 1000 })]],
    ['extras', [owned({ id: ids.extra, name: 'Bacon', price_cents: 700 })]],
    [
      'products',
      [
        owned({
          id: ids.drink,
          category_id: ids.category,
          slug: 'refri',
          kind: 'standard',
          name: 'Refrigerante',
          starting_price_cents: 1200,
        }),
        owned({
          id: ids.combo,
          category_id: ids.category,
          slug: 'combo',
          kind: 'combo',
          name: 'Combo',
          starting_price_cents: 5000,
        }),
      ],
    ],
    [
      'delivery_zones',
      [owned({ id: ids.zone, neighborhood: 'Centro', fee_cents: 700 })],
    ],
    [
      'coupons',
      [
        owned({
          id: ids.coupon,
          code: 'DEMO10',
          discount_type: 'percentage',
          discount_value: 10,
          min_order_cents: 3000,
        }),
      ],
    ],
  ];

  return { tenantId, slug, name: `Teste descartável ${slug}`, ids, tables };
}

export type TenantFixture = ReturnType<typeof buildTenantFixture>;
