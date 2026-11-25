-- DeliveryOS — Fase 5: Backend Administrativo, Máquina de Estados, Convites, Realtime e Proteção de Bloqueios

-- ============================================================
-- 1. EXTENSÕES DE TENANTS, ORDERS E PRODUCTS
-- ============================================================
ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS banner_url text,
  ADD COLUMN IF NOT EXISTS whatsapp_number text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS social_links jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS business_info text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS pickup_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS estimated_pickup_min integer NOT NULL DEFAULT 20 CHECK (estimated_pickup_min >= 0),
  ADD COLUMN IF NOT EXISTS estimated_pickup_max integer NOT NULL DEFAULT 35 CHECK (estimated_pickup_max >= estimated_pickup_min),
  ADD COLUMN IF NOT EXISTS accepted_payment_methods public.payment_method[] NOT NULL DEFAULT ARRAY['pix_on_delivery', 'card_on_delivery', 'cash']::public.payment_method[],
  ADD COLUMN IF NOT EXISTS exceptional_closures jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS estimated_delivery_minutes integer CHECK (estimated_delivery_minutes IS NULL OR estimated_delivery_minutes >= 0),
  ADD COLUMN IF NOT EXISTS cancellation_reason text,
  ADD COLUMN IF NOT EXISTS viewed_at timestamptz,
  ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 1 CHECK (version >= 1);

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS is_sold_out boolean NOT NULL DEFAULT false;

-- ============================================================
-- 2. PROTEÇÃO CONTRA BYPASS DE BLOQUEIOS DA PLATAFORMA
-- ============================================================
CREATE OR REPLACE FUNCTION public.prevent_tenant_platform_bypass()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF (NEW.accepting_orders IS DISTINCT FROM OLD.accepting_orders)
     OR (NEW.is_active IS DISTINCT FROM OLD.is_active) THEN
    IF COALESCE(current_setting('request.jwt.claim.role', true), '') <> 'service_role'
       AND NOT public.is_superadmin() THEN
      RAISE EXCEPTION 'PLATFORM_LOCK_BYPASS_DENIED';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_tenant_platform_bypass ON public.tenants;
CREATE TRIGGER trg_prevent_tenant_platform_bypass
  BEFORE UPDATE ON public.tenants
  FOR EACH ROW EXECUTE FUNCTION public.prevent_tenant_platform_bypass();

-- ============================================================
-- 3. TABELA DE CONVITES DE EQUIPE (TENANT_INVITES)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.tenant_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  email text NOT NULL,
  role public.tenant_role NOT NULL DEFAULT 'staff',
  invite_token text NOT NULL UNIQUE DEFAULT encode(extensions.gen_random_bytes(20), 'hex'),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'revoked', 'expired')),
  invited_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '7 days'),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tenant_invites_tenant ON public.tenant_invites(tenant_id, created_at DESC);

ALTER TABLE public.tenant_invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_invites FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_invites_owner_manage ON public.tenant_invites;
CREATE POLICY tenant_invites_owner_manage ON public.tenant_invites
  FOR ALL USING (
    public.is_tenant_member(tenant_id, ARRAY['owner']::public.tenant_role[])
    OR public.is_superadmin()
  )
  WITH CHECK (
    public.is_tenant_member(tenant_id, ARRAY['owner']::public.tenant_role[])
    OR public.is_superadmin()
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON public.tenant_invites TO authenticated;
GRANT ALL ON public.tenant_invites TO service_role;

-- ============================================================
-- 4. TRANSIÇÃO DE STATUS VALIDADA NO BACKEND
-- ============================================================
CREATE OR REPLACE FUNCTION public.transition_order_status(
  p_order_id uuid,
  p_to_status public.order_status,
  p_expected_version integer DEFAULT NULL,
  p_note text DEFAULT NULL,
  p_estimated_minutes integer DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_allowed boolean := false;
  v_clean_note text := NULLIF(trim(COALESCE(p_note, '')), '');
  v_new_version integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'ORDER_NOT_FOUND';
  END IF;

  IF NOT (public.is_tenant_member(v_order.tenant_id) OR public.is_superadmin()) THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  IF p_expected_version IS NOT NULL AND v_order.version <> p_expected_version THEN
    RAISE EXCEPTION 'CONCURRENT_MODIFICATION';
  END IF;

  IF p_to_status = 'cancelled' AND v_clean_note IS NULL THEN
    RAISE EXCEPTION 'CANCELLATION_REASON_REQUIRED';
  END IF;

  IF v_order.status = 'pending_confirmation' AND p_to_status IN ('confirmed', 'cancelled') THEN
    v_allowed := true;
  ELSIF v_order.status = 'confirmed' AND p_to_status IN ('preparing', 'cancelled') THEN
    v_allowed := true;
  ELSIF v_order.status = 'preparing' AND p_to_status IN ('ready_for_pickup', 'out_for_delivery', 'cancelled') THEN
    v_allowed := true;
  ELSIF v_order.status = 'ready_for_pickup' AND p_to_status IN ('delivered', 'cancelled') THEN
    v_allowed := true;
  ELSIF v_order.status = 'out_for_delivery' AND p_to_status IN ('delivered', 'cancelled') THEN
    v_allowed := true;
  END IF;

  IF NOT v_allowed THEN
    RAISE EXCEPTION 'INVALID_STATUS_TRANSITION';
  END IF;

  v_new_version := v_order.version + 1;

  UPDATE public.orders
  SET
    status = p_to_status,
    version = v_new_version,
    viewed_at = COALESCE(viewed_at, now()),
    estimated_delivery_minutes = COALESCE(p_estimated_minutes, estimated_delivery_minutes),
    cancellation_reason = CASE WHEN p_to_status = 'cancelled' THEN v_clean_note ELSE cancellation_reason END
  WHERE id = v_order.id;

  INSERT INTO public.order_status_history (
    tenant_id,
    order_id,
    from_status,
    to_status,
    changed_by,
    note
  ) VALUES (
    v_order.tenant_id,
    v_order.id,
    v_order.status,
    p_to_status,
    auth.uid(),
    v_clean_note
  );

  INSERT INTO public.audit_logs (
    tenant_id,
    actor_id,
    action,
    entity_type,
    entity_id,
    metadata
  ) VALUES (
    v_order.tenant_id,
    auth.uid(),
    'order.status_changed',
    'order',
    v_order.id::text,
    jsonb_build_object(
      'from_status', v_order.status,
      'to_status', p_to_status,
      'version', v_new_version
    )
  );

  RETURN jsonb_build_object(
    'order_id', v_order.id,
    'status', p_to_status,
    'version', v_new_version,
    'estimated_delivery_minutes', COALESCE(p_estimated_minutes, v_order.estimated_delivery_minutes)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.transition_order_status(uuid, public.order_status, integer, text, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.transition_order_status(uuid, public.order_status, integer, text, integer) TO authenticated;

-- ============================================================
-- 5. ATUALIZAR GET_ORDER_BY_TOKEN
-- ============================================================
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
    'order_number', o.order_number,
    'status', o.status,
    'fulfillment_type', o.fulfillment_type,
    'payment_method', o.payment_method,
    'subtotal_cents', o.subtotal_cents,
    'discount_cents', o.discount_cents,
    'delivery_fee_cents', o.delivery_fee_cents,
    'total_cents', o.total_cents,
    'created_at', o.created_at,
    'estimated_delivery_min', t.estimated_delivery_min,
    'estimated_delivery_max', t.estimated_delivery_max,
    'estimated_delivery_minutes', o.estimated_delivery_minutes,
    'cancellation_reason', o.cancellation_reason,
    'tenant_name', t.name,
    'items', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', oi.id,
        'item_name', oi.item_name,
        'item_description', oi.item_description,
        'quantity', oi.quantity,
        'unit_price_cents', oi.unit_price_cents,
        'total_price_cents', oi.total_price_cents,
        'customization_snapshot', oi.customization_snapshot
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
-- 6. HABILITAR REALTIME PARA ORDERS E ORDER_STATUS_HISTORY
-- ============================================================
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.order_status_history;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
