-- DeliveryOS — Fase 6 (Parte 2): SuperAdmin, Planos, Financeiro, Modelos de Cardápio, Auditoria Imutável e MFA

-- ============================================================
-- 1. EXTENSÕES ADITIVAS EM TENANTS
-- ============================================================
ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS business_type text NOT NULL DEFAULT 'pizzaria',
  ADD COLUMN IF NOT EXISTS contact_email text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS is_demo boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS archived_at timestamptz,
  ADD COLUMN IF NOT EXISTS suspension_reason text;

UPDATE public.tenants
SET is_demo = true
WHERE slug IN ('campos-pizza', 'forno-sul-demo');

-- ============================================================
-- 2. TABELA DE PLANOS COMERCIAIS (PLANS)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  monthly_price_cents integer NOT NULL CHECK (monthly_price_cents >= 0),
  setup_fee_cents integer NOT NULL DEFAULT 0 CHECK (setup_fee_cents >= 0),
  features jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_plans_updated_at ON public.plans;
CREATE TRIGGER trg_plans_updated_at
  BEFORE UPDATE ON public.plans
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plans FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS plans_superadmin_all ON public.plans;
CREATE POLICY plans_superadmin_all ON public.plans
  FOR ALL USING (public.is_superadmin())
  WITH CHECK (public.is_superadmin());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.plans TO authenticated;
GRANT ALL ON public.plans TO service_role;

INSERT INTO public.plans (slug, name, description, monthly_price_cents, setup_fee_cents, features, is_active, sort_order)
VALUES (
  'profissional',
  'Profissional',
  'Plano completo para restaurantes e pizzarias operarem delivery próprio sem comissões por pedido.',
  19700,
  49700,
  '["Cardápio digital completo", "Personalização de pizzas multi-sabor", "Painel administrativo em tempo real", "Gestão de entregas e cupons", "Relatórios operacionais"]'::jsonb,
  true,
  1
)
ON CONFLICT (slug) DO NOTHING;

-- ============================================================
-- 3. EXTENSÕES ADITIVAS EM SUBSCRIPTIONS
-- ============================================================
ALTER TABLE public.subscriptions
  ADD COLUMN IF NOT EXISTS plan_id uuid REFERENCES public.plans(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS setup_fee_cents integer NOT NULL DEFAULT 0 CHECK (setup_fee_cents >= 0),
  ADD COLUMN IF NOT EXISTS discount_cents integer NOT NULL DEFAULT 0 CHECK (discount_cents >= 0),
  ADD COLUMN IF NOT EXISTS trial_ends_at timestamptz,
  ADD COLUMN IF NOT EXISTS cancelled_at timestamptz,
  ADD COLUMN IF NOT EXISTS suspended_at timestamptz;

-- ============================================================
-- 4. TABELA DE PAGAMENTOS / MENSALIDADES (SUBSCRIPTION_PAYMENTS)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.subscription_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id uuid NOT NULL REFERENCES public.subscriptions(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  payment_kind text NOT NULL DEFAULT 'monthly' CHECK (payment_kind IN ('monthly', 'setup_fee', 'adjustment')),
  amount_cents integer NOT NULL CHECK (amount_cents >= 0),
  discount_cents integer NOT NULL DEFAULT 0 CHECK (discount_cents >= 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'overdue', 'cancelled')),
  due_date date NOT NULL,
  paid_at timestamptz,
  payment_method text,
  reference_month text,
  notes text,
  recorded_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_payment_paid_requires_timestamp CHECK (status <> 'paid' OR paid_at IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_subscription_payments_tenant_due
  ON public.subscription_payments(tenant_id, due_date DESC);
CREATE INDEX IF NOT EXISTS idx_subscription_payments_status_due
  ON public.subscription_payments(status, due_date);

DROP TRIGGER IF EXISTS trg_subscription_payments_updated_at ON public.subscription_payments;
CREATE TRIGGER trg_subscription_payments_updated_at
  BEFORE UPDATE ON public.subscription_payments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.subscription_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_payments FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS subscription_payments_superadmin_all ON public.subscription_payments;
CREATE POLICY subscription_payments_superadmin_all ON public.subscription_payments
  FOR ALL USING (public.is_superadmin())
  WITH CHECK (public.is_superadmin());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.subscription_payments TO authenticated;
GRANT ALL ON public.subscription_payments TO service_role;

-- ============================================================
-- 5. TABELA DE EVENTOS FINANCEIROS (BILLING_EVENTS — APPEND-ONLY)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.billing_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid REFERENCES public.tenants(id) ON DELETE SET NULL,
  subscription_id uuid REFERENCES public.subscriptions(id) ON DELETE SET NULL,
  event_type text NOT NULL,
  amount_cents integer NOT NULL DEFAULT 0,
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_billing_events_tenant_created
  ON public.billing_events(tenant_id, created_at DESC);

ALTER TABLE public.billing_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.billing_events FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS billing_events_superadmin_select ON public.billing_events;
CREATE POLICY billing_events_superadmin_select ON public.billing_events
  FOR SELECT USING (public.is_superadmin());

DROP POLICY IF EXISTS billing_events_superadmin_insert ON public.billing_events;
CREATE POLICY billing_events_superadmin_insert ON public.billing_events
  FOR INSERT WITH CHECK (public.is_superadmin());

GRANT SELECT, INSERT ON public.billing_events TO authenticated;
GRANT ALL ON public.billing_events TO service_role;

-- ============================================================
-- 6. IMUTABILIDADE DE AUDIT_LOGS E BILLING_EVENTS
-- ============================================================
CREATE OR REPLACE FUNCTION public.prevent_immutable_log_mutation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF COALESCE(current_setting('request.jwt.claim.role', true), '') <> 'service_role' THEN
    RAISE EXCEPTION 'IMMUTABLE_AUDIT_LOG';
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON public.audit_logs;
CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_immutable_log_mutation();

DROP TRIGGER IF EXISTS trg_billing_events_immutable ON public.billing_events;
CREATE TRIGGER trg_billing_events_immutable
  BEFORE UPDATE OR DELETE ON public.billing_events
  FOR EACH ROW EXECUTE FUNCTION public.prevent_immutable_log_mutation();

-- ============================================================
-- 7. TABELA DE MODELOS REUTILIZÁVEIS DE CARDÁPIO (MENU_TEMPLATES)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.menu_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  name text NOT NULL,
  business_type text NOT NULL,
  description text NOT NULL DEFAULT '',
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_menu_templates_updated_at ON public.menu_templates;
CREATE TRIGGER trg_menu_templates_updated_at
  BEFORE UPDATE ON public.menu_templates
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.menu_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_templates FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS menu_templates_superadmin_all ON public.menu_templates;
CREATE POLICY menu_templates_superadmin_all ON public.menu_templates
  FOR ALL USING (public.is_superadmin())
  WITH CHECK (public.is_superadmin());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.menu_templates TO authenticated;
GRANT ALL ON public.menu_templates TO service_role;

INSERT INTO public.menu_templates (slug, name, business_type, description, payload, is_active)
VALUES
  (
    'vazio',
    'Cardápio Vazio',
    'outro',
    'Inicia o estabelecimento sem categorias ou produtos cadastrados.',
    '{"categories": [], "pizza_sizes": [], "pizza_flavors": [], "crusts": [], "extras": [], "products": []}'::jsonb,
    true
  ),
  (
    'pizzaria',
    'Modelo de Pizzaria',
    'pizzaria',
    'Estrutura demonstrativa com tamanhos, sabores salgados e doces, bordas, adicionais e bebidas.',
    '{
      "categories": [
        {"slug": "pizzas-tradicionais", "name": "Pizzas Tradicionais", "description": "Massa artesanal assada no forno", "sort_order": 1},
        {"slug": "pizzas-doces", "name": "Pizzas Doces", "description": "Sobremesas em fatias", "sort_order": 2},
        {"slug": "bebidas", "name": "Bebidas", "description": "Refrigerantes e águas", "sort_order": 3}
      ],
      "pizza_sizes": [
        {"slug": "broto", "name": "Broto", "diameter_cm": 25, "slices": 4, "max_flavors": 2, "starting_price_cents": 3900, "sort_order": 1},
        {"slug": "media", "name": "Média", "diameter_cm": 30, "slices": 6, "max_flavors": 2, "starting_price_cents": 5200, "sort_order": 2},
        {"slug": "grande", "name": "Grande", "diameter_cm": 35, "slices": 8, "max_flavors": 3, "starting_price_cents": 6400, "sort_order": 3}
      ],
      "pizza_flavors": [
        {"slug": "margherita", "name": "Margherita", "description": "Molho de tomate, mussarela e manjericão fresco", "flavor_type": "savory", "category_label": "Tradicional", "sort_order": 1, "prices": {"broto": 3900, "media": 5200, "grande": 6400}},
        {"slug": "calabresa", "name": "Calabresa", "description": "Mussarela, calabresa fatiada e cebola roxa", "flavor_type": "savory", "category_label": "Tradicional", "sort_order": 2, "prices": {"broto": 4100, "media": 5400, "grande": 6600}},
        {"slug": "chocolate-morango", "name": "Chocolate com Morango", "description": "Creme de chocolate ao leite e morangos frescos", "flavor_type": "sweet", "category_label": "Doce", "sort_order": 3, "prices": {"broto": 4200, "media": 5600, "grande": 6800}}
      ],
      "crusts": [
        {"name": "Borda Tradicional", "price_cents": 0, "sort_order": 1},
        {"name": "Borda de Catupiry", "price_cents": 1000, "sort_order": 2}
      ],
      "extras": [
        {"name": "Bacon Extra", "price_cents": 800, "sort_order": 1},
        {"name": "Mussarela Extra", "price_cents": 900, "sort_order": 2}
      ],
      "products": [
        {"category_slug": "pizzas-tradicionais", "slug": "pizza-grande-personalizada", "kind": "pizza_size", "size_slug": "grande", "name": "Pizza Grande (8 fatias)", "description": "Monte até 3 sabores", "starting_price_cents": 6400, "sort_order": 1},
        {"category_slug": "bebidas", "slug": "refrigerante-lata-350ml", "kind": "standard", "name": "Refrigerante Lata 350ml", "description": "Gelado", "starting_price_cents": 700, "sort_order": 1}
      ]
    }'::jsonb,
    true
  ),
  (
    'hamburgueria',
    'Modelo de Hamburgueria',
    'hamburgueria',
    'Estrutura demonstrativa com hambúrgueres artesanais, acompanhamentos e bebidas.',
    '{
      "categories": [
        {"slug": "burgers", "name": "Hambúrgueres", "description": "Blend bovino artesanal na brasa", "sort_order": 1},
        {"slug": "acompanhamentos", "name": "Acompanhamentos", "description": "Porções crocantes", "sort_order": 2},
        {"slug": "bebidas", "name": "Bebidas", "description": "Refrigerantes e sucos", "sort_order": 3}
      ],
      "pizza_sizes": [],
      "pizza_flavors": [],
      "crusts": [],
      "extras": [],
      "products": [
        {"category_slug": "burgers", "slug": "classic-burger", "kind": "standard", "name": "Classic Burger", "description": "Pão brioche, blend 160g, queijo prato e maionese da casa", "starting_price_cents": 3200, "sort_order": 1},
        {"category_slug": "acompanhamentos", "slug": "batata-frita-media", "kind": "standard", "name": "Batata Frita Média", "description": "Crocante com sal e páprica", "starting_price_cents": 1800, "sort_order": 1},
        {"category_slug": "bebidas", "slug": "refrigerante-lata", "kind": "standard", "name": "Refrigerante Lata 350ml", "description": "Gelado", "starting_price_cents": 700, "sort_order": 1}
      ]
    }'::jsonb,
    true
  ),
  (
    'restaurante',
    'Modelo Genérico de Restaurante',
    'restaurante',
    'Estrutura demonstrativa com pratos principais, porções, bebidas e sobremesas.',
    '{
      "categories": [
        {"slug": "pratos-principais", "name": "Pratos Principais", "description": "Refeições completas", "sort_order": 1},
        {"slug": "bebidas", "name": "Bebidas", "description": "Bebidas geladas", "sort_order": 2},
        {"slug": "sobremesas", "name": "Sobremesas", "description": "Doces da casa", "sort_order": 3}
      ],
      "pizza_sizes": [],
      "pizza_flavors": [],
      "crusts": [],
      "extras": [],
      "products": [
        {"category_slug": "pratos-principais", "slug": "prato-executivo-grelhado", "kind": "standard", "name": "Prato Executivo Grelhado", "description": "Arroz, feijão, salada e filé grelhado", "starting_price_cents": 3600, "sort_order": 1},
        {"category_slug": "bebidas", "slug": "suco-natural-300ml", "kind": "standard", "name": "Suco Natural 300ml", "description": "Fruta fresca", "starting_price_cents": 1000, "sort_order": 1},
        {"category_slug": "sobremesas", "slug": "pudim-da-casa", "kind": "standard", "name": "Pudim da Casa", "description": "Fatia individual", "starting_price_cents": 1400, "sort_order": 1}
      ]
    }'::jsonb,
    true
  )
ON CONFLICT (slug) DO NOTHING;

-- ============================================================
-- 8. TABELA DE CONFIGURAÇÕES DA PLATAFORMA (PLATFORM_SETTINGS)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.platform_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_platform_settings_updated_at ON public.platform_settings;
CREATE TRIGGER trg_platform_settings_updated_at
  BEFORE UPDATE ON public.platform_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_settings FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS platform_settings_superadmin_all ON public.platform_settings;
CREATE POLICY platform_settings_superadmin_all ON public.platform_settings
  FOR ALL USING (public.is_superadmin())
  WITH CHECK (public.is_superadmin());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.platform_settings TO authenticated;
GRANT ALL ON public.platform_settings TO service_role;

INSERT INTO public.platform_settings (key, value)
VALUES
  ('mfa_policy', '{"require_aal2_for_privileged_ops": true}'::jsonb),
  ('onboarding_defaults', '{"default_trial_days": 14, "default_accepting_orders": false}'::jsonb),
  ('platform_identity', '{"name": "DeliveryOS", "support_email": "suporte@deliveryos.local"}'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- ============================================================
-- 9. FUNÇÃO AUXILIAR DE AUTORIZAÇÃO PRIVILEGIADA + MFA (AAL2)
-- ============================================================
CREATE OR REPLACE FUNCTION public.assert_superadmin_privileged(p_require_mfa boolean DEFAULT true)
RETURNS void
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_mfa_required boolean := true;
  v_aal text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_superadmin() THEN
    RAISE EXCEPTION 'SUPERADMIN_REQUIRED';
  END IF;

  IF p_require_mfa THEN
    SELECT COALESCE((value ->> 'require_aal2_for_privileged_ops')::boolean, true)
    INTO v_mfa_required
    FROM public.platform_settings
    WHERE key = 'mfa_policy';

    IF COALESCE(v_mfa_required, true) THEN
      v_aal := COALESCE(auth.jwt() ->> 'aal', 'aal1');
      IF v_aal <> 'aal2' THEN
        RAISE EXCEPTION 'MFA_AAL2_REQUIRED';
      END IF;
    END IF;
  END IF;
END;
$$;

-- ============================================================
-- 10. RPC: ONBOARDING ATÔMICO DE ESTABELECIMENTO
-- ============================================================
CREATE OR REPLACE FUNCTION public.superadmin_onboard_tenant(p_payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name text := trim(COALESCE(p_payload ->> 'name', ''));
  v_slug text := lower(trim(COALESCE(p_payload ->> 'slug', '')));
  v_business_type text := COALESCE(NULLIF(trim(p_payload ->> 'business_type'), ''), 'pizzaria');
  v_is_demo boolean := COALESCE((p_payload ->> 'is_demo')::boolean, false);
  v_monogram text := upper(left(regexp_replace(v_name, '[^A-Za-z0-9]', '', 'g'), 2));
  v_tenant_id uuid;
  v_plan_id uuid := NULLIF(p_payload ->> 'plan_id', '')::uuid;
  v_plan public.plans%ROWTYPE;
  v_monthly_cents integer := COALESCE((p_payload ->> 'monthly_price_cents')::integer, 0);
  v_setup_cents integer := COALESCE((p_payload ->> 'setup_fee_cents')::integer, 0);
  v_trial_days integer := GREATEST(0, COALESCE((p_payload ->> 'trial_days')::integer, 0));
  v_sub_status public.subscription_status;
  v_period_start timestamptz := COALESCE(NULLIF(p_payload ->> 'period_start', '')::timestamptz, now());
  v_period_end timestamptz := COALESCE(NULLIF(p_payload ->> 'period_end', '')::timestamptz, now() + interval '30 days');
  v_sub_id uuid;

  v_template_slug text := COALESCE(NULLIF(trim(p_payload ->> 'menu_template_slug'), ''), 'vazio');
  v_template_payload jsonb := '{}'::jsonb;
  v_cat jsonb;
  v_size jsonb;
  v_flavor jsonb;
  v_crust jsonb;
  v_extra jsonb;
  v_prod jsonb;
  v_cat_map jsonb := '{}'::jsonb;
  v_size_map jsonb := '{}'::jsonb;
  v_new_cat_id uuid;
  v_new_size_id uuid;
  v_new_flavor_id uuid;
  v_price_entry record;

  v_owner_email text := lower(trim(COALESCE(p_payload ->> 'owner_email', '')));
  v_owner_name text := trim(COALESCE(p_payload ->> 'owner_name', ''));
  v_invite_token text := NULL;

  v_zone jsonb;
  v_hour jsonb;
  v_payment_methods public.payment_method[];
BEGIN
  PERFORM public.assert_superadmin_privileged(true);

  IF length(v_name) < 2 THEN
    RAISE EXCEPTION 'INVALID_TENANT_NAME';
  END IF;

  IF v_slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' THEN
    RAISE EXCEPTION 'INVALID_SLUG_FORMAT';
  END IF;

  IF EXISTS (SELECT 1 FROM public.tenants WHERE slug = v_slug) THEN
    RAISE EXCEPTION 'SLUG_ALREADY_EXISTS';
  END IF;

  IF length(v_monogram) < 2 THEN
    v_monogram := 'DO';
  END IF;

  IF v_plan_id IS NOT NULL THEN
    SELECT * INTO v_plan FROM public.plans WHERE id = v_plan_id;
  END IF;

  SELECT ARRAY(
    SELECT value::public.payment_method
    FROM jsonb_array_elements_text(
      COALESCE(p_payload -> 'accepted_payment_methods', '["pix_on_delivery","card_on_delivery","cash"]'::jsonb)
    )
  ) INTO v_payment_methods;

  -- 1. Criar Tenant (SEMPRE accepting_orders = false)
  INSERT INTO public.tenants (
    slug,
    name,
    short_monogram,
    business_type,
    logo_url,
    banner_url,
    theme_config,
    address_street,
    address_number,
    address_neighborhood,
    address_city,
    address_state,
    address_full,
    contact_phone,
    whatsapp_number,
    contact_email,
    hours_display,
    pickup_enabled,
    accepted_payment_methods,
    is_manually_open,
    accepting_orders,
    is_active,
    is_demo
  ) VALUES (
    v_slug,
    v_name,
    v_monogram,
    v_business_type,
    NULLIF(trim(COALESCE(p_payload ->> 'logo_url', '')), ''),
    NULLIF(trim(COALESCE(p_payload ->> 'banner_url', '')), ''),
    COALESCE(p_payload -> 'theme_config', '{}'::jsonb),
    COALESCE(p_payload ->> 'address_street', ''),
    COALESCE(p_payload ->> 'address_number', ''),
    COALESCE(p_payload ->> 'address_neighborhood', ''),
    COALESCE(p_payload ->> 'address_city', ''),
    COALESCE(p_payload ->> 'address_state', ''),
    COALESCE(p_payload ->> 'address_full', ''),
    COALESCE(p_payload ->> 'contact_phone', ''),
    COALESCE(p_payload ->> 'whatsapp_number', ''),
    COALESCE(p_payload ->> 'contact_email', ''),
    COALESCE(NULLIF(trim(p_payload ->> 'hours_display'), ''), '18h às 23h'),
    COALESCE((p_payload ->> 'pickup_enabled')::boolean, true),
    COALESCE(v_payment_methods, ARRAY['pix_on_delivery', 'card_on_delivery', 'cash']::public.payment_method[]),
    true,
    false,
    true,
    v_is_demo
  )
  RETURNING id INTO v_tenant_id;

  -- 2. Horários de funcionamento padrão (ou enviados)
  IF jsonb_typeof(p_payload -> 'business_hours') = 'array' AND jsonb_array_length(p_payload -> 'business_hours') > 0 THEN
    FOR v_hour IN SELECT * FROM jsonb_array_elements(p_payload -> 'business_hours') LOOP
      INSERT INTO public.business_hours (tenant_id, day_of_week, opens_at, closes_at, is_closed)
      VALUES (
        v_tenant_id,
        (v_hour ->> 'day_of_week')::integer,
        COALESCE(v_hour ->> 'opens_at', '18:00'),
        COALESCE(v_hour ->> 'closes_at', '23:00'),
        COALESCE((v_hour ->> 'is_closed')::boolean, false)
      );
    END LOOP;
  ELSE
    INSERT INTO public.business_hours (tenant_id, day_of_week, opens_at, closes_at, is_closed)
    SELECT v_tenant_id, d, '18:00', '23:00', false
    FROM generate_series(0, 6) AS d;
  END IF;

  -- 3. Taxas de entrega
  IF jsonb_typeof(p_payload -> 'delivery_zones') = 'array' THEN
    FOR v_zone IN SELECT * FROM jsonb_array_elements(p_payload -> 'delivery_zones') LOOP
      INSERT INTO public.delivery_zones (
        tenant_id, neighborhood, fee_cents, min_order_cents, estimated_min, estimated_max, price_source, is_active
      ) VALUES (
        v_tenant_id,
        trim(v_zone ->> 'neighborhood'),
        GREATEST(0, COALESCE((v_zone ->> 'fee_cents')::integer, 0)),
        GREATEST(0, COALESCE((v_zone ->> 'min_order_cents')::integer, 0)),
        GREATEST(5, COALESCE((v_zone ->> 'estimated_min')::integer, 35)),
        GREATEST(10, COALESCE((v_zone ->> 'estimated_max')::integer, 50)),
        'demo_estimated',
        true
      );
    END LOOP;
  END IF;

  -- 4. Assinatura
  v_sub_status := CASE WHEN v_trial_days > 0 THEN 'trial'::public.subscription_status ELSE 'active'::public.subscription_status END;

  INSERT INTO public.subscriptions (
    tenant_id,
    plan_id,
    plan_name,
    status,
    monthly_price_cents,
    setup_fee_cents,
    current_period_start,
    current_period_end,
    trial_ends_at,
    notes
  ) VALUES (
    v_tenant_id,
    v_plan_id,
    COALESCE(v_plan.name, NULLIF(trim(COALESCE(p_payload ->> 'plan_name', '')), ''), 'Profissional'),
    v_sub_status,
    GREATEST(0, v_monthly_cents),
    GREATEST(0, v_setup_cents),
    v_period_start,
    v_period_end,
    CASE WHEN v_trial_days > 0 THEN now() + (v_trial_days || ' days')::interval ELSE NULL END,
    NULLIF(trim(COALESCE(p_payload ->> 'subscription_notes', '')), '')
  )
  RETURNING id INTO v_sub_id;

  IF v_setup_cents > 0 THEN
    INSERT INTO public.subscription_payments (
      subscription_id, tenant_id, payment_kind, amount_cents, status, due_date, notes, recorded_by
    ) VALUES (
      v_sub_id, v_tenant_id, 'setup_fee', v_setup_cents, 'pending', current_date, 'Taxa de implantação inicial', auth.uid()
    );
  END IF;

  -- 5. Clonar modelo de cardápio (novos UUIDs, zero dados de outros tenants)
  SELECT payload INTO v_template_payload
  FROM public.menu_templates
  WHERE slug = v_template_slug AND is_active = true;

  IF v_template_payload IS NOT NULL THEN
    FOR v_cat IN SELECT * FROM jsonb_array_elements(COALESCE(v_template_payload -> 'categories', '[]'::jsonb)) LOOP
      INSERT INTO public.categories (tenant_id, slug, name, description, sort_order, is_available)
      VALUES (
        v_tenant_id,
        v_cat ->> 'slug',
        v_cat ->> 'name',
        v_cat ->> 'description',
        COALESCE((v_cat ->> 'sort_order')::integer, 0),
        true
      )
      RETURNING id INTO v_new_cat_id;
      v_cat_map := v_cat_map || jsonb_build_object(v_cat ->> 'slug', v_new_cat_id);
    END LOOP;

    FOR v_size IN SELECT * FROM jsonb_array_elements(COALESCE(v_template_payload -> 'pizza_sizes', '[]'::jsonb)) LOOP
      INSERT INTO public.pizza_sizes (
        tenant_id, slug, name, diameter_cm, slices, max_flavors, starting_price_cents, price_source, sort_order, is_available
      ) VALUES (
        v_tenant_id,
        v_size ->> 'slug',
        v_size ->> 'name',
        COALESCE((v_size ->> 'diameter_cm')::integer, 30),
        COALESCE((v_size ->> 'slices')::integer, 8),
        COALESCE((v_size ->> 'max_flavors')::integer, 2),
        COALESCE((v_size ->> 'starting_price_cents')::integer, 4000),
        'demo_estimated',
        COALESCE((v_size ->> 'sort_order')::integer, 0),
        true
      )
      RETURNING id INTO v_new_size_id;
      v_size_map := v_size_map || jsonb_build_object(v_size ->> 'slug', v_new_size_id);
    END LOOP;

    FOR v_flavor IN SELECT * FROM jsonb_array_elements(COALESCE(v_template_payload -> 'pizza_flavors', '[]'::jsonb)) LOOP
      INSERT INTO public.pizza_flavors (
        tenant_id, slug, name, description, flavor_type, category_label, image_url, price_source, sort_order, is_available
      ) VALUES (
        v_tenant_id,
        v_flavor ->> 'slug',
        v_flavor ->> 'name',
        COALESCE(v_flavor ->> 'description', ''),
        COALESCE((v_flavor ->> 'flavor_type')::public.flavor_type, 'savory'),
        COALESCE(v_flavor ->> 'category_label', 'Tradicional'),
        '',
        'demo_estimated',
        COALESCE((v_flavor ->> 'sort_order')::integer, 0),
        true
      )
      RETURNING id INTO v_new_flavor_id;

      IF jsonb_typeof(v_flavor -> 'prices') = 'object' THEN
        FOR v_price_entry IN SELECT * FROM jsonb_each_text(v_flavor -> 'prices') LOOP
          IF v_size_map ? v_price_entry.key THEN
            INSERT INTO public.flavor_prices (tenant_id, flavor_id, size_id, price_cents, is_available)
            VALUES (
              v_tenant_id,
              v_new_flavor_id,
              (v_size_map ->> v_price_entry.key)::uuid,
              GREATEST(0, v_price_entry.value::integer),
              true
            );
          END IF;
        END LOOP;
      END IF;
    END LOOP;

    FOR v_crust IN SELECT * FROM jsonb_array_elements(COALESCE(v_template_payload -> 'crusts', '[]'::jsonb)) LOOP
      INSERT INTO public.crusts (tenant_id, name, price_cents, price_source, sort_order, is_available)
      VALUES (v_tenant_id, v_crust ->> 'name', COALESCE((v_crust ->> 'price_cents')::integer, 0), 'demo_estimated', COALESCE((v_crust ->> 'sort_order')::integer, 0), true);
    END LOOP;

    FOR v_extra IN SELECT * FROM jsonb_array_elements(COALESCE(v_template_payload -> 'extras', '[]'::jsonb)) LOOP
      INSERT INTO public.extras (tenant_id, name, price_cents, price_source, sort_order, is_available)
      VALUES (v_tenant_id, v_extra ->> 'name', COALESCE((v_extra ->> 'price_cents')::integer, 0), 'demo_estimated', COALESCE((v_extra ->> 'sort_order')::integer, 0), true);
    END LOOP;

    FOR v_prod IN SELECT * FROM jsonb_array_elements(COALESCE(v_template_payload -> 'products', '[]'::jsonb)) LOOP
      IF v_cat_map ? (v_prod ->> 'category_slug') THEN
        INSERT INTO public.products (
          tenant_id, category_id, slug, kind, name, description, starting_price_cents, price_source, image_url, size_id, sort_order, is_available
        ) VALUES (
          v_tenant_id,
          (v_cat_map ->> (v_prod ->> 'category_slug'))::uuid,
          v_prod ->> 'slug',
          COALESCE((v_prod ->> 'kind')::public.product_kind, 'standard'),
          v_prod ->> 'name',
          COALESCE(v_prod ->> 'description', ''),
          COALESCE((v_prod ->> 'starting_price_cents')::integer, 0),
          'demo_estimated',
          '',
          CASE WHEN (v_prod ->> 'size_slug') IS NOT NULL AND v_size_map ? (v_prod ->> 'size_slug')
            THEN (v_size_map ->> (v_prod ->> 'size_slug'))::uuid
            ELSE NULL
          END,
          COALESCE((v_prod ->> 'sort_order')::integer, 0),
          true
        );
      END IF;
    END LOOP;
  END IF;

  -- 6. Convite seguro do proprietário
  IF v_owner_email <> '' THEN
    INSERT INTO public.tenant_invites (tenant_id, email, role, invited_by)
    VALUES (v_tenant_id, v_owner_email, 'owner', auth.uid())
    RETURNING invite_token INTO v_invite_token;
  END IF;

  -- 7. Eventos e Auditoria (sem registrar token secreto do convite)
  INSERT INTO public.billing_events (tenant_id, subscription_id, event_type, amount_cents, actor_id, metadata)
  VALUES (
    v_tenant_id,
    v_sub_id,
    'subscription.created',
    v_monthly_cents,
    auth.uid(),
    jsonb_build_object('plan_id', v_plan_id, 'setup_fee_cents', v_setup_cents, 'trial_days', v_trial_days)
  );

  INSERT INTO public.audit_logs (tenant_id, actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    v_tenant_id,
    auth.uid(),
    'tenant.onboarded',
    'tenant',
    v_tenant_id::text,
    jsonb_build_object(
      'slug', v_slug,
      'name', v_name,
      'template', v_template_slug,
      'owner_email', v_owner_email,
      'owner_name', v_owner_name
    )
  );

  RETURN jsonb_build_object(
    'tenant_id', v_tenant_id,
    'slug', v_slug,
    'subscription_id', v_sub_id,
    'invite_token', v_invite_token
  );
END;
$$;

REVOKE ALL ON FUNCTION public.superadmin_onboard_tenant(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.superadmin_onboard_tenant(jsonb) TO authenticated;

-- ============================================================
-- 11. RPC: SUSPENSÃO, REATIVAÇÃO, ARQUIVAMENTO E CONTROLE DE PEDIDOS
-- ============================================================
CREATE OR REPLACE FUNCTION public.superadmin_set_tenant_status(
  p_tenant_id uuid,
  p_action text,
  p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tenant public.tenants%ROWTYPE;
  v_sub public.subscriptions%ROWTYPE;
  v_clean_reason text := NULLIF(trim(COALESCE(p_reason, '')), '');
BEGIN
  PERFORM public.assert_superadmin_privileged(true);

  SELECT * INTO v_tenant FROM public.tenants WHERE id = p_tenant_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'TENANT_NOT_FOUND';
  END IF;

  SELECT * INTO v_sub FROM public.subscriptions WHERE tenant_id = p_tenant_id FOR UPDATE;

  IF p_action = 'suspend' THEN
    UPDATE public.tenants
    SET accepting_orders = false,
        suspension_reason = COALESCE(v_clean_reason, 'Suspenso pela plataforma')
    WHERE id = p_tenant_id;

    IF FOUND THEN
      UPDATE public.subscriptions
      SET status = 'suspended',
          suspended_at = now()
      WHERE tenant_id = p_tenant_id;
    END IF;

    INSERT INTO public.billing_events (tenant_id, subscription_id, event_type, actor_id, metadata)
    VALUES (p_tenant_id, v_sub.id, 'tenant.suspended', auth.uid(), jsonb_build_object('reason', v_clean_reason));

  ELSIF p_action = 'reactivate' THEN
    UPDATE public.tenants
    SET is_active = true,
        archived_at = NULL,
        suspension_reason = NULL
    WHERE id = p_tenant_id;

    IF v_sub.id IS NOT NULL THEN
      UPDATE public.subscriptions
      SET status = 'active',
          suspended_at = NULL
      WHERE tenant_id = p_tenant_id;
    END IF;

    INSERT INTO public.billing_events (tenant_id, subscription_id, event_type, actor_id, metadata)
    VALUES (p_tenant_id, v_sub.id, 'tenant.reactivated', auth.uid(), jsonb_build_object('reason', v_clean_reason));

  ELSIF p_action = 'archive' THEN
    UPDATE public.tenants
    SET is_active = false,
        accepting_orders = false,
        archived_at = now()
    WHERE id = p_tenant_id;

  ELSIF p_action = 'enable_orders' THEN
    UPDATE public.tenants
    SET accepting_orders = true
    WHERE id = p_tenant_id;

  ELSIF p_action = 'disable_orders' THEN
    UPDATE public.tenants
    SET accepting_orders = false
    WHERE id = p_tenant_id;

  ELSE
    RAISE EXCEPTION 'INVALID_ACTION';
  END IF;

  INSERT INTO public.audit_logs (tenant_id, actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    p_tenant_id,
    auth.uid(),
    'tenant.' || p_action,
    'tenant',
    p_tenant_id::text,
    jsonb_build_object('reason', v_clean_reason)
  );

  RETURN jsonb_build_object('tenant_id', p_tenant_id, 'action', p_action);
END;
$$;

REVOKE ALL ON FUNCTION public.superadmin_set_tenant_status(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.superadmin_set_tenant_status(uuid, text, text) TO authenticated;

-- ============================================================
-- 12. RPC: GERENCIAR ASSINATURA
-- ============================================================
CREATE OR REPLACE FUNCTION public.superadmin_update_subscription(
  p_tenant_id uuid,
  p_payload jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sub public.subscriptions%ROWTYPE;
  v_next_status public.subscription_status;
BEGIN
  PERFORM public.assert_superadmin_privileged(true);

  SELECT * INTO v_sub FROM public.subscriptions WHERE tenant_id = p_tenant_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'SUBSCRIPTION_NOT_FOUND';
  END IF;

  v_next_status := COALESCE(NULLIF(p_payload ->> 'status', '')::public.subscription_status, v_sub.status);

  UPDATE public.subscriptions
  SET
    plan_id = COALESCE(NULLIF(p_payload ->> 'plan_id', '')::uuid, plan_id),
    plan_name = COALESCE(NULLIF(trim(COALESCE(p_payload ->> 'plan_name', '')), ''), plan_name),
    status = v_next_status,
    monthly_price_cents = COALESCE((p_payload ->> 'monthly_price_cents')::integer, monthly_price_cents),
    setup_fee_cents = COALESCE((p_payload ->> 'setup_fee_cents')::integer, setup_fee_cents),
    discount_cents = COALESCE((p_payload ->> 'discount_cents')::integer, discount_cents),
    current_period_start = COALESCE(NULLIF(p_payload ->> 'current_period_start', '')::timestamptz, current_period_start),
    current_period_end = COALESCE(NULLIF(p_payload ->> 'current_period_end', '')::timestamptz, current_period_end),
    trial_ends_at = COALESCE(NULLIF(p_payload ->> 'trial_ends_at', '')::timestamptz, trial_ends_at),
    notes = COALESCE(p_payload ->> 'notes', notes),
    cancelled_at = CASE WHEN v_next_status = 'cancelled' THEN COALESCE(cancelled_at, now()) ELSE NULL END
  WHERE id = v_sub.id;

  IF v_next_status IN ('suspended', 'cancelled') THEN
    UPDATE public.tenants SET accepting_orders = false WHERE id = p_tenant_id;
  END IF;

  INSERT INTO public.billing_events (tenant_id, subscription_id, event_type, amount_cents, actor_id, metadata)
  VALUES (
    p_tenant_id,
    v_sub.id,
    'subscription.updated',
    COALESCE((p_payload ->> 'monthly_price_cents')::integer, v_sub.monthly_price_cents),
    auth.uid(),
    p_payload
  );

  INSERT INTO public.audit_logs (tenant_id, actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    p_tenant_id,
    auth.uid(),
    'subscription.updated',
    'subscription',
    v_sub.id::text,
    jsonb_build_object('status', v_next_status)
  );

  RETURN jsonb_build_object('subscription_id', v_sub.id, 'status', v_next_status);
END;
$$;

REVOKE ALL ON FUNCTION public.superadmin_update_subscription(uuid, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.superadmin_update_subscription(uuid, jsonb) TO authenticated;

-- ============================================================
-- 13. RPCs: REGISTRO E CONFIRMAÇÃO MANUAL DE PAGAMENTOS
-- ============================================================
CREATE OR REPLACE FUNCTION public.superadmin_record_payment(p_payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tenant_id uuid := (p_payload ->> 'tenant_id')::uuid;
  v_sub public.subscriptions%ROWTYPE;
  v_payment_id uuid;
  v_amount integer := GREATEST(0, COALESCE((p_payload ->> 'amount_cents')::integer, 0));
  v_discount integer := GREATEST(0, COALESCE((p_payload ->> 'discount_cents')::integer, 0));
BEGIN
  PERFORM public.assert_superadmin_privileged(true);

  SELECT * INTO v_sub FROM public.subscriptions WHERE tenant_id = v_tenant_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'SUBSCRIPTION_NOT_FOUND';
  END IF;

  INSERT INTO public.subscription_payments (
    subscription_id,
    tenant_id,
    payment_kind,
    amount_cents,
    discount_cents,
    status,
    due_date,
    reference_month,
    notes,
    recorded_by
  ) VALUES (
    v_sub.id,
    v_tenant_id,
    COALESCE(NULLIF(p_payload ->> 'payment_kind', ''), 'monthly'),
    v_amount,
    v_discount,
    'pending',
    COALESCE(NULLIF(p_payload ->> 'due_date', '')::date, current_date),
    NULLIF(trim(COALESCE(p_payload ->> 'reference_month', '')), ''),
    NULLIF(trim(COALESCE(p_payload ->> 'notes', '')), ''),
    auth.uid()
  )
  RETURNING id INTO v_payment_id;

  INSERT INTO public.billing_events (tenant_id, subscription_id, event_type, amount_cents, actor_id, metadata)
  VALUES (v_tenant_id, v_sub.id, 'payment.recorded_pending', v_amount, auth.uid(), jsonb_build_object('payment_id', v_payment_id));

  INSERT INTO public.audit_logs (tenant_id, actor_id, action, entity_type, entity_id, metadata)
  VALUES (v_tenant_id, auth.uid(), 'payment.recorded', 'subscription_payment', v_payment_id::text, jsonb_build_object('amount_cents', v_amount));

  RETURN jsonb_build_object('payment_id', v_payment_id, 'status', 'pending');
END;
$$;

REVOKE ALL ON FUNCTION public.superadmin_record_payment(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.superadmin_record_payment(jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.superadmin_confirm_payment(
  p_payment_id uuid,
  p_payment_method text DEFAULT 'pix',
  p_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_payment public.subscription_payments%ROWTYPE;
BEGIN
  PERFORM public.assert_superadmin_privileged(true);

  SELECT * INTO v_payment FROM public.subscription_payments WHERE id = p_payment_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'PAYMENT_NOT_FOUND';
  END IF;

  IF v_payment.status = 'paid' THEN
    RETURN jsonb_build_object('payment_id', v_payment.id, 'status', 'paid');
  END IF;

  UPDATE public.subscription_payments
  SET
    status = 'paid',
    paid_at = now(),
    payment_method = COALESCE(NULLIF(trim(COALESCE(p_payment_method, '')), ''), 'pix'),
    notes = COALESCE(NULLIF(trim(COALESCE(p_notes, '')), ''), notes),
    recorded_by = auth.uid()
  WHERE id = p_payment_id;

  INSERT INTO public.billing_events (tenant_id, subscription_id, event_type, amount_cents, actor_id, metadata)
  VALUES (v_payment.tenant_id, v_payment.subscription_id, 'payment.confirmed', v_payment.amount_cents, auth.uid(), jsonb_build_object('payment_id', p_payment_id));

  INSERT INTO public.audit_logs (tenant_id, actor_id, action, entity_type, entity_id, metadata)
  VALUES (v_payment.tenant_id, auth.uid(), 'payment.confirmed', 'subscription_payment', p_payment_id::text, jsonb_build_object('amount_cents', v_payment.amount_cents));

  RETURN jsonb_build_object('payment_id', p_payment_id, 'status', 'paid');
END;
$$;

REVOKE ALL ON FUNCTION public.superadmin_confirm_payment(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.superadmin_confirm_payment(uuid, text, text) TO authenticated;

-- ============================================================
-- 14. RPC: MÉTRICAS REAIS DA PLATAFORMA + USUÁRIOS ADMIN
-- ============================================================
CREATE OR REPLACE FUNCTION public.superadmin_platform_metrics()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_superadmin() THEN
    RAISE EXCEPTION 'SUPERADMIN_REQUIRED';
  END IF;

  SELECT jsonb_build_object(
    'total_tenants', (SELECT count(*) FROM public.tenants WHERE archived_at IS NULL),
    'active_tenants', (SELECT count(*) FROM public.tenants t JOIN public.subscriptions s ON s.tenant_id = t.id WHERE t.archived_at IS NULL AND t.is_active = true AND s.status = 'active'),
    'demo_tenants', (SELECT count(*) FROM public.tenants WHERE archived_at IS NULL AND is_demo = true),
    'suspended_tenants', (SELECT count(*) FROM public.tenants t JOIN public.subscriptions s ON s.tenant_id = t.id WHERE t.archived_at IS NULL AND s.status = 'suspended'),
    'archived_tenants', (SELECT count(*) FROM public.tenants WHERE archived_at IS NOT NULL),
    'overdue_subscriptions', (SELECT count(*) FROM public.subscriptions WHERE status = 'past_due' OR (status IN ('active', 'trial', 'pending') AND current_period_end < now())),
    'expiring_soon_subscriptions', (SELECT count(*) FROM public.subscriptions WHERE status IN ('active', 'trial') AND current_period_end >= now() AND current_period_end <= now() + interval '7 days'),
    'contracted_mrr_cents', COALESCE((SELECT sum(GREATEST(0, s.monthly_price_cents - s.discount_cents)) FROM public.subscriptions s JOIN public.tenants t ON t.id = s.tenant_id WHERE t.archived_at IS NULL AND s.status IN ('active', 'past_due')), 0),
    'projected_arr_cents', COALESCE((SELECT sum(GREATEST(0, s.monthly_price_cents - s.discount_cents)) * 12 FROM public.subscriptions s JOIN public.tenants t ON t.id = s.tenant_id WHERE t.archived_at IS NULL AND s.status IN ('active', 'past_due')), 0),
    'received_total_cents', COALESCE((SELECT sum(amount_cents) FROM public.subscription_payments WHERE status = 'paid'), 0),
    'received_this_month_cents', COALESCE((SELECT sum(amount_cents) FROM public.subscription_payments WHERE status = 'paid' AND date_trunc('month', paid_at) = date_trunc('month', now())), 0),
    'pending_receivables_cents', COALESCE((SELECT sum(amount_cents) FROM public.subscription_payments WHERE status IN ('pending', 'overdue')), 0),
    'total_orders_count', (SELECT count(*) FROM public.orders),
    'orders_this_month_count', (SELECT count(*) FROM public.orders WHERE date_trunc('month', created_at) = date_trunc('month', now())),
    'tenant_growth', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('month', to_char(m, 'YYYY-MM'), 'count', c) ORDER BY m)
      FROM (
        SELECT date_trunc('month', created_at) AS m, count(*) AS c
        FROM public.tenants
        WHERE created_at >= date_trunc('month', now()) - interval '5 months'
        GROUP BY 1
      ) g
    ), '[]'::jsonb)
  ) INTO v_result;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.superadmin_platform_metrics() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.superadmin_platform_metrics() TO authenticated;

CREATE OR REPLACE FUNCTION public.superadmin_list_users()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_superadmin() THEN
    RAISE EXCEPTION 'SUPERADMIN_REQUIRED';
  END IF;

  RETURN COALESCE((
    SELECT jsonb_agg(
      jsonb_build_object(
        'id', p.id,
        'full_name', p.full_name,
        'email', u.email,
        'is_superadmin', p.is_superadmin,
        'has_mfa', EXISTS (
          SELECT 1 FROM auth.mfa_factors f
          WHERE f.user_id = p.id AND f.status = 'verified'
        ),
        'memberships', COALESCE((
          SELECT jsonb_agg(jsonb_build_object(
            'tenant_id', tm.tenant_id,
            'tenant_name', t.name,
            'tenant_slug', t.slug,
            'role', tm.role,
            'is_active', tm.is_active
          ))
          FROM public.tenant_members tm
          JOIN public.tenants t ON t.id = tm.tenant_id
          WHERE tm.user_id = p.id
        ), '[]'::jsonb),
        'created_at', p.created_at
      )
      ORDER BY p.created_at DESC
    )
    FROM public.profiles p
    JOIN auth.users u ON u.id = p.id
    WHERE p.is_superadmin = true
       OR EXISTS (SELECT 1 FROM public.tenant_members tm WHERE tm.user_id = p.id)
  ), '[]'::jsonb);
END;
$$;

REVOKE ALL ON FUNCTION public.superadmin_list_users() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.superadmin_list_users() TO authenticated;

-- ============================================================
-- 15. RPC: GERENCIAR MEMBROS PELO SUPERADMIN
-- ============================================================
CREATE OR REPLACE FUNCTION public.superadmin_manage_member(
  p_action text,
  p_tenant_id uuid,
  p_user_id uuid,
  p_role public.tenant_role DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.assert_superadmin_privileged(true);

  IF p_action = 'revoke' THEN
    UPDATE public.tenant_members
    SET is_active = false
    WHERE tenant_id = p_tenant_id AND user_id = p_user_id;
  ELSIF p_action = 'activate' THEN
    UPDATE public.tenant_members
    SET is_active = true
    WHERE tenant_id = p_tenant_id AND user_id = p_user_id;
  ELSIF p_action = 'set_role' AND p_role IS NOT NULL THEN
    UPDATE public.tenant_members
    SET role = p_role
    WHERE tenant_id = p_tenant_id AND user_id = p_user_id;
  ELSE
    RAISE EXCEPTION 'INVALID_ACTION';
  END IF;

  INSERT INTO public.audit_logs (tenant_id, actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    p_tenant_id,
    auth.uid(),
    'member.' || p_action,
    'tenant_member',
    p_user_id::text,
    jsonb_build_object('role', p_role)
  );

  RETURN jsonb_build_object('ok', true);
END;
$$;

REVOKE ALL ON FUNCTION public.superadmin_manage_member(text, uuid, uuid, public.tenant_role) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.superadmin_manage_member(text, uuid, uuid, public.tenant_role) TO authenticated;

-- ============================================================
-- 16. RPCs DE CONVITE SEGURO (PREVIEW + ACEITE SEM REUTILIZAÇÃO)
-- ============================================================
CREATE OR REPLACE FUNCTION public.get_invite_preview(p_invite_token text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_inv record;
  v_local text;
  v_domain text;
  v_masked text;
BEGIN
  SELECT i.status, i.email, i.role, i.expires_at, t.name AS tenant_name, t.slug AS tenant_slug
  INTO v_inv
  FROM public.tenant_invites i
  JOIN public.tenants t ON t.id = i.tenant_id
  WHERE i.invite_token = p_invite_token;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('valid', false, 'reason', 'NOT_FOUND');
  END IF;

  IF v_inv.status <> 'pending' THEN
    RETURN jsonb_build_object('valid', false, 'reason', upper(v_inv.status), 'tenant_name', v_inv.tenant_name);
  END IF;

  IF v_inv.expires_at < now() THEN
    RETURN jsonb_build_object('valid', false, 'reason', 'EXPIRED', 'tenant_name', v_inv.tenant_name);
  END IF;

  v_local := split_part(v_inv.email, '@', 1);
  v_domain := split_part(v_inv.email, '@', 2);
  v_masked := left(v_local, 2) || '***@' || v_domain;

  RETURN jsonb_build_object(
    'valid', true,
    'status', v_inv.status,
    'tenant_name', v_inv.tenant_name,
    'tenant_slug', v_inv.tenant_slug,
    'role', v_inv.role,
    'masked_email', v_masked,
    'expires_at', v_inv.expires_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_invite_preview(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_invite_preview(text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.accept_tenant_invite(p_invite_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_inv public.tenant_invites%ROWTYPE;
  v_tenant public.tenants%ROWTYPE;
  v_user_email text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'AUTHENTICATION_REQUIRED';
  END IF;

  SELECT * INTO v_inv
  FROM public.tenant_invites
  WHERE invite_token = p_invite_token
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'INVITE_NOT_FOUND';
  END IF;

  IF v_inv.status <> 'pending' THEN
    RAISE EXCEPTION 'INVITE_ALREADY_USED_OR_REVOKED';
  END IF;

  IF v_inv.expires_at < now() THEN
    UPDATE public.tenant_invites SET status = 'expired' WHERE id = v_inv.id;
    RAISE EXCEPTION 'INVITE_EXPIRED';
  END IF;

  v_user_email := lower(trim(COALESCE(auth.jwt() ->> 'email', '')));
  IF v_user_email <> lower(trim(v_inv.email)) THEN
    RAISE EXCEPTION 'INVITE_EMAIL_MISMATCH';
  END IF;

  SELECT * INTO v_tenant FROM public.tenants WHERE id = v_inv.tenant_id;

  INSERT INTO public.tenant_members (tenant_id, user_id, role, is_active)
  VALUES (v_inv.tenant_id, auth.uid(), v_inv.role, true)
  ON CONFLICT (tenant_id, user_id)
  DO UPDATE SET role = EXCLUDED.role, is_active = true;

  UPDATE public.tenant_invites
  SET status = 'accepted'
  WHERE id = v_inv.id;

  INSERT INTO public.audit_logs (tenant_id, actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    v_inv.tenant_id,
    auth.uid(),
    'invite.accepted',
    'tenant_invite',
    v_inv.id::text,
    jsonb_build_object('role', v_inv.role)
  );

  RETURN jsonb_build_object(
    'tenant_id', v_inv.tenant_id,
    'tenant_slug', v_tenant.slug,
    'role', v_inv.role
  );
END;
$$;

REVOKE ALL ON FUNCTION public.accept_tenant_invite(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.accept_tenant_invite(text) TO authenticated;
