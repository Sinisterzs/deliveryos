-- DeliveryOS — Fase 8A (PROPOSTA — não aplicada remotamente sem autorização)
-- Objetivo:
--   1. Atomicidade e validação server-side para matriz flavor_prices e business_hours.
--   2. Função is_tenant_within_business_hours com suporte a virada de meia-noite em America/Sao_Paulo.
--   3. Endurecimento de create_order contra produtos esgotados (is_sold_out) e pedidos fora do horário.
--
-- Rollback seguro:
--   DROP FUNCTION IF EXISTS public.admin_upsert_flavor_prices(uuid, jsonb);
--   DROP FUNCTION IF EXISTS public.admin_save_business_hours(uuid, jsonb);
--   DROP FUNCTION IF EXISTS public.is_tenant_within_business_hours(uuid, timestamptz);
--   (e restaurar create_order da migration 202611250006 caso necessário)

CREATE OR REPLACE FUNCTION public.is_tenant_within_business_hours(
  p_tenant_id uuid,
  p_at timestamptz DEFAULT now()
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_local_ts timestamp;
  v_today integer;
  v_yesterday integer;
  v_now_time time;
  v_has_any boolean;
  v_today_row public.business_hours%ROWTYPE;
  v_yesterday_row public.business_hours%ROWTYPE;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.business_hours WHERE tenant_id = p_tenant_id
  ) INTO v_has_any;

  -- Compatibilidade retroativa: se não houver horários cadastrados, não bloqueia.
  IF NOT v_has_any THEN
    RETURN true;
  END IF;

  v_local_ts := p_at AT TIME ZONE 'America/Sao_Paulo';
  v_today := EXTRACT(DOW FROM v_local_ts)::integer;
  v_yesterday := (v_today + 6) % 7;
  v_now_time := v_local_ts::time;

  SELECT * INTO v_today_row
  FROM public.business_hours
  WHERE tenant_id = p_tenant_id AND day_of_week = v_today;

  IF FOUND AND NOT v_today_row.is_closed THEN
    IF v_today_row.opens_at < v_today_row.closes_at THEN
      IF v_now_time >= v_today_row.opens_at AND v_now_time <= v_today_row.closes_at THEN
        RETURN true;
      END IF;
    ELSIF v_today_row.opens_at > v_today_row.closes_at THEN
      IF v_now_time >= v_today_row.opens_at THEN
        RETURN true;
      END IF;
    END IF;
  END IF;

  SELECT * INTO v_yesterday_row
  FROM public.business_hours
  WHERE tenant_id = p_tenant_id AND day_of_week = v_yesterday;

  IF FOUND AND NOT v_yesterday_row.is_closed AND v_yesterday_row.opens_at > v_yesterday_row.closes_at THEN
    IF v_now_time <= v_yesterday_row.closes_at THEN
      RETURN true;
    END IF;
  END IF;

  RETURN false;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_upsert_flavor_prices(
  p_tenant_id uuid,
  p_entries jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_entry jsonb;
  v_flavor_id uuid;
  v_size_id uuid;
  v_price_cents integer;
  v_is_available boolean;
  v_count integer := 0;
BEGIN
  IF NOT public.can_manage_tenant_catalog(p_tenant_id) THEN
    RAISE EXCEPTION 'FORBIDDEN_CATALOG_MANAGEMENT';
  END IF;

  IF p_entries IS NULL OR jsonb_typeof(p_entries) <> 'array' THEN
    RAISE EXCEPTION 'INVALID_ENTRIES_PAYLOAD';
  END IF;

  FOR v_entry IN SELECT * FROM jsonb_array_elements(p_entries)
  LOOP
    v_flavor_id := (v_entry ->> 'flavor_id')::uuid;
    v_size_id := (v_entry ->> 'size_id')::uuid;
    v_price_cents := (v_entry ->> 'price_cents')::integer;
    v_is_available := COALESCE((v_entry ->> 'is_available')::boolean, true);

    IF v_price_cents IS NULL OR v_price_cents < 0 THEN
      RAISE EXCEPTION 'INVALID_PRICE_CENTS';
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM public.pizza_flavors
      WHERE id = v_flavor_id AND tenant_id = p_tenant_id
    ) THEN
      RAISE EXCEPTION 'CROSS_TENANT_OR_MISSING_FLAVOR';
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM public.pizza_sizes
      WHERE id = v_size_id AND tenant_id = p_tenant_id
    ) THEN
      RAISE EXCEPTION 'CROSS_TENANT_OR_MISSING_SIZE';
    END IF;

    INSERT INTO public.flavor_prices (tenant_id, flavor_id, size_id, price_cents, is_available)
    VALUES (p_tenant_id, v_flavor_id, v_size_id, v_price_cents, v_is_available)
    ON CONFLICT (flavor_id, size_id) DO UPDATE
      SET price_cents = EXCLUDED.price_cents,
          is_available = EXCLUDED.is_available,
          updated_at = now();

    v_count := v_count + 1;
  END LOOP;

  RETURN jsonb_build_object('updated_count', v_count);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_save_business_hours(
  p_tenant_id uuid,
  p_hours jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row jsonb;
  v_day integer;
  v_opens time;
  v_closes time;
  v_closed boolean;
  v_count integer := 0;
BEGIN
  IF NOT public.can_manage_tenant_catalog(p_tenant_id) THEN
    RAISE EXCEPTION 'FORBIDDEN_CATALOG_MANAGEMENT';
  END IF;

  IF p_hours IS NULL OR jsonb_typeof(p_hours) <> 'array' THEN
    RAISE EXCEPTION 'INVALID_HOURS_PAYLOAD';
  END IF;

  FOR v_row IN SELECT * FROM jsonb_array_elements(p_hours)
  LOOP
    v_day := (v_row ->> 'day_of_week')::integer;
    v_opens := (v_row ->> 'opens_at')::time;
    v_closes := (v_row ->> 'closes_at')::time;
    v_closed := COALESCE((v_row ->> 'is_closed')::boolean, false);

    IF v_day IS NULL OR v_day < 0 OR v_day > 6 THEN
      RAISE EXCEPTION 'INVALID_DAY_OF_WEEK';
    END IF;

    IF NOT v_closed AND v_opens = v_closes THEN
      RAISE EXCEPTION 'INVALID_HOURS_INTERVAL';
    END IF;

    INSERT INTO public.business_hours (tenant_id, day_of_week, opens_at, closes_at, is_closed)
    VALUES (p_tenant_id, v_day, v_opens, v_closes, v_closed)
    ON CONFLICT (tenant_id, day_of_week) DO UPDATE
      SET opens_at = EXCLUDED.opens_at,
          closes_at = EXCLUDED.closes_at,
          is_closed = EXCLUDED.is_closed,
          updated_at = now();

    v_count := v_count + 1;
  END LOOP;

  RETURN jsonb_build_object('updated_count', v_count);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_upsert_flavor_prices(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_upsert_flavor_prices(uuid, jsonb) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_save_business_hours(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_save_business_hours(uuid, jsonb) TO authenticated;
