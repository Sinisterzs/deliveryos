-- DeliveryOS — Seed Exclusivo para Ambiente Demonstrativo Online
-- Dados 100% fictícios, idempotentes e compatíveis com a migration 0007 (sem duplicidades).
-- Todos os estabelecimentos permanecem com is_demo = true e accepting_orders = false.

DO $$
BEGIN
-- ============================================================
-- TENANT DEMO 1: Forno Sul Pizzaria (00000000-0000-4000-a000-000000000002)
-- ============================================================
UPDATE public.tenants
SET
  is_demo = true,
  accepting_orders = false,
  is_active = true
WHERE id = '00000000-0000-4000-a000-000000000002';

INSERT INTO public.subscriptions (tenant_id, plan_name, status, monthly_price_cents)
VALUES ('00000000-0000-4000-a000-000000000002', 'Plano Demonstrativo', 'active', 0)
ON CONFLICT (tenant_id) DO NOTHING;

INSERT INTO public.categories (id, tenant_id, slug, name, description, sort_order) VALUES
  ('10000000-0000-4000-a000-000000000101', '00000000-0000-4000-a000-000000000002', 'combos', 'Combos e Promoções', 'Combos demonstrativos do delivery', 1)
ON CONFLICT (tenant_id, slug) DO NOTHING;

INSERT INTO public.products (id, tenant_id, category_id, slug, kind, name, description, starting_price_cents, price_source, image_url, badge, sort_order) VALUES
  ('40000000-0000-4000-a000-000000000101', '00000000-0000-4000-a000-000000000002', '10000000-0000-4000-a000-000000000101', 'combo-media-sul', 'combo', 'Combo Média + Refrigerante 2L', '1 Pizza Média (30 cm, 6 fatias) + 1 Refrigerante 2L.', 7200, 'demo_estimated', '/images/demo/campos-pizza/combo-super.png', 'Combo Demo', 1)
ON CONFLICT (tenant_id, slug) DO NOTHING;

-- ============================================================
-- TENANT DEMO 2: Bela Massa Cantina (isolamento multi-tenant)
-- ============================================================
INSERT INTO public.tenants (
  id, slug, name, short_monogram, theme_config,
  address_street, address_number, address_neighborhood, address_city, address_state, address_full,
  contact_phone, hours_display, pizza_pricing_rule, is_manually_open, accepting_orders,
  estimated_delivery_min, estimated_delivery_max, is_active, is_demo
) VALUES (
  '00000000-0000-4000-b000-000000000002',
  'bela-massa-demo',
  'Bela Massa Cantina (Demo)',
  'BM',
  '{"bg":"#121212","surface":"#1C1C1C","surfaceElevated":"#242424","primary":"#D97706","primaryHover":"#B45309","text":"#FFFFFF","cream":"#F5EFE6","textMuted":"#A3A3A3","border":"#2C2C2C"}'::jsonb,
  'Avenida Central Fictícia',
  '250',
  'Centro',
  'Cidade Modelo',
  'SC',
  'Avenida Central Fictícia, 250 — Centro, Cidade Modelo/SC (Demonstrativo)',
  '(00) 00000-0000',
  '19h00 às 23h00',
  'average_flavor',
  true,
  false,
  35,
  50,
  true,
  true
) ON CONFLICT (id) DO NOTHING;

INSERT INTO public.subscriptions (tenant_id, plan_name, status, monthly_price_cents)
VALUES ('00000000-0000-4000-b000-000000000002', 'Plano Demonstrativo', 'active', 0)
ON CONFLICT (tenant_id) DO NOTHING;

INSERT INTO public.categories (id, tenant_id, slug, name, description, sort_order) VALUES
  ('10000000-0000-4000-b000-000000000101', '00000000-0000-4000-b000-000000000002', 'pizzas', 'Pizzas Artesanais', 'Catálogo demonstrativo independente', 1)
ON CONFLICT (tenant_id, slug) DO NOTHING;

INSERT INTO public.products (id, tenant_id, category_id, slug, kind, name, description, starting_price_cents, price_source, image_url, sort_order) VALUES
  ('40000000-0000-4000-b000-000000000101', '00000000-0000-4000-b000-000000000002', '10000000-0000-4000-b000-000000000101', 'margherita-demo', 'standard', 'Margherita (Demo)', 'Produto demonstrativo exclusivo do segundo estabelecimento.', 5800, 'demo_estimated', '/images/demo/campos-pizza/pizza-especial.png', 1)
ON CONFLICT (tenant_id, slug) DO NOTHING;
END $$;
