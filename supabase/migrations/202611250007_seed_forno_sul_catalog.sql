-- DeliveryOS — Fase 4: Catálogo completo para o estabelecimento fictício forno-sul-demo
-- Mantém accepting_orders = false por padrão e não altera campos-pizza.

INSERT INTO public.business_hours (tenant_id, day_of_week, opens_at, closes_at, is_closed)
SELECT '00000000-0000-4000-a000-000000000002', d, '19:00'::time, '23:30'::time, false
FROM generate_series(0, 6) AS d
ON CONFLICT (tenant_id, day_of_week) DO NOTHING;

INSERT INTO public.categories (id, tenant_id, slug, name, description, sort_order) VALUES
  ('10000000-0000-4000-a000-000000000102', '00000000-0000-4000-a000-000000000002', 'monte-sua-pizza', 'Monte sua Pizza', 'Escolha o tamanho e combine sabores', 2),
  ('10000000-0000-4000-a000-000000000103', '00000000-0000-4000-a000-000000000002', 'bebidas', 'Bebidas', 'Refrigerantes e água', 3)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.pizza_sizes (id, tenant_id, slug, name, diameter_cm, slices, max_flavors, starting_price_cents, price_source, sort_order) VALUES
  ('20000000-0000-4000-a000-000000000101', '00000000-0000-4000-a000-000000000002', 'broto', 'Broto', 25, 4, 2, 4800, 'demo_estimated', 1),
  ('20000000-0000-4000-a000-000000000102', '00000000-0000-4000-a000-000000000002', 'media', 'Média', 30, 6, 2, 6000, 'demo_estimated', 2),
  ('20000000-0000-4000-a000-000000000103', '00000000-0000-4000-a000-000000000002', 'grande', 'Grande', 35, 9, 3, 7400, 'demo_estimated', 3)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.pizza_flavors (id, tenant_id, slug, name, description, flavor_type, category_label, image_url, price_source, sort_order) VALUES
  ('30000000-0000-4000-a000-000000000101', '00000000-0000-4000-a000-000000000002', 'margherita-sul', 'Margherita Artesanal', 'Molho de tomate, mussarela fresca e manjericão.', 'savory', 'Tradicional', '/images/demo/campos-pizza/pizza-especial.png', 'demo_estimated', 1),
  ('30000000-0000-4000-a000-000000000102', '00000000-0000-4000-a000-000000000002', 'calabresa-sul', 'Calabresa da Casa', 'Calabresa fatiada, cebola roxa e orégano.', 'savory', 'Tradicional', '/images/demo/campos-pizza/pizza-salgada.png', 'demo_estimated', 2),
  ('30000000-0000-4000-a000-000000000103', '00000000-0000-4000-a000-000000000002', 'chocolate-sul', 'Chocolate Belga', 'Ganache de chocolate ao leite com raspas.', 'sweet', 'Doce', '/images/demo/campos-pizza/pizza-doce.png', 'demo_estimated', 3)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.flavor_prices (id, tenant_id, flavor_id, size_id, price_cents) VALUES
  ('60000000-0000-4000-a000-000000000101', '00000000-0000-4000-a000-000000000002', '30000000-0000-4000-a000-000000000101', '20000000-0000-4000-a000-000000000101', 4800),
  ('60000000-0000-4000-a000-000000000102', '00000000-0000-4000-a000-000000000002', '30000000-0000-4000-a000-000000000101', '20000000-0000-4000-a000-000000000102', 6000),
  ('60000000-0000-4000-a000-000000000103', '00000000-0000-4000-a000-000000000002', '30000000-0000-4000-a000-000000000101', '20000000-0000-4000-a000-000000000103', 7400),
  ('60000000-0000-4000-a000-000000000104', '00000000-0000-4000-a000-000000000002', '30000000-0000-4000-a000-000000000102', '20000000-0000-4000-a000-000000000101', 5000),
  ('60000000-0000-4000-a000-000000000105', '00000000-0000-4000-a000-000000000002', '30000000-0000-4000-a000-000000000102', '20000000-0000-4000-a000-000000000102', 6400),
  ('60000000-0000-4000-a000-000000000106', '00000000-0000-4000-a000-000000000002', '30000000-0000-4000-a000-000000000102', '20000000-0000-4000-a000-000000000103', 7800),
  ('60000000-0000-4000-a000-000000000107', '00000000-0000-4000-a000-000000000002', '30000000-0000-4000-a000-000000000103', '20000000-0000-4000-a000-000000000101', 5200),
  ('60000000-0000-4000-a000-000000000108', '00000000-0000-4000-a000-000000000002', '30000000-0000-4000-a000-000000000103', '20000000-0000-4000-a000-000000000102', 6600),
  ('60000000-0000-4000-a000-000000000109', '00000000-0000-4000-a000-000000000002', '30000000-0000-4000-a000-000000000103', '20000000-0000-4000-a000-000000000103', 8000)
ON CONFLICT (flavor_id, size_id) DO NOTHING;

INSERT INTO public.crusts (id, tenant_id, name, price_cents, price_source, sort_order) VALUES
  ('70000000-0000-4000-a000-000000000101', '00000000-0000-4000-a000-000000000002', 'Borda tradicional', 0, 'demo_estimated', 1),
  ('70000000-0000-4000-a000-000000000102', '00000000-0000-4000-a000-000000000002', 'Borda de Catupiry', 1000, 'demo_estimated', 2)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.extras (id, tenant_id, name, price_cents, price_source, sort_order) VALUES
  ('80000000-0000-4000-a000-000000000101', '00000000-0000-4000-a000-000000000002', 'Bacon extra', 700, 'demo_estimated', 1),
  ('80000000-0000-4000-a000-000000000102', '00000000-0000-4000-a000-000000000002', 'Rúcula fresca', 500, 'demo_estimated', 2)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.products (id, tenant_id, category_id, slug, kind, name, description, starting_price_cents, price_source, image_url, size_id, sort_order) VALUES
  ('40000000-0000-4000-a000-000000000102', '00000000-0000-4000-a000-000000000002', '10000000-0000-4000-a000-000000000102', 'size-media-sul', 'pizza_size', 'Pizza Média (30 cm)', '6 fatias • Até 2 sabores.', 6000, 'demo_estimated', '/images/demo/campos-pizza/hero-pizza.png', '20000000-0000-4000-a000-000000000102', 1),
  ('40000000-0000-4000-a000-000000000103', '00000000-0000-4000-a000-000000000002', '10000000-0000-4000-a000-000000000103', 'refri-2l-sul', 'standard', 'Refrigerante 2L (Demo)', 'Garrafa 2L gelada.', 1200, 'demo_estimated', '/images/demo/campos-pizza/bebidas.png', NULL, 1)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.promotions (id, tenant_id, title, subtitle, badge, starting_price_cents, price_source, image_url, cta_label, action_type, sort_order) VALUES
  ('50000000-0000-4000-a000-000000000101', '00000000-0000-4000-a000-000000000002', 'Monte sua Pizza (Forno Sul)', 'Combine até 3 sabores em nossas massas artesanais.', 'Demonstrativo', 4800, 'demo_estimated', '/images/demo/campos-pizza/hero-pizza.png', 'Montar pizza', 'open_customizer', 1)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.delivery_zones (id, tenant_id, neighborhood, fee_cents, min_order_cents, estimated_min, estimated_max, price_source) VALUES
  ('90000000-0000-4000-a000-000000000101', '00000000-0000-4000-a000-000000000002', 'Centro (BC)', 700, 0, 30, 45, 'demo_estimated'),
  ('90000000-0000-4000-a000-000000000102', '00000000-0000-4000-a000-000000000002', 'Barra Sul', 900, 0, 35, 50, 'demo_estimated')
ON CONFLICT (tenant_id, neighborhood) DO NOTHING;

INSERT INTO public.coupons (id, tenant_id, code, discount_type, discount_value, min_order_cents, is_active) VALUES
  ('a0000000-0000-4000-a000-000000000101', '00000000-0000-4000-a000-000000000002', 'DEMO10', 'percentage', 10, 3000, true)
ON CONFLICT (tenant_id, code) DO NOTHING;
