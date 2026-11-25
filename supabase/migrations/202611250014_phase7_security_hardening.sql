-- DeliveryOS — Fase 7: Hardening de Segurança, Índices de Performance e Anonimização LGPD

-- 1. Restringir assert_superadmin_privileged exclusivamente a authenticated
REVOKE ALL ON FUNCTION public.assert_superadmin_privileged(boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.assert_superadmin_privileged(boolean) TO authenticated;

-- 2. Índices de performance para consultas operacionais e rastreamento
CREATE INDEX IF NOT EXISTS idx_orders_tenant_status_created
  ON public.orders(tenant_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_tracking_token
  ON public.orders(tracking_token);

CREATE INDEX IF NOT EXISTS idx_audit_logs_tenant_created
  ON public.audit_logs(tenant_id, created_at DESC);

-- 3. Função LGPD de anonimização de PII de pedidos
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

  IF NOT (
    public.is_tenant_member(v_order.tenant_id, ARRAY['owner']::public.tenant_role[])
    OR public.is_superadmin()
  ) THEN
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

REVOKE ALL ON FUNCTION public.anonymize_order_pii(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.anonymize_order_pii(uuid) TO authenticated;
