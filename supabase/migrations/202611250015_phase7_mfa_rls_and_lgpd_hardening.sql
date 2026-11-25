-- DeliveryOS — Fase 7 (Fechamento): MFA AAL2 em RLS direto, LGPD order_items e revisão de permissões

CREATE OR REPLACE FUNCTION public.is_superadmin_aal2()
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_mfa_required boolean := true;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_superadmin() THEN
    RETURN false;
  END IF;

  SELECT COALESCE((value ->> 'require_aal2_for_privileged_ops')::boolean, true)
  INTO v_mfa_required
  FROM public.platform_settings
  WHERE key = 'mfa_policy';

  IF COALESCE(v_mfa_required, true) THEN
    RETURN COALESCE(auth.jwt() ->> 'aal', 'aal1') = 'aal2';
  END IF;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.is_superadmin_aal2() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_superadmin_aal2() TO authenticated;

-- Atualizar políticas RLS de escrita privilegiada para exigir MFA AAL2
DROP POLICY IF EXISTS plans_superadmin_all ON public.plans;
CREATE POLICY plans_superadmin_select ON public.plans
  FOR SELECT USING (public.is_superadmin());
CREATE POLICY plans_superadmin_write ON public.plans
  FOR ALL USING (public.is_superadmin_aal2())
  WITH CHECK (public.is_superadmin_aal2());

DROP POLICY IF EXISTS subscriptions_superadmin_all ON public.subscriptions;
CREATE POLICY subscriptions_superadmin_write ON public.subscriptions
  FOR ALL USING (public.is_superadmin_aal2())
  WITH CHECK (public.is_superadmin_aal2());

DROP POLICY IF EXISTS subscription_payments_superadmin_all ON public.subscription_payments;
CREATE POLICY subscription_payments_superadmin_select ON public.subscription_payments
  FOR SELECT USING (public.is_superadmin());
CREATE POLICY subscription_payments_superadmin_write ON public.subscription_payments
  FOR ALL USING (public.is_superadmin_aal2())
  WITH CHECK (public.is_superadmin_aal2());

DROP POLICY IF EXISTS billing_events_superadmin_insert ON public.billing_events;
CREATE POLICY billing_events_superadmin_insert ON public.billing_events
  FOR INSERT WITH CHECK (public.is_superadmin_aal2());

DROP POLICY IF EXISTS menu_templates_superadmin_all ON public.menu_templates;
CREATE POLICY menu_templates_superadmin_select ON public.menu_templates
  FOR SELECT USING (public.is_superadmin());
CREATE POLICY menu_templates_superadmin_write ON public.menu_templates
  FOR ALL USING (public.is_superadmin_aal2())
  WITH CHECK (public.is_superadmin_aal2());

DROP POLICY IF EXISTS platform_settings_superadmin_all ON public.platform_settings;
CREATE POLICY platform_settings_superadmin_select ON public.platform_settings
  FOR SELECT USING (public.is_superadmin());
CREATE POLICY platform_settings_superadmin_write ON public.platform_settings
  FOR ALL USING (public.is_superadmin_aal2())
  WITH CHECK (public.is_superadmin_aal2());

DROP POLICY IF EXISTS tenants_superadmin_insert ON public.tenants;
CREATE POLICY tenants_superadmin_insert ON public.tenants
  FOR INSERT WITH CHECK (public.is_superadmin_aal2());

DROP POLICY IF EXISTS tenants_superadmin_delete ON public.tenants;
CREATE POLICY tenants_superadmin_delete ON public.tenants
  FOR DELETE USING (public.is_superadmin_aal2());

-- Atualizar anonymize_order_pii: exigir MFA AAL2 para SuperAdmin e limpar order_items.notes
CREATE OR REPLACE FUNCTION public.anonymize_order_pii(p_order_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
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

  IF public.is_tenant_member(v_order.tenant_id, ARRAY['owner']::public.tenant_role[]) THEN
    NULL;
  ELSIF public.is_superadmin() THEN
    PERFORM public.assert_superadmin_privileged(true);
  ELSE
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  UPDATE public.orders
  SET
    customer_name = 'Cliente Anonimizado',
    customer_phone = '00000000000',
    delivery_street = NULL,
    delivery_number = NULL,
    delivery_complement = NULL,
    delivery_reference = NULL,
    delivery_cep = NULL,
    notes = NULL
  WHERE id = v_order.id;

  UPDATE public.order_items
  SET notes = NULL
  WHERE order_id = v_order.id;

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
    'order.pii_anonymized',
    'order',
    v_order.id::text,
    jsonb_build_object('order_number', v_order.order_number)
  );

  RETURN jsonb_build_object(
    'order_id', v_order.id,
    'anonymized', true
  );
END;
$$;
