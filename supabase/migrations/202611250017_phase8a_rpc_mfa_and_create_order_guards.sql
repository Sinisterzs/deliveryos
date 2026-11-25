-- DeliveryOS — Fase 8A: Hardening de MFA em can_manage_tenant_catalog e Guards em create_order
-- Rollback:
--   Restaurar can_manage_tenant_catalog anterior e create_order da migration 202611250006
--   a partir de backups/deliveryos-demo-functions-pre-0017.sql.

CREATE OR REPLACE FUNCTION public.can_manage_tenant_catalog(p_tenant_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_superadmin_aal2()
    OR EXISTS (
      SELECT 1
      FROM public.tenant_members
      WHERE tenant_id = p_tenant_id
        AND user_id = auth.uid()
        AND is_active = true
        AND role IN ('owner', 'manager')
    );
$$;

REVOKE ALL ON FUNCTION public.can_manage_tenant_catalog(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_manage_tenant_catalog(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.create_order(p_payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_slug text := trim(COALESCE(p_payload ->> 'tenant_slug', ''));
  v_idempotency_key text := trim(COALESCE(p_payload ->> 'idempotency_key', ''));
  v_fulfillment_raw text := COALESCE(p_payload ->> 'fulfillment_type', '');
  v_payment_raw text := COALESCE(p_payload ->> 'payment_method', '');
  v_customer_name text := trim(COALESCE(p_payload ->> 'customer_name', ''));
  v_customer_phone text := trim(COALESCE(p_payload ->> 'customer_phone', ''));
  v_phone_digits text;
  v_items jsonb := p_payload -> 'items';

  v_tenant public.tenants%ROWTYPE;
  v_sub_status public.subscription_status;
  v_existing_order public.orders%ROWTYPE;

  v_recent_attempts integer := 0;
  v_item jsonb;
  v_item_kind text;
  v_quantity integer;
  v_product public.products%ROWTYPE;
  v_size public.pizza_sizes%ROWTYPE;
  v_flavor_ids uuid[];
  v_flavor_id uuid;
  v_flavor public.pizza_flavors%ROWTYPE;
  v_flavor_names text[];
  v_flavor_prices integer[];
  v_flavor_price integer;
  v_fp_row public.flavor_prices%ROWTYPE;
  v_crust public.crusts%ROWTYPE;
  v_crust_id uuid;
  v_crust_price integer := 0;
  v_crust_name text := NULL;
  v_extra_id uuid;
  v_extra public.extras%ROWTYPE;
  v_extra_names text[];
  v_extras_total integer := 0;
  v_base_pizza_price integer := 0;
  v_unit_price_cents integer := 0;
  v_item_total_cents integer := 0;
  v_item_name text;
  v_item_description text;
  v_subtotal_cents integer := 0;

  v_zone_id uuid;
  v_zone public.delivery_zones%ROWTYPE;
  v_delivery_fee_cents integer := 0;

  v_coupon_code text := upper(trim(COALESCE(p_payload ->> 'coupon_code', '')));
  v_coupon public.coupons%ROWTYPE;
  v_coupon_id uuid := NULL;
  v_discount_cents integer := 0;

  v_change_for_cents integer := NULL;
  v_total_cents integer := 0;
  v_order_number integer := 0;
  v_order_id uuid;
  v_tracking_token text;

  v_prepared_items jsonb := '[]'::jsonb;
BEGIN
  IF v_slug = '' THEN
    RAISE EXCEPTION 'TENANT_NOT_FOUND';
  END IF;

  IF length(v_idempotency_key) < 8 THEN
    RAISE EXCEPTION 'INVALID_IDEMPOTENCY_KEY';
  END IF;

  IF v_fulfillment_raw NOT IN ('delivery', 'pickup') THEN
    RAISE EXCEPTION 'INVALID_FULFILLMENT_TYPE';
  END IF;

  IF v_payment_raw NOT IN ('cash', 'card_on_delivery', 'pix_on_delivery') THEN
    RAISE EXCEPTION 'INVALID_PAYMENT_METHOD';
  END IF;

  IF length(v_customer_name) < 2 THEN
    RAISE EXCEPTION 'INVALID_CUSTOMER_NAME';
  END IF;

  v_phone_digits := regexp_replace(v_customer_phone, '\D', '', 'g');
  IF length(v_phone_digits) < 8 THEN
    RAISE EXCEPTION 'INVALID_CUSTOMER_PHONE';
  END IF;

  IF v_items IS NULL OR jsonb_typeof(v_items) <> 'array' OR jsonb_array_length(v_items) = 0 OR jsonb_array_length(v_items) > 50 THEN
    RAISE EXCEPTION 'EMPTY_ITEMS';
  END IF;

  IF (p_payload ? 'change_for_cents') AND (p_payload ->> 'change_for_cents') IS NOT NULL AND (p_payload ->> 'change_for_cents') <> '' THEN
    v_change_for_cents := (p_payload ->> 'change_for_cents')::integer;
    IF v_change_for_cents < 0 THEN
      RAISE EXCEPTION 'INVALID_CHANGE_AMOUNT';
    END IF;
  END IF;

  SELECT * INTO v_tenant
  FROM public.tenants
  WHERE slug = v_slug AND is_active = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'TENANT_NOT_FOUND';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(v_tenant.id::text || ':' || v_idempotency_key));

  SELECT * INTO v_existing_order
  FROM public.orders
  WHERE tenant_id = v_tenant.id
    AND idempotency_key = v_idempotency_key;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'order_id', v_existing_order.id,
      'order_number', v_existing_order.order_number,
      'tracking_token', v_existing_order.tracking_token,
      'status', v_existing_order.status,
      'subtotal_cents', v_existing_order.subtotal_cents,
      'discount_cents', v_existing_order.discount_cents,
      'delivery_fee_cents', v_existing_order.delivery_fee_cents,
      'total_cents', v_existing_order.total_cents,
      'idempotent_replay', true
    );
  END IF;

  SELECT status INTO v_sub_status
  FROM public.subscriptions
  WHERE tenant_id = v_tenant.id;

  IF v_sub_status IS NULL OR v_sub_status NOT IN ('trial', 'active') THEN
    RAISE EXCEPTION 'TENANT_SUSPENDED';
  END IF;

  IF NOT v_tenant.is_manually_open THEN
    RAISE EXCEPTION 'STORE_CLOSED';
  END IF;

  IF NOT public.is_tenant_within_business_hours(v_tenant.id) THEN
    RAISE EXCEPTION 'STORE_OUTSIDE_HOURS';
  END IF;

  IF NOT v_tenant.accepting_orders THEN
    RAISE EXCEPTION 'ORDERS_DISABLED';
  END IF;

  DELETE FROM public.order_rate_limits
  WHERE tenant_id = v_tenant.id
    AND created_at < now() - interval '10 minutes';

  SELECT count(*) INTO v_recent_attempts
  FROM public.order_rate_limits
  WHERE tenant_id = v_tenant.id
    AND rate_key = v_phone_digits
    AND created_at >= now() - interval '60 seconds';

  IF v_recent_attempts >= 10 THEN
    RAISE EXCEPTION 'RATE_LIMIT_EXCEEDED';
  END IF;

  INSERT INTO public.order_rate_limits (tenant_id, rate_key)
  VALUES (v_tenant.id, v_phone_digits);

  FOR v_item IN SELECT * FROM jsonb_array_elements(v_items)
  LOOP
    v_item_kind := COALESCE(v_item ->> 'kind', 'standard');

    IF (v_item ->> 'quantity') IS NULL OR (v_item ->> 'quantity') !~ '^\d+$' THEN
      RAISE EXCEPTION 'INVALID_QUANTITY';
    END IF;
    v_quantity := (v_item ->> 'quantity')::integer;
    IF v_quantity <= 0 OR v_quantity > 50 THEN
      RAISE EXCEPTION 'INVALID_QUANTITY';
    END IF;

    IF v_item_kind IN ('standard', 'combo') THEN
      SELECT * INTO v_product
      FROM public.products
      WHERE id = (v_item ->> 'product_id')::uuid;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'PRODUCT_UNAVAILABLE';
      END IF;

      IF v_product.tenant_id <> v_tenant.id THEN
        RAISE EXCEPTION 'CROSS_TENANT_REFERENCE';
      END IF;

      IF NOT v_product.is_available OR v_product.is_sold_out THEN
        RAISE EXCEPTION 'PRODUCT_UNAVAILABLE';
      END IF;

      v_unit_price_cents := v_product.starting_price_cents;
      v_item_total_cents := v_unit_price_cents * v_quantity;
      v_subtotal_cents := v_subtotal_cents + v_item_total_cents;

      v_prepared_items := v_prepared_items || jsonb_build_object(
        'product_id', v_product.id,
        'item_name', v_product.name,
        'item_description', v_product.description,
        'quantity', v_quantity,
        'unit_price_cents', v_unit_price_cents,
        'total_price_cents', v_item_total_cents,
        'pricing_rule_snapshot', NULL,
        'customization_snapshot', '{}'::jsonb,
        'notes', NULLIF(trim(COALESCE(v_item ->> 'notes', '')), '')
      );

    ELSIF v_item_kind = 'pizza' THEN
      SELECT * INTO v_size
      FROM public.pizza_sizes
      WHERE id = (v_item ->> 'size_id')::uuid;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'INVALID_PIZZA_SIZE';
      END IF;

      IF v_size.tenant_id <> v_tenant.id THEN
        RAISE EXCEPTION 'CROSS_TENANT_REFERENCE';
      END IF;

      IF NOT v_size.is_available THEN
        RAISE EXCEPTION 'PRODUCT_UNAVAILABLE';
      END IF;

      IF (v_item -> 'flavor_ids') IS NULL OR jsonb_typeof(v_item -> 'flavor_ids') <> 'array' THEN
        RAISE EXCEPTION 'INVALID_FLAVORS';
      END IF;

      SELECT ARRAY(
        SELECT DISTINCT (elem #>> '{}')::uuid
        FROM jsonb_array_elements(v_item -> 'flavor_ids') AS elem
      ) INTO v_flavor_ids;

      IF array_length(v_flavor_ids, 1) IS NULL OR array_length(v_flavor_ids, 1) < 1 THEN
        RAISE EXCEPTION 'INVALID_FLAVORS';
      END IF;

      IF array_length(v_flavor_ids, 1) > v_size.max_flavors THEN
        RAISE EXCEPTION 'FLAVOR_LIMIT_EXCEEDED';
      END IF;

      v_flavor_names := ARRAY[]::text[];
      v_flavor_prices := ARRAY[]::integer[];

      FOREACH v_flavor_id IN ARRAY v_flavor_ids
      LOOP
        SELECT * INTO v_flavor
        FROM public.pizza_flavors
        WHERE id = v_flavor_id;

        IF NOT FOUND THEN
          RAISE EXCEPTION 'PRODUCT_UNAVAILABLE';
        END IF;

        IF v_flavor.tenant_id <> v_tenant.id THEN
          RAISE EXCEPTION 'CROSS_TENANT_REFERENCE';
        END IF;

        IF NOT v_flavor.is_available THEN
          RAISE EXCEPTION 'PRODUCT_UNAVAILABLE';
        END IF;

        SELECT * INTO v_fp_row
        FROM public.flavor_prices
        WHERE flavor_id = v_flavor.id
          AND size_id = v_size.id;

        IF FOUND THEN
          IF NOT v_fp_row.is_available THEN
            RAISE EXCEPTION 'PRODUCT_UNAVAILABLE';
          END IF;
          v_flavor_price := v_fp_row.price_cents;
        ELSE
          v_flavor_price := v_size.starting_price_cents;
        END IF;

        v_flavor_names := array_append(v_flavor_names, v_flavor.name);
        v_flavor_prices := array_append(v_flavor_prices, v_flavor_price);
      END LOOP;

      IF v_tenant.pizza_pricing_rule = 'highest_flavor' THEN
        SELECT MAX(p) INTO v_base_pizza_price FROM unnest(v_flavor_prices) AS p;
      ELSE
        SELECT ROUND(AVG(p))::integer INTO v_base_pizza_price FROM unnest(v_flavor_prices) AS p;
      END IF;

      v_crust_price := 0;
      v_crust_name := NULL;
      IF NULLIF(COALESCE(v_item ->> 'crust_id', ''), '') IS NOT NULL THEN
        v_crust_id := (v_item ->> 'crust_id')::uuid;
        SELECT * INTO v_crust
        FROM public.crusts
        WHERE id = v_crust_id;

        IF NOT FOUND OR NOT v_crust.is_available THEN
          RAISE EXCEPTION 'PRODUCT_UNAVAILABLE';
        END IF;
        IF v_crust.tenant_id <> v_tenant.id THEN
          RAISE EXCEPTION 'CROSS_TENANT_REFERENCE';
        END IF;
        v_crust_price := v_crust.price_cents;
        v_crust_name := v_crust.name;
      END IF;

      v_extras_total := 0;
      v_extra_names := ARRAY[]::text[];
      IF (v_item -> 'extra_ids') IS NOT NULL AND jsonb_typeof(v_item -> 'extra_ids') = 'array' THEN
        FOR v_extra_id IN
          SELECT DISTINCT (elem #>> '{}')::uuid
          FROM jsonb_array_elements(v_item -> 'extra_ids') AS elem
        LOOP
          SELECT * INTO v_extra
          FROM public.extras
          WHERE id = v_extra_id;

          IF NOT FOUND OR NOT v_extra.is_available THEN
            RAISE EXCEPTION 'PRODUCT_UNAVAILABLE';
          END IF;
          IF v_extra.tenant_id <> v_tenant.id THEN
            RAISE EXCEPTION 'CROSS_TENANT_REFERENCE';
          END IF;
          v_extras_total := v_extras_total + v_extra.price_cents;
          v_extra_names := array_append(v_extra_names, v_extra.name);
        END LOOP;
      END IF;

      v_unit_price_cents := v_base_pizza_price + v_crust_price + v_extras_total;
      v_item_total_cents := v_unit_price_cents * v_quantity;
      v_subtotal_cents := v_subtotal_cents + v_item_total_cents;

      v_item_name := format('Pizza %s (%s)', v_size.name, array_to_string(v_flavor_names, ' / '));
      v_item_description := format('%s cm, %s fatias', v_size.diameter_cm, v_size.slices);

      v_prepared_items := v_prepared_items || jsonb_build_object(
        'product_id', NULL,
        'item_name', v_item_name,
        'item_description', v_item_description,
        'quantity', v_quantity,
        'unit_price_cents', v_unit_price_cents,
        'total_price_cents', v_item_total_cents,
        'pricing_rule_snapshot', v_tenant.pizza_pricing_rule,
        'customization_snapshot', jsonb_build_object(
          'sizeName', format('%s (%s cm, %s fatias)', v_size.name, v_size.diameter_cm, v_size.slices),
          'flavors', to_jsonb(v_flavor_names),
          'crustName', v_crust_name,
          'extras', to_jsonb(v_extra_names)
        ),
        'notes', NULLIF(trim(COALESCE(v_item ->> 'notes', '')), '')
      );
    ELSE
      RAISE EXCEPTION 'INVALID_ITEM_KIND';
    END IF;
  END LOOP;

  IF v_fulfillment_raw = 'delivery' THEN
    IF NULLIF(trim(COALESCE(p_payload ->> 'delivery_street', '')), '') IS NULL
       OR NULLIF(trim(COALESCE(p_payload ->> 'delivery_number', '')), '') IS NULL
       OR NULLIF(COALESCE(p_payload ->> 'delivery_zone_id', ''), '') IS NULL THEN
      RAISE EXCEPTION 'INVALID_DELIVERY_ADDRESS';
    END IF;

    v_zone_id := (p_payload ->> 'delivery_zone_id')::uuid;
    SELECT * INTO v_zone
    FROM public.delivery_zones
    WHERE id = v_zone_id;

    IF NOT FOUND OR NOT v_zone.is_active THEN
      RAISE EXCEPTION 'INVALID_DELIVERY_ZONE';
    END IF;

    IF v_zone.tenant_id <> v_tenant.id THEN
      RAISE EXCEPTION 'CROSS_TENANT_REFERENCE';
    END IF;

    IF v_subtotal_cents < v_zone.min_order_cents THEN
      RAISE EXCEPTION 'MIN_ORDER_NOT_MET';
    END IF;

    v_delivery_fee_cents := v_zone.fee_cents;
  ELSE
    v_delivery_fee_cents := 0;
  END IF;

  IF v_coupon_code <> '' THEN
    SELECT * INTO v_coupon
    FROM public.coupons
    WHERE tenant_id = v_tenant.id
      AND upper(code) = v_coupon_code
      AND is_active = true
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'INVALID_COUPON';
    END IF;

    IF (v_coupon.starts_at IS NOT NULL AND now() < v_coupon.starts_at)
       OR (v_coupon.expires_at IS NOT NULL AND now() > v_coupon.expires_at)
       OR (v_coupon.max_uses IS NOT NULL AND v_coupon.used_count >= v_coupon.max_uses)
       OR (v_subtotal_cents < v_coupon.min_order_cents) THEN
      RAISE EXCEPTION 'INVALID_COUPON';
    END IF;

    IF v_coupon.discount_type = 'percentage' THEN
      v_discount_cents := LEAST(
        v_subtotal_cents,
        ROUND((v_subtotal_cents::numeric * v_coupon.discount_value::numeric) / 100.0)::integer
      );
    ELSE
      v_discount_cents := LEAST(v_subtotal_cents, v_coupon.discount_value);
    END IF;

    v_coupon_id := v_coupon.id;
    UPDATE public.coupons
    SET used_count = used_count + 1
    WHERE id = v_coupon.id;
  END IF;

  v_total_cents := GREATEST(0, v_subtotal_cents - v_discount_cents + v_delivery_fee_cents);

  INSERT INTO public.tenant_order_counters (tenant_id, last_number)
  VALUES (v_tenant.id, 1)
  ON CONFLICT (tenant_id) DO UPDATE
    SET last_number = public.tenant_order_counters.last_number + 1
  RETURNING last_number INTO v_order_number;

  INSERT INTO public.orders (
    tenant_id, order_number, idempotency_key, customer_name, customer_phone,
    fulfillment_type, delivery_cep, delivery_street, delivery_number,
    delivery_neighborhood, delivery_complement, delivery_reference,
    delivery_zone_id, payment_method, change_for_cents, notes, coupon_id,
    subtotal_cents, discount_cents, delivery_fee_cents, total_cents, status
  ) VALUES (
    v_tenant.id, v_order_number, v_idempotency_key, v_customer_name, v_customer_phone,
    v_fulfillment_raw::public.fulfillment_type,
    NULLIF(trim(COALESCE(p_payload ->> 'delivery_cep', '')), ''),
    NULLIF(trim(COALESCE(p_payload ->> 'delivery_street', '')), ''),
    NULLIF(trim(COALESCE(p_payload ->> 'delivery_number', '')), ''),
    CASE WHEN v_fulfillment_raw = 'delivery' THEN v_zone.neighborhood ELSE NULL END,
    NULLIF(trim(COALESCE(p_payload ->> 'delivery_complement', '')), ''),
    NULLIF(trim(COALESCE(p_payload ->> 'delivery_reference', '')), ''),
    CASE WHEN v_fulfillment_raw = 'delivery' THEN v_zone.id ELSE NULL END,
    v_payment_raw::public.payment_method,
    v_change_for_cents,
    NULLIF(trim(COALESCE(p_payload ->> 'notes', '')), ''),
    v_coupon_id,
    v_subtotal_cents, v_discount_cents, v_delivery_fee_cents, v_total_cents,
    'pending_confirmation'
  )
  RETURNING id, tracking_token INTO v_order_id, v_tracking_token;

  INSERT INTO public.order_items (
    tenant_id, order_id, product_id, item_name, item_description,
    quantity, unit_price_cents, total_price_cents, pricing_rule_snapshot,
    customization_snapshot, notes
  )
  SELECT
    v_tenant.id, v_order_id, NULLIF(elem ->> 'product_id', '')::uuid,
    elem ->> 'item_name', COALESCE(elem ->> 'item_description', ''),
    (elem ->> 'quantity')::integer, (elem ->> 'unit_price_cents')::integer,
    (elem ->> 'total_price_cents')::integer,
    NULLIF(elem ->> 'pricing_rule_snapshot', '')::public.pizza_pricing_rule,
    COALESCE(elem -> 'customization_snapshot', '{}'::jsonb),
    NULLIF(elem ->> 'notes', '')
  FROM jsonb_array_elements(v_prepared_items) AS elem;

  INSERT INTO public.order_status_history (
    tenant_id, order_id, from_status, to_status, note
  ) VALUES (
    v_tenant.id, v_order_id, NULL, 'pending_confirmation', 'Pedido recebido pelo estabelecimento.'
  );

  RETURN jsonb_build_object(
    'order_id', v_order_id,
    'order_number', v_order_number,
    'tracking_token', v_tracking_token,
    'status', 'pending_confirmation',
    'subtotal_cents', v_subtotal_cents,
    'discount_cents', v_discount_cents,
    'delivery_fee_cents', v_delivery_fee_cents,
    'total_cents', v_total_cents,
    'idempotent_replay', false
  );
END;
$$;
