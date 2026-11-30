-- DeliveryOS — Fase 8B.4: MFA do SuperAdmin, concorrência obrigatória e tipo de entrega
--
-- Justificativa:
--   * is_superadmin() ignorava o nível de autenticação: com senha apenas (AAL1), um
--     SuperAdmin lia dados de todos os estabelecimentos e alterava pela API catálogo,
--     promoções, cupons, taxas, horários, estabelecimentos, perfis e arquivos.
--   * transition_order_status e confirm_order_payment aceitavam versão nula, o que
--     dispensava o controle de concorrência.
--   * Um pedido de entrega podia ir para "pronto para retirada" e vice-versa.
--
-- Impacto:
--   * Todo privilégio de SuperAdmin passa a exigir AAL2, em políticas e funções. A chave
--     platform_settings.mfa_policy deixa de ter efeito. Vínculos de lojista não mudam,
--     inclusive quando o lojista também é SuperAdmin e está em AAL1.
--   * As duas RPCs passam a recusar chamadas sem p_expected_version
--     (EXPECTED_VERSION_REQUIRED). O frontend do commit 88cdfea (main) confirma
--     pagamento sem versão: publique o frontend atual antes de aplicar esta migration.
--   * Pedidos já gravados com status incompatível ainda podem ser concluídos ou
--     cancelados.
--
-- Rollback (restaura as falhas):
--   Recriar is_superadmin (0002), is_superadmin_aal2 (0015), assert_superadmin_privileged
--   (0011) e transition_order_status e confirm_order_payment (0018) com CREATE OR REPLACE.

-- ============================================================
-- 1. SUPERADMIN SOMENTE COM MFA (AAL2)
-- ============================================================
-- Ponto único: políticas, funções, gatilho de plataforma e storage já consultam esta função.
CREATE OR REPLACE FUNCTION public.is_superadmin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
    AND EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.is_superadmin = true
    );
$$;

CREATE OR REPLACE FUNCTION public.is_superadmin_aal2()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_superadmin();
$$;

-- Lê o perfil direto para distinguir "não é SuperAdmin" de "falta MFA".
-- p_require_mfa permanece só pela assinatura: o MFA é sempre exigido.
CREATE OR REPLACE FUNCTION public.assert_superadmin_privileged(p_require_mfa boolean DEFAULT true)
RETURNS void
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_superadmin = true
  ) THEN
    RAISE EXCEPTION 'SUPERADMIN_REQUIRED';
  END IF;

  IF NOT public.is_superadmin() THEN
    RAISE EXCEPTION 'MFA_AAL2_REQUIRED';
  END IF;
END;
$$;

-- ============================================================
-- 2. PEDIDOS: VERSÃO OBRIGATÓRIA E TIPO DE ENTREGA
-- ============================================================
-- O DEFAULT NULL permanece (CREATE OR REPLACE não o remove); a função recusa o nulo.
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
  v_updated_at timestamptz := now();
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

  IF NOT (public.is_tenant_member(v_order.tenant_id) OR public.is_superadmin_aal2()) THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  IF p_expected_version IS NULL THEN
    RAISE EXCEPTION 'EXPECTED_VERSION_REQUIRED';
  END IF;

  IF v_order.version <> p_expected_version THEN
    RAISE EXCEPTION 'CONCURRENT_MODIFICATION';
  END IF;

  IF p_to_status = 'cancelled' AND v_clean_note IS NULL THEN
    RAISE EXCEPTION 'CANCELLATION_REASON_REQUIRED';
  END IF;

  IF v_order.status = 'pending_confirmation' AND p_to_status IN ('confirmed', 'cancelled') THEN
    v_allowed := true;
  ELSIF v_order.status = 'confirmed' AND p_to_status IN ('preparing', 'cancelled') THEN
    v_allowed := true;
  ELSIF v_order.status = 'preparing' AND (
    p_to_status = 'cancelled'
    OR (p_to_status = 'ready_for_pickup' AND v_order.fulfillment_type = 'pickup')
    OR (p_to_status = 'out_for_delivery' AND v_order.fulfillment_type = 'delivery')
  ) THEN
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
    viewed_at = COALESCE(viewed_at, v_updated_at),
    estimated_delivery_minutes = COALESCE(p_estimated_minutes, estimated_delivery_minutes),
    cancellation_reason = CASE WHEN p_to_status = 'cancelled' THEN v_clean_note ELSE cancellation_reason END
  WHERE id = v_order.id
  RETURNING updated_at INTO v_updated_at;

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
    'estimated_delivery_minutes', COALESCE(p_estimated_minutes, v_order.estimated_delivery_minutes),
    'payment_confirmed_at', v_order.payment_confirmed_at,
    'updated_at', v_updated_at
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.confirm_order_payment(
  p_order_id uuid,
  p_expected_version integer DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_now timestamptz := now();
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

  IF NOT (public.is_tenant_member(v_order.tenant_id) OR public.is_superadmin_aal2()) THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  IF p_expected_version IS NULL THEN
    RAISE EXCEPTION 'EXPECTED_VERSION_REQUIRED';
  END IF;

  IF v_order.status = 'cancelled' THEN
    RAISE EXCEPTION 'CANCELLED_ORDER_CANNOT_CONFIRM_PAYMENT';
  END IF;

  IF v_order.payment_confirmed_at IS NOT NULL THEN
    RETURN jsonb_build_object(
      'order_id', v_order.id,
      'payment_confirmed_at', v_order.payment_confirmed_at,
      'version', v_order.version,
      'already_confirmed', true
    );
  END IF;

  IF v_order.version <> p_expected_version THEN
    RAISE EXCEPTION 'CONCURRENT_MODIFICATION';
  END IF;

  v_new_version := v_order.version + 1;

  UPDATE public.orders
  SET
    payment_confirmed_at = v_now,
    payment_confirmed_by = auth.uid(),
    version = v_new_version
  WHERE id = v_order.id;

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
    'order.payment_confirmed',
    'order',
    v_order.id::text,
    jsonb_build_object(
      'total_cents', v_order.total_cents,
      'payment_method', v_order.payment_method,
      'version', v_new_version
    )
  );

  RETURN jsonb_build_object(
    'order_id', v_order.id,
    'payment_confirmed_at', v_now,
    'version', v_new_version,
    'already_confirmed', false
  );
END;
$$;
