-- DeliveryOS — Fase 3: Row Level Security (RLS) e Funções de Segurança

-- ============================================================
-- FUNÇÕES AUXILIARES DE AUTORIZAÇÃO
-- ============================================================
CREATE OR REPLACE FUNCTION public.is_superadmin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.is_superadmin = true
  );
$$;

CREATE OR REPLACE FUNCTION public.is_tenant_member(
  p_tenant_id uuid,
  p_roles public.tenant_role[] DEFAULT ARRAY['owner', 'manager', 'staff']::public.tenant_role[]
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.tenant_members tm
    WHERE tm.tenant_id = p_tenant_id
      AND tm.user_id = auth.uid()
      AND tm.is_active = true
      AND tm.role = ANY(p_roles)
  );
$$;

CREATE OR REPLACE FUNCTION public.is_tenant_publicly_visible(p_tenant_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.tenants t
    WHERE t.id = p_tenant_id
      AND t.is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.can_tenant_accept_orders(p_tenant_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.tenants t
    JOIN public.subscriptions s ON s.tenant_id = t.id
    WHERE t.id = p_tenant_id
      AND t.is_active = true
      AND t.accepting_orders = true
      AND t.is_manually_open = true
      AND s.status IN ('trial', 'active')
  );
$$;

-- Consulta pública controlada de pedido por token (sem expor PII de outros clientes)
CREATE OR REPLACE FUNCTION public.get_order_by_token(p_slug text, p_token text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result jsonb;
BEGIN
  SELECT jsonb_build_object(
    'tracking_token', o.tracking_token,
    'status', o.status,
    'fulfillment_type', o.fulfillment_type,
    'payment_method', o.payment_method,
    'subtotal_cents', o.subtotal_cents,
    'discount_cents', o.discount_cents,
    'delivery_fee_cents', o.delivery_fee_cents,
    'total_cents', o.total_cents,
    'created_at', o.created_at,
    'items', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', oi.id,
        'item_name', oi.item_name,
        'quantity', oi.quantity,
        'unit_price_cents', oi.unit_price_cents,
        'total_price_cents', oi.total_price_cents
      ))
      FROM public.order_items oi
      WHERE oi.order_id = o.id
    ), '[]'::jsonb),
    'timeline', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'to_status', h.to_status,
        'note', h.note,
        'created_at', h.created_at
      ) ORDER BY h.created_at ASC)
      FROM public.order_status_history h
      WHERE h.order_id = o.id
    ), '[]'::jsonb)
  )
  INTO v_result
  FROM public.orders o
  JOIN public.tenants t ON t.id = o.tenant_id
  WHERE t.slug = p_slug
    AND o.tracking_token = p_token;

  RETURN v_result;
END;
$$;

-- ============================================================
-- HABILITAR E FORÇAR RLS EM TODAS AS 19 TABELAS
-- ============================================================
ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenants FORCE ROW LEVEL SECURITY;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles FORCE ROW LEVEL SECURITY;

ALTER TABLE public.tenant_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_members FORCE ROW LEVEL SECURITY;

ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions FORCE ROW LEVEL SECURITY;

ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories FORCE ROW LEVEL SECURITY;

ALTER TABLE public.pizza_sizes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pizza_sizes FORCE ROW LEVEL SECURITY;

ALTER TABLE public.pizza_flavors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pizza_flavors FORCE ROW LEVEL SECURITY;

ALTER TABLE public.flavor_prices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.flavor_prices FORCE ROW LEVEL SECURITY;

ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products FORCE ROW LEVEL SECURITY;

ALTER TABLE public.crusts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crusts FORCE ROW LEVEL SECURITY;

ALTER TABLE public.extras ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.extras FORCE ROW LEVEL SECURITY;

ALTER TABLE public.promotions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.promotions FORCE ROW LEVEL SECURITY;

ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupons FORCE ROW LEVEL SECURITY;

ALTER TABLE public.delivery_zones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_zones FORCE ROW LEVEL SECURITY;

ALTER TABLE public.business_hours ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_hours FORCE ROW LEVEL SECURITY;

ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders FORCE ROW LEVEL SECURITY;

ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items FORCE ROW LEVEL SECURITY;

ALTER TABLE public.order_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_status_history FORCE ROW LEVEL SECURITY;

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs FORCE ROW LEVEL SECURITY;

-- ============================================================
-- POLÍTICAS RLS
-- ============================================================

-- 1. TENANTS
CREATE POLICY tenants_public_select ON public.tenants
  FOR SELECT USING (is_active = true OR public.is_tenant_member(id) OR public.is_superadmin());
CREATE POLICY tenants_owner_update ON public.tenants
  FOR UPDATE USING (public.is_tenant_member(id, ARRAY['owner']::public.tenant_role[]) OR public.is_superadmin())
  WITH CHECK (public.is_tenant_member(id, ARRAY['owner']::public.tenant_role[]) OR public.is_superadmin());
CREATE POLICY tenants_superadmin_insert ON public.tenants
  FOR INSERT WITH CHECK (public.is_superadmin());
CREATE POLICY tenants_superadmin_delete ON public.tenants
  FOR DELETE USING (public.is_superadmin());

-- 2. PROFILES
CREATE POLICY profiles_self_or_superadmin_select ON public.profiles
  FOR SELECT USING (id = auth.uid() OR public.is_superadmin());
CREATE POLICY profiles_self_update ON public.profiles
  FOR UPDATE USING (id = auth.uid() OR public.is_superadmin())
  WITH CHECK (id = auth.uid() OR public.is_superadmin());

-- 3. TENANT_MEMBERS
CREATE POLICY tenant_members_select ON public.tenant_members
  FOR SELECT USING (
    user_id = auth.uid()
    OR public.is_tenant_member(tenant_id, ARRAY['owner', 'manager']::public.tenant_role[])
    OR public.is_superadmin()
  );
CREATE POLICY tenant_members_manage ON public.tenant_members
  FOR ALL USING (
    public.is_tenant_member(tenant_id, ARRAY['owner']::public.tenant_role[])
    OR public.is_superadmin()
  )
  WITH CHECK (
    public.is_tenant_member(tenant_id, ARRAY['owner']::public.tenant_role[])
    OR public.is_superadmin()
  );

-- 4. SUBSCRIPTIONS
CREATE POLICY subscriptions_select ON public.subscriptions
  FOR SELECT USING (
    public.is_tenant_member(tenant_id, ARRAY['owner', 'manager']::public.tenant_role[])
    OR public.is_superadmin()
  );
CREATE POLICY subscriptions_superadmin_all ON public.subscriptions
  FOR ALL USING (public.is_superadmin())
  WITH CHECK (public.is_superadmin());

-- 5..12 e 14..15: TABELAS DE CATÁLOGO E CONFIGURAÇÃO PÚBLICA DO TENANT
CREATE POLICY categories_public_select ON public.categories
  FOR SELECT USING (public.is_tenant_publicly_visible(tenant_id) OR public.is_tenant_member(tenant_id) OR public.is_superadmin());
CREATE POLICY categories_manage ON public.categories
  FOR ALL USING (public.is_tenant_member(tenant_id, ARRAY['owner', 'manager']::public.tenant_role[]) OR public.is_superadmin())
  WITH CHECK (public.is_tenant_member(tenant_id, ARRAY['owner', 'manager']::public.tenant_role[]) OR public.is_superadmin());

CREATE POLICY pizza_sizes_public_select ON public.pizza_sizes
  FOR SELECT USING (public.is_tenant_publicly_visible(tenant_id) OR public.is_tenant_member(tenant_id) OR public.is_superadmin());
CREATE POLICY pizza_sizes_manage ON public.pizza_sizes
  FOR ALL USING (public.is_tenant_member(tenant_id, ARRAY['owner', 'manager']::public.tenant_role[]) OR public.is_superadmin())
  WITH CHECK (public.is_tenant_member(tenant_id, ARRAY['owner', 'manager']::public.tenant_role[]) OR public.is_superadmin());

CREATE POLICY pizza_flavors_public_select ON public.pizza_flavors
  FOR SELECT USING (public.is_tenant_publicly_visible(tenant_id) OR public.is_tenant_member(tenant_id) OR public.is_superadmin());
CREATE POLICY pizza_flavors_manage ON public.pizza_flavors
  FOR ALL USING (public.is_tenant_member(tenant_id, ARRAY['owner', 'manager']::public.tenant_role[]) OR public.is_superadmin())
  WITH CHECK (public.is_tenant_member(tenant_id, ARRAY['owner', 'manager']::public.tenant_role[]) OR public.is_superadmin());

CREATE POLICY flavor_prices_public_select ON public.flavor_prices
  FOR SELECT USING (public.is_tenant_publicly_visible(tenant_id) OR public.is_tenant_member(tenant_id) OR public.is_superadmin());
CREATE POLICY flavor_prices_manage ON public.flavor_prices
  FOR ALL USING (public.is_tenant_member(tenant_id, ARRAY['owner', 'manager']::public.tenant_role[]) OR public.is_superadmin())
  WITH CHECK (public.is_tenant_member(tenant_id, ARRAY['owner', 'manager']::public.tenant_role[]) OR public.is_superadmin());

CREATE POLICY products_public_select ON public.products
  FOR SELECT USING (public.is_tenant_publicly_visible(tenant_id) OR public.is_tenant_member(tenant_id) OR public.is_superadmin());
CREATE POLICY products_manage ON public.products
  FOR ALL USING (public.is_tenant_member(tenant_id, ARRAY['owner', 'manager']::public.tenant_role[]) OR public.is_superadmin())
  WITH CHECK (public.is_tenant_member(tenant_id, ARRAY['owner', 'manager']::public.tenant_role[]) OR public.is_superadmin());

CREATE POLICY crusts_public_select ON public.crusts
  FOR SELECT USING (public.is_tenant_publicly_visible(tenant_id) OR public.is_tenant_member(tenant_id) OR public.is_superadmin());
CREATE POLICY crusts_manage ON public.crusts
  FOR ALL USING (public.is_tenant_member(tenant_id, ARRAY['owner', 'manager']::public.tenant_role[]) OR public.is_superadmin())
  WITH CHECK (public.is_tenant_member(tenant_id, ARRAY['owner', 'manager']::public.tenant_role[]) OR public.is_superadmin());

CREATE POLICY extras_public_select ON public.extras
  FOR SELECT USING (public.is_tenant_publicly_visible(tenant_id) OR public.is_tenant_member(tenant_id) OR public.is_superadmin());
CREATE POLICY extras_manage ON public.extras
  FOR ALL USING (public.is_tenant_member(tenant_id, ARRAY['owner', 'manager']::public.tenant_role[]) OR public.is_superadmin())
  WITH CHECK (public.is_tenant_member(tenant_id, ARRAY['owner', 'manager']::public.tenant_role[]) OR public.is_superadmin());

CREATE POLICY promotions_public_select ON public.promotions
  FOR SELECT USING (public.is_tenant_publicly_visible(tenant_id) OR public.is_tenant_member(tenant_id) OR public.is_superadmin());
CREATE POLICY promotions_manage ON public.promotions
  FOR ALL USING (public.is_tenant_member(tenant_id, ARRAY['owner', 'manager']::public.tenant_role[]) OR public.is_superadmin())
  WITH CHECK (public.is_tenant_member(tenant_id, ARRAY['owner', 'manager']::public.tenant_role[]) OR public.is_superadmin());

CREATE POLICY delivery_zones_public_select ON public.delivery_zones
  FOR SELECT USING (public.is_tenant_publicly_visible(tenant_id) OR public.is_tenant_member(tenant_id) OR public.is_superadmin());
CREATE POLICY delivery_zones_manage ON public.delivery_zones
  FOR ALL USING (public.is_tenant_member(tenant_id, ARRAY['owner', 'manager']::public.tenant_role[]) OR public.is_superadmin())
  WITH CHECK (public.is_tenant_member(tenant_id, ARRAY['owner', 'manager']::public.tenant_role[]) OR public.is_superadmin());

CREATE POLICY business_hours_public_select ON public.business_hours
  FOR SELECT USING (public.is_tenant_publicly_visible(tenant_id) OR public.is_tenant_member(tenant_id) OR public.is_superadmin());
CREATE POLICY business_hours_manage ON public.business_hours
  FOR ALL USING (public.is_tenant_member(tenant_id, ARRAY['owner', 'manager']::public.tenant_role[]) OR public.is_superadmin())
  WITH CHECK (public.is_tenant_member(tenant_id, ARRAY['owner', 'manager']::public.tenant_role[]) OR public.is_superadmin());

-- 13. COUPONS (nunca listável publicamente)
CREATE POLICY coupons_manage ON public.coupons
  FOR ALL USING (public.is_tenant_member(tenant_id, ARRAY['owner', 'manager']::public.tenant_role[]) OR public.is_superadmin())
  WITH CHECK (public.is_tenant_member(tenant_id, ARRAY['owner', 'manager']::public.tenant_role[]) OR public.is_superadmin());

-- 16. ORDERS (nunca listável publicamente; leitura pública apenas via get_order_by_token)
CREATE POLICY orders_tenant_select ON public.orders
  FOR SELECT USING (public.is_tenant_member(tenant_id) OR public.is_superadmin());
CREATE POLICY orders_tenant_update ON public.orders
  FOR UPDATE USING (public.is_tenant_member(tenant_id) OR public.is_superadmin())
  WITH CHECK (public.is_tenant_member(tenant_id) OR public.is_superadmin());

-- 17. ORDER_ITEMS
CREATE POLICY order_items_tenant_select ON public.order_items
  FOR SELECT USING (public.is_tenant_member(tenant_id) OR public.is_superadmin());

-- 18. ORDER_STATUS_HISTORY
CREATE POLICY order_status_history_tenant_select ON public.order_status_history
  FOR SELECT USING (public.is_tenant_member(tenant_id) OR public.is_superadmin());
CREATE POLICY order_status_history_tenant_insert ON public.order_status_history
  FOR INSERT WITH CHECK (public.is_tenant_member(tenant_id) OR public.is_superadmin());

-- 19. AUDIT_LOGS
CREATE POLICY audit_logs_select ON public.audit_logs
  FOR SELECT USING (
    (tenant_id IS NOT NULL AND public.is_tenant_member(tenant_id, ARRAY['owner']::public.tenant_role[]))
    OR public.is_superadmin()
  );
CREATE POLICY audit_logs_insert ON public.audit_logs
  FOR INSERT WITH CHECK (
    (tenant_id IS NOT NULL AND public.is_tenant_member(tenant_id))
    OR public.is_superadmin()
  );
