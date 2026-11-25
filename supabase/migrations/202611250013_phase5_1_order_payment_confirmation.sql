-- DeliveryOS — Fase 5.1: Confirmação Explícita de Pagamento nos Pedidos

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS payment_confirmed_at timestamptz,
  ADD COLUMN IF NOT EXISTS payment_confirmed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL;

CREATE OR REPLACE FUNCTION public.confirm_order_payment(p_order_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_now timestamptz := now();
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

  IF v_order.status = 'cancelled' THEN
    RAISE EXCEPTION 'CANCELLED_ORDER_CANNOT_CONFIRM_PAYMENT';
  END IF;

  IF v_order.payment_confirmed_at IS NULL THEN
    UPDATE public.orders
    SET
      payment_confirmed_at = v_now,
      payment_confirmed_by = auth.uid()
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
      jsonb_build_object('total_cents', v_order.total_cents, 'payment_method', v_order.payment_method)
    );
  ELSE
    v_now := v_order.payment_confirmed_at;
  END IF;

  RETURN jsonb_build_object(
    'order_id', v_order.id,
    'payment_confirmed_at', v_now
  );
END;
$$;

REVOKE ALL ON FUNCTION public.confirm_order_payment(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.confirm_order_payment(uuid) TO authenticated;
