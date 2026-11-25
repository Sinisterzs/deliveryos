import { DEFAULT_STOREFRONT_THEME } from '@/features/tenant/tenant-context';
import { getSupabaseClient } from '@/lib/supabase';
import type { TenantStorefrontData, TenantTheme } from '@/types/domain';

function parseThemeConfig(raw: unknown): TenantTheme {
  if (!raw || typeof raw !== 'object') {
    return DEFAULT_STOREFRONT_THEME;
  }
  const obj = raw as Record<string, unknown>;
  return {
    bg: typeof obj.bg === 'string' ? obj.bg : DEFAULT_STOREFRONT_THEME.bg,
    surface:
      typeof obj.surface === 'string'
        ? obj.surface
        : DEFAULT_STOREFRONT_THEME.surface,
    surfaceElevated:
      typeof obj.surfaceElevated === 'string'
        ? obj.surfaceElevated
        : DEFAULT_STOREFRONT_THEME.surfaceElevated,
    primary:
      typeof obj.primary === 'string'
        ? obj.primary
        : DEFAULT_STOREFRONT_THEME.primary,
    primaryHover:
      typeof obj.primaryHover === 'string'
        ? obj.primaryHover
        : DEFAULT_STOREFRONT_THEME.primaryHover,
    text:
      typeof obj.text === 'string' ? obj.text : DEFAULT_STOREFRONT_THEME.text,
    cream:
      typeof obj.cream === 'string'
        ? obj.cream
        : DEFAULT_STOREFRONT_THEME.cream,
    textMuted:
      typeof obj.textMuted === 'string'
        ? obj.textMuted
        : DEFAULT_STOREFRONT_THEME.textMuted,
    border:
      typeof obj.border === 'string'
        ? obj.border
        : DEFAULT_STOREFRONT_THEME.border,
  };
}

export async function fetchTenantStorefrontFromSupabase(
  slug: string,
): Promise<TenantStorefrontData | null> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return null;
  }

  const { data: tenantRow, error: tenantError } = await supabase
    .from('tenants')
    .select('*')
    .eq('slug', slug)
    .eq('is_active', true)
    .maybeSingle();

  if (tenantError || !tenantRow) {
    return null;
  }

  const tenantId = tenantRow.id;

  const [
    categoriesRes,
    sizesRes,
    flavorsRes,
    flavorPricesRes,
    productsRes,
    crustsRes,
    extrasRes,
    promotionsRes,
    zonesRes,
  ] = await Promise.all([
    supabase
      .from('categories')
      .select('*')
      .eq('tenant_id', tenantId)
      .eq('is_available', true)
      .order('sort_order'),
    supabase
      .from('pizza_sizes')
      .select('*')
      .eq('tenant_id', tenantId)
      .eq('is_available', true)
      .order('sort_order'),
    supabase
      .from('pizza_flavors')
      .select('*')
      .eq('tenant_id', tenantId)
      .eq('is_available', true)
      .order('sort_order'),
    supabase
      .from('flavor_prices')
      .select('*')
      .eq('tenant_id', tenantId)
      .eq('is_available', true),
    supabase
      .from('products')
      .select('*')
      .eq('tenant_id', tenantId)
      .eq('is_available', true)
      .order('sort_order'),
    supabase
      .from('crusts')
      .select('*')
      .eq('tenant_id', tenantId)
      .eq('is_available', true)
      .order('sort_order'),
    supabase
      .from('extras')
      .select('*')
      .eq('tenant_id', tenantId)
      .eq('is_available', true)
      .order('sort_order'),
    supabase
      .from('promotions')
      .select('*')
      .eq('tenant_id', tenantId)
      .eq('is_active', true)
      .order('sort_order'),
    supabase
      .from('delivery_zones')
      .select('*')
      .eq('tenant_id', tenantId)
      .eq('is_active', true)
      .order('neighborhood'),
    supabase.rpc('get_public_store_status', { p_slug: slug }),
  ]);

  const statusPayload = (
    (await supabase.rpc('get_public_store_status', { p_slug: slug })).data ??
    null
  ) as {
    is_manually_open?: boolean;
    accepting_orders?: boolean;
    subscription_active?: boolean;
  } | null;

  const priceMapByFlavor = new Map<string, Record<string, number>>();
  for (const row of flavorPricesRes.data ?? []) {
    const existing = priceMapByFlavor.get(row.flavor_id) ?? {};
    existing[row.size_id] = row.price_cents;
    priceMapByFlavor.set(row.flavor_id, existing);
  }

  return {
    tenant: {
      id: tenantRow.id,
      slug: tenantRow.slug,
      name: tenantRow.name,
      shortMonogram: tenantRow.short_monogram,
      logoUrl: tenantRow.logo_url,
      theme: parseThemeConfig(tenantRow.theme_config),
      pizzaPricingRule: tenantRow.pizza_pricing_rule,
      isManuallyOpen:
        statusPayload?.is_manually_open ?? tenantRow.is_manually_open,
      acceptingOrders:
        statusPayload?.accepting_orders ?? tenantRow.accepting_orders,
      estimatedDeliveryMinutesMin: tenantRow.estimated_delivery_min,
      estimatedDeliveryMinutesMax: tenantRow.estimated_delivery_max,
      subscriptionStatus:
        statusPayload?.subscription_active === false ? 'suspended' : 'active',
      dataSource: 'supabase',
    },
    address: {
      street: tenantRow.address_street,
      number: tenantRow.address_number,
      neighborhood: tenantRow.address_neighborhood,
      city: tenantRow.address_city,
      state: tenantRow.address_state,
      fullFormatted: tenantRow.address_full,
    },
    hours: {
      displayLabel: tenantRow.hours_display,
      opensAt: '18:30',
      closesAt: '00:00',
      timezone: 'America/Sao_Paulo',
    },
    contact: {
      phoneDisplay: tenantRow.contact_phone,
    },
    promotions: (promotionsRes.data ?? []).map((p) => ({
      id: p.id,
      title: p.title,
      subtitle: p.subtitle,
      badge: p.badge,
      startingPriceCents: p.starting_price_cents,
      priceSource: p.price_source,
      imageUrl: p.image_url,
      ctaLabel: p.cta_label,
      actionType: p.action_type,
      targetProductId: p.target_product_id ?? undefined,
    })),
    categories: (categoriesRes.data ?? []).map((c) => ({
      id: c.id,
      slug: c.slug,
      name: c.name,
      description: c.description ?? undefined,
    })),
    pizzaSizes: (sizesRes.data ?? []).map((s) => ({
      id: s.id,
      name: s.name,
      diameterCm: s.diameter_cm,
      slices: s.slices,
      maxFlavors: s.max_flavors,
      startingPriceCents: s.starting_price_cents,
      priceSource: s.price_source,
    })),
    pizzaFlavors: (flavorsRes.data ?? []).map((f) => ({
      id: f.id,
      name: f.name,
      description: f.description,
      flavorType: f.flavor_type,
      categoryLabel: f.category_label,
      imageUrl: f.image_url,
      pricesBySizeCents: priceMapByFlavor.get(f.id) ?? {},
      priceSource: f.price_source,
    })),
    crusts: (crustsRes.data ?? []).map((c) => ({
      id: c.id,
      name: c.name,
      priceCents: c.price_cents,
      priceSource: c.price_source,
    })),
    extras: (extrasRes.data ?? []).map((e) => ({
      id: e.id,
      name: e.name,
      priceCents: e.price_cents,
      priceSource: e.price_source,
    })),
    products: (productsRes.data ?? []).map((p) => ({
      id: p.id,
      categoryId: p.category_id,
      kind: p.kind,
      name: p.name,
      description: p.description,
      startingPriceCents: p.starting_price_cents,
      priceSource: p.price_source,
      imageUrl: p.image_url,
      sizeId: p.size_id ?? undefined,
      flavorId: p.flavor_id ?? undefined,
      badge: p.badge ?? undefined,
    })),
    deliveryZones: (zonesRes.data ?? []).map((z) => ({
      id: z.id,
      neighborhood: z.neighborhood,
      feeCents: z.fee_cents,
      estimatedMinutesMin: z.estimated_min,
      estimatedMinutesMax: z.estimated_max,
      priceSource: z.price_source,
    })),
  };
}
