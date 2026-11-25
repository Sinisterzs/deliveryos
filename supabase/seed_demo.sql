-- DeliveryOS — Seed Exclusivo para Ambiente Demonstrativo Online
-- Dados 100% fictícios, idempotentes e sem exposição de marcas reais.
-- Todos os estabelecimentos iniciam com is_demo = true e accepting_orders = false.

-- ============================================================
-- TENANT DEMO 1: Forno Sul Pizzaria (forno-sul-demo)
-- ============================================================
INSERT INTO public.tenants (
  id, slug, name, short_monogram, theme_config,
  address_street, address_number, address_neighborhood, address_city, address_state, address_full,
  contact_phone, hours_display, pizza_pricing_rule, is_manually_open, accepting_orders,
  estimated_delivery_min, estimated_delivery_max, is_active, is_demo
) VALUES (
  '00000000-0000-4000-b000-000000000001',
  'forno-sul-demo',
  'Forno Sul Pizzaria',
  'FS',
  '{"bg":"#121212","surface":"#1C1C1C","surfaceElevated":"#242424","primary":"#E52535","primaryHover":"#C81E2D","text":"#FFFFFF","cream":"#F5EFE6","textMuted":"#A3A3A3","border":"#2C2C2C"}'::jsonb,
  'Rua das Palmeiras Fictícias',
  '100',
  'Centro',
  'Cidade Modelo',
  'SC',
  'Rua das Palmeiras Fictícias, 100 — Centro, Cidade Modelo/SC (Ambiente Demonstrativo)',
  '(00) 00000-0000',
  '18h30 às 23h30',
  'highest_flavor',
  true,
  false,
  35,
  50,
  true,
  true
) ON CONFLICT (id) DO NOTHING;

INSERT INTO public.subscriptions (tenant_id, plan_name, status, monthly_price_cents)
VALUES ('00000000-0000-4000-b000-000000000001', 'Plano Demonstrativo', 'active', 0)
ON CONFLICT (tenant_id) DO NOTHING;

INSERT INTO public.business_hours (tenant_id, day_of_week, opens_at, closes_at, is_closed)
SELECT '00000000-0000-4000-b000-000000000001', d, '18:30'::time, '23:30'::time, false
FROM generate_series(0, 6) AS d
ON CONFLICT (tenant_id, day_of_week) DO NOTHING;

INSERT INTO public.categories (id, tenant_id, slug, name, description, sort_order) VALUES
  ('10000000-0000-4000-b000-000000000001', '00000000-0000-4000-b000-000000000001', 'combos', 'Combos e Promoções', 'Combos demonstrativos do delivery', 1),
  ('10000000-0000-4000-b000-000000000002', '00000000-0000-4000-b000-000000000001', 'monte-sua-pizza', 'Monte sua Pizza', 'Escolha o tamanho e combine sabores', 2),
  ('10000000-0000-4000-b000-000000000003', '00000000-0000-4000-b000-000000000001', 'pizzas-tradicionais', 'Pizzas Tradicionais', 'Sabores clássicos no forno artesanal', 3),
  ('10000000-0000-4000-b000-000000000004', '00000000-0000-4000-b000-000000000001', 'pizzas-especiais', 'Pizzas Especiais', 'Combinações selecionadas da casa', 4),
  ('10000000-0000-4000-b000-000000000005', '00000000-0000-4000-b000-000000000001', 'pizzas-doces', 'Pizzas Doces', 'Sobremesas assadas na hora', 5),
  ('10000000-0000-4000-b000-000000000006', '00000000-0000-4000-b000-000000000001', 'bebidas', 'Bebidas', 'Refrigerantes, água e sucos', 6)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.pizza_sizes (id, tenant_id, slug, name, diameter_cm, slices, max_flavors, starting_price_cents, price_source, sort_order) VALUES
  ('20000000-0000-4000-b000-000000000001', '00000000-0000-4000-b000-000000000001', 'brotinho', 'Brotinho', 20, 2, 1, 4200, 'demo_estimated', 1),
  ('20000000-0000-4000-b000-000000000002', '00000000-0000-4000-b000-000000000001', 'broto', 'Broto', 25, 4, 2, 5200, 'demo_estimated', 2),
  ('20000000-0000-4000-b000-000000000003', '00000000-0000-4000-b000-000000000001', 'media', 'Média', 30, 6, 2, 6400, 'demo_estimated', 3),
  ('20000000-0000-4000-b000-000000000004', '00000000-0000-4000-b000-000000000001', 'grande', 'Grande', 35, 9, 3, 7800, 'demo_estimated', 4),
  ('20000000-0000-4000-b000-000000000005', '00000000-0000-4000-b000-000000000001', 'gigante', 'Gigante', 40, 12, 4, 9200, 'demo_estimated', 5),
  ('20000000-0000-4000-b000-000000000006', '00000000-0000-4000-b000-000000000001', 'super-gigante', 'Super Gigante', 45, 16, 4, 10600, 'demo_estimated', 6)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.pizza_flavors (id, tenant_id, slug, name, description, flavor_type, category_label, image_url, price_source, sort_order) VALUES
  ('30000000-0000-4000-b000-000000000001', '00000000-0000-4000-b000-000000000001', 'calabresa', 'Calabresa', 'Molho de tomate artesanal, mussarela, calabresa fatiada, cebola roxa e orégano.', 'savory', 'Tradicional', '/images/demo/campos-pizza/pizza-salgada.png', 'demo_estimated', 1),
  ('30000000-0000-4000-b000-000000000002', '00000000-0000-4000-b000-000000000001', 'mussarela', 'Mussarela', 'Molho de tomate italiano, dupla camada de mussarela e orégano fresco.', 'savory', 'Tradicional', '/images/demo/campos-pizza/pizza-salgada.png', 'demo_estimated', 2),
  ('30000000-0000-4000-b000-000000000003', '00000000-0000-4000-b000-000000000001', 'portuguesa', 'Portuguesa', 'Mussarela, presunto, ovos cozidos, cebola, azeitonas pretas e orégano.', 'savory', 'Tradicional', '/images/demo/campos-pizza/pizza-salgada.png', 'demo_estimated', 3),
  ('30000000-0000-4000-b000-000000000004', '00000000-0000-4000-b000-000000000001', 'frango-catupiry', 'Frango com Catupiry', 'Peito de frango desfiado temperado, mussarela e requeijão cremoso.', 'savory', 'Tradicional', '/images/demo/campos-pizza/pizza-salgada.png', 'demo_estimated', 4),
  ('30000000-0000-4000-b000-000000000005', '00000000-0000-4000-b000-000000000001', 'quatro-queijos', 'Quatro Queijos', 'Mussarela, provolone, parmesão maturado e gorgonzola.', 'savory', 'Especial', '/images/demo/campos-pizza/pizza-especial.png', 'demo_estimated', 5),
  ('30000000-0000-4000-b000-000000000006', '00000000-0000-4000-b000-000000000001', 'pepperoni', 'Pepperoni Artesanal', 'Molho de tomate, mussarela derretida, pepperoni fatiado e manjericão.', 'savory', 'Especial', '/images/demo/campos-pizza/hero-pizza.png', 'demo_estimated', 6),
  ('30000000-0000-4000-b000-000000000007', '00000000-0000-4000-b000-000000000001', 'chocolate-morango', 'Chocolate com Morango', 'Ganache de chocolate meio amargo com morangos frescos fatiados.', 'sweet', 'Doce', '/images/demo/campos-pizza/pizza-doce.png', 'demo_estimated', 7),
  ('30000000-0000-4000-b000-000000000008', '00000000-0000-4000-b000-000000000001', 'prestigio', 'Prestígio', 'Chocolate ao leite cremoso finalizado com coco ralado úmido.', 'sweet', 'Doce', '/images/demo/campos-pizza/pizza-doce.png', 'demo_estimated', 8)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.flavor_prices (tenant_id, flavor_id, size_id, price_cents)
SELECT
  '00000000-0000-4000-b000-000000000001',
  f.id,
  s.id,
  s.starting_price_cents + CASE WHEN f.category_label = 'Especial' THEN 400 WHEN f.category_label = 'Doce' THEN 300 ELSE 0 END
FROM public.pizza_flavors f
JOIN public.pizza_sizes s ON s.tenant_id = f.tenant_id
WHERE f.tenant_id = '00000000-0000-4000-b000-000000000001'
ON CONFLICT (flavor_id, size_id) DO NOTHING;

INSERT INTO public.crusts (tenant_id, name, price_cents, price_source, sort_order) VALUES
  ('00000000-0000-4000-b000-000000000001', 'Borda tradicional (sem recheio)', 0, 'demo_estimated', 1),
  ('00000000-0000-4000-b000-000000000001', 'Borda recheada de Catupiry', 1200, 'demo_estimated', 2),
  ('00000000-0000-4000-b000-000000000001', 'Borda recheada de Cheddar', 1200, 'demo_estimated', 3),
  ('00000000-0000-4000-b000-000000000001', 'Borda recheada de Chocolate', 1400, 'demo_estimated', 4)
ON CONFLICT DO NOTHING;

INSERT INTO public.extras (tenant_id, name, price_cents, price_source, sort_order) VALUES
  ('00000000-0000-4000-b000-000000000001', 'Bacon crocante', 800, 'demo_estimated', 1),
  ('00000000-0000-4000-b000-000000000001', 'Catupiry extra', 900, 'demo_estimated', 2),
  ('00000000-0000-4000-b000-000000000001', 'Cebola roxa', 400, 'demo_estimated', 3),
  ('00000000-0000-4000-b000-000000000001', 'Azeitonas pretas', 500, 'demo_estimated', 4)
ON CONFLICT DO NOTHING;

INSERT INTO public.products (id, tenant_id, category_id, slug, kind, name, description, starting_price_cents, price_source, image_url, size_id, flavor_id, badge, sort_order) VALUES
  ('40000000-0000-4000-b000-000000000001', '00000000-0000-4000-b000-000000000001', '10000000-0000-4000-b000-000000000001', 'combo-super-brotinho', 'combo', 'Combo Super Gigante + Brotinho Doce', '1 Pizza Super Gigante (45 cm, 16 fatias) + 1 Pizza Brotinho Doce (20 cm, 2 fatias).', 10800, 'demo_estimated', '/images/demo/campos-pizza/combo-super.png', NULL, NULL, 'Combo Demo', 1),
  ('40000000-0000-4000-b000-000000000002', '00000000-0000-4000-b000-000000000001', '10000000-0000-4000-b000-000000000001', 'combo-media-refri', 'combo', 'Combo Média + Refrigerante 2L', '1 Pizza Média (30 cm, 6 fatias) sabor tradicional + 1 Refrigerante 2L.', 7600, 'demo_estimated', '/images/demo/campos-pizza/hero-pizza.png', NULL, NULL, NULL, 2),
  ('40000000-0000-4000-b000-000000000003', '00000000-0000-4000-b000-000000000001', '10000000-0000-4000-b000-000000000002', 'size-brotinho', 'pizza_size', 'Pizza Brotinho (20 cm)', '2 fatias • 1 sabor • Ideal para 1 pessoa.', 4200, 'demo_estimated', '/images/demo/campos-pizza/pizza-salgada.png', '20000000-0000-4000-b000-000000000001', NULL, NULL, 1),
  ('40000000-0000-4000-b000-000000000004', '00000000-0000-4000-b000-000000000001', '10000000-0000-4000-b000-000000000002', 'size-broto', 'pizza_size', 'Pizza Broto (25 cm)', '4 fatias • Até 2 sabores.', 5200, 'demo_estimated', '/images/demo/campos-pizza/pizza-salgada.png', '20000000-0000-4000-b000-000000000002', NULL, NULL, 2),
  ('40000000-0000-4000-b000-000000000005', '00000000-0000-4000-b000-000000000001', '10000000-0000-4000-b000-000000000002', 'size-media', 'pizza_size', 'Pizza Média (30 cm)', '6 fatias • Até 2 sabores.', 6400, 'demo_estimated', '/images/demo/campos-pizza/hero-pizza.png', '20000000-0000-4000-b000-000000000003', NULL, NULL, 3),
  ('40000000-0000-4000-b000-000000000006', '00000000-0000-4000-b000-000000000001', '10000000-0000-4000-b000-000000000002', 'size-grande', 'pizza_size', 'Pizza Grande (35 cm)', '9 fatias • Até 3 sabores.', 7800, 'demo_estimated', '/images/demo/campos-pizza/pizza-especial.png', '20000000-0000-4000-b000-000000000004', NULL, NULL, 4),
  ('40000000-0000-4000-b000-000000000007', '00000000-0000-4000-b000-000000000001', '10000000-0000-4000-b000-000000000002', 'size-gigante', 'pizza_size', 'Pizza Gigante (40 cm)', '12 fatias • Até 4 sabores.', 9200, 'demo_estimated', '/images/demo/campos-pizza/hero-pizza.png', '20000000-0000-4000-b000-000000000005', NULL, NULL, 5),
  ('40000000-0000-4000-b000-000000000008', '00000000-0000-4000-b000-000000000001', '10000000-0000-4000-b000-000000000002', 'size-super-gigante', 'pizza_size', 'Pizza Super Gigante (45 cm)', '16 fatias • Até 4 sabores.', 10600, 'demo_estimated', '/images/demo/campos-pizza/combo-super.png', '20000000-0000-4000-b000-000000000006', NULL, NULL, 6),
  ('40000000-0000-4000-b000-000000000009', '00000000-0000-4000-b000-000000000001', '10000000-0000-4000-b000-000000000003', 'flav-calabresa', 'pizza_flavor', 'Calabresa', 'Molho de tomate artesanal, mussarela, calabresa fatiada, cebola roxa e orégano.', 4200, 'demo_estimated', '/images/demo/campos-pizza/pizza-salgada.png', NULL, '30000000-0000-4000-b000-000000000001', NULL, 1),
  ('40000000-0000-4000-b000-000000000010', '00000000-0000-4000-b000-000000000001', '10000000-0000-4000-b000-000000000003', 'flav-mussarela', 'pizza_flavor', 'Mussarela', 'Molho de tomate italiano, dupla camada de mussarela e orégano fresco.', 4200, 'demo_estimated', '/images/demo/campos-pizza/pizza-salgada.png', NULL, '30000000-0000-4000-b000-000000000002', NULL, 2),
  ('40000000-0000-4000-b000-000000000011', '00000000-0000-4000-b000-000000000001', '10000000-0000-4000-b000-000000000003', 'flav-portuguesa', 'pizza_flavor', 'Portuguesa', 'Mussarela, presunto, ovos cozidos, cebola, azeitonas pretas e orégano.', 4400, 'demo_estimated', '/images/demo/campos-pizza/pizza-salgada.png', NULL, '30000000-0000-4000-b000-000000000003', NULL, 3),
  ('40000000-0000-4000-b000-000000000012', '00000000-0000-4000-b000-000000000001', '10000000-0000-4000-b000-000000000003', 'flav-frango-catupiry', 'pizza_flavor', 'Frango com Catupiry', 'Peito de frango desfiado temperado, mussarela e requeijão cremoso.', 4400, 'demo_estimated', '/images/demo/campos-pizza/pizza-salgada.png', NULL, '30000000-0000-4000-b000-000000000004', NULL, 4),
  ('40000000-0000-4000-b000-000000000013', '00000000-0000-4000-b000-000000000001', '10000000-0000-4000-b000-000000000004', 'flav-quatro-queijos', 'pizza_flavor', 'Quatro Queijos', 'Mussarela, provolone, parmesão maturado e gorgonzola.', 4600, 'demo_estimated', '/images/demo/campos-pizza/pizza-especial.png', NULL, '30000000-0000-4000-b000-000000000005', NULL, 1),
  ('40000000-0000-4000-b000-000000000014', '00000000-0000-4000-b000-000000000001', '10000000-0000-4000-b000-000000000004', 'flav-pepperoni', 'pizza_flavor', 'Pepperoni Artesanal', 'Molho de tomate, mussarela derretida, pepperoni fatiado e manjericão.', 4600, 'demo_estimated', '/images/demo/campos-pizza/hero-pizza.png', NULL, '30000000-0000-4000-b000-000000000006', NULL, 2),
  ('40000000-0000-4000-b000-000000000015', '00000000-0000-4000-b000-000000000001', '10000000-0000-4000-b000-000000000005', 'flav-chocolate-morango', 'pizza_flavor', 'Chocolate com Morango', 'Ganache de chocolate meio amargo com morangos frescos fatiados.', 4500, 'demo_estimated', '/images/demo/campos-pizza/pizza-doce.png', NULL, '30000000-0000-4000-b000-000000000007', NULL, 1),
  ('40000000-0000-4000-b000-000000000016', '00000000-0000-4000-b000-000000000001', '10000000-0000-4000-b000-000000000005', 'flav-prestigio', 'pizza_flavor', 'Prestígio', 'Chocolate ao leite cremoso finalizado com coco ralado úmido.', 4500, 'demo_estimated', '/images/demo/campos-pizza/pizza-doce.png', NULL, '30000000-0000-4000-b000-000000000008', NULL, 2),
  ('40000000-0000-4000-b000-000000000017', '00000000-0000-4000-b000-000000000001', '10000000-0000-4000-b000-000000000006', 'beb-coca-2l', 'standard', 'Refrigerante Cola 2L', 'Garrafa 2 litros bem gelada.', 1400, 'demo_estimated', '/images/demo/campos-pizza/bebidas.png', NULL, NULL, NULL, 1),
  ('40000000-0000-4000-b000-000000000018', '00000000-0000-4000-b000-000000000001', '10000000-0000-4000-b000-000000000006', 'beb-guarana-2l', 'standard', 'Guaraná 2L', 'Garrafa 2 litros bem gelada.', 1200, 'demo_estimated', '/images/demo/campos-pizza/bebidas.png', NULL, NULL, NULL, 2),
  ('40000000-0000-4000-b000-000000000019', '00000000-0000-4000-b000-000000000001', '10000000-0000-4000-b000-000000000006', 'beb-agua-gas', 'standard', 'Água Mineral com Gás 500ml', 'Garrafa 500ml gelada.', 500, 'demo_estimated', '/images/demo/campos-pizza/bebidas.png', NULL, NULL, NULL, 3)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.promotions (id, tenant_id, title, subtitle, badge, starting_price_cents, price_source, image_url, cta_label, action_type, target_product_id, sort_order) VALUES
  ('50000000-0000-4000-b000-000000000001', '00000000-0000-4000-b000-000000000001', 'Combo Super Gigante + Brotinho Doce', 'Pizza Super Gigante (45 cm, 16 fatias) + Brotinho Doce (20 cm, 2 fatias). Valores fictícios de demonstração.', 'Destaque Demo', 10800, 'demo_estimated', '/images/demo/campos-pizza/combo-super.png', 'Adicionar combo', 'add_combo', '40000000-0000-4000-b000-000000000001', 1),
  ('50000000-0000-4000-b000-000000000002', '00000000-0000-4000-b000-000000000001', 'Monte sua Pizza Artesanal', 'Escolha entre 6 tamanhos (20 cm a 45 cm) e combine até 4 sabores salgados ou doces.', 'Personalizável', 4200, 'demo_estimated', '/images/demo/campos-pizza/hero-pizza.png', 'Montar pizza', 'open_customizer', NULL, 2)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.coupons (tenant_id, code, discount_type, discount_value, min_order_cents, is_active)
VALUES ('00000000-0000-4000-b000-000000000001', 'DEMO10', 'percent', 10, 5000, true)
ON CONFLICT (tenant_id, code) DO NOTHING;

INSERT INTO public.delivery_zones (tenant_id, neighborhood, fee_cents, estimated_min, estimated_max, price_source) VALUES
  ('00000000-0000-4000-b000-000000000001', 'Centro', 600, 30, 40, 'demo_estimated'),
  ('00000000-0000-4000-b000-000000000001', 'Jardim Modelo', 800, 35, 50, 'demo_estimated'),
  ('00000000-0000-4000-b000-000000000001', 'Vila Nova', 900, 40, 55, 'demo_estimated'),
  ('00000000-0000-4000-b000-000000000001', 'Parque das Flores', 1000, 40, 55, 'demo_estimated'),
  ('00000000-0000-4000-b000-000000000001', 'Bela Vista', 1000, 45, 60, 'demo_estimated'),
  ('00000000-0000-4000-b000-000000000001', 'Distrito Norte', 1200, 45, 65, 'demo_estimated')
ON CONFLICT (tenant_id, neighborhood) DO NOTHING;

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
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.products (id, tenant_id, category_id, slug, kind, name, description, starting_price_cents, price_source, image_url, sort_order) VALUES
  ('40000000-0000-4000-b000-000000000101', '00000000-0000-4000-b000-000000000002', '10000000-0000-4000-b000-000000000101', 'margherita-demo', 'standard', 'Margherita (Demo)', 'Produto demonstrativo exclusivo do segundo estabelecimento.', 5800, 'demo_estimated', '/images/demo/campos-pizza/pizza-especial.png', 1)
ON CONFLICT (id) DO NOTHING;
