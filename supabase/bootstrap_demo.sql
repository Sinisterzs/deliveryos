-- DeliveryOS — Bootstrap Demonstrativo (pré-requisito da migration 0007 em banco limpo)
-- Insere exclusivamente o tenant fictício Forno Sul (forno-sul-demo) com o UUID esperado
-- pela migration 202611250007_seed_forno_sul_catalog.sql.
-- Idempotente, sem dados da Campos Pizza e com accepting_orders = false.

INSERT INTO public.tenants (
  id,
  slug,
  name,
  short_monogram,
  theme_config,
  address_street,
  address_number,
  address_neighborhood,
  address_city,
  address_state,
  address_full,
  contact_phone,
  hours_display,
  pizza_pricing_rule,
  is_manually_open,
  accepting_orders,
  estimated_delivery_min,
  estimated_delivery_max,
  is_active
) VALUES (
  '00000000-0000-4000-a000-000000000002',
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
  '19h00 às 23h30',
  'average_flavor',
  true,
  false,
  35,
  50,
  true
) ON CONFLICT (id) DO NOTHING;
