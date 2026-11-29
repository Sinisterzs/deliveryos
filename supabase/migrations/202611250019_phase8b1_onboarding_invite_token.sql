-- DeliveryOS — Fase 8B.1: link de convite no onboarding do SuperAdmin
--
-- Problema:
--   A 0018 passou a armazenar apenas o hash do token (trigger
--   trg_tenant_invites_hash_legacy zera invite_token no INSERT). A função
--   superadmin_onboard_tenant (0011) ainda lia o token com RETURNING invite_token
--   e passou a devolver NULL: o proprietário ficava sem link de convite.
--
-- Correção:
--   Redefine somente superadmin_onboard_tenant. As mudanças em relação à 0011 são
--   o bloco "Convite seguro do proprietário" e a conversão para time de opens_at e
--   closes_at quando business_hours vem no payload (antes o INSERT falhava).
--   Assinatura, SECURITY DEFINER, exigência de MFA AAL2 e auditoria sem token
--   permanecem iguais.
--
-- Convites já criados sem link (onboarding entre a 0018 e a 0019) não são
-- recuperáveis: gere um novo em Equipe com "substituir convite pendente".
--
-- Rollback: reaplicar a definição da função presente na 0011.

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
        COALESCE(v_hour ->> 'opens_at', '18:00')::time,
        COALESCE(v_hour ->> 'closes_at', '23:00')::time,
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
    -- Desde a 0018 o banco guarda somente o hash. O token em claro nasce aqui
    -- e existe apenas no retorno desta RPC.
    v_invite_token := encode(extensions.gen_random_bytes(32), 'hex');
    INSERT INTO public.tenant_invites (tenant_id, email, role, invited_by, invite_token_hash)
    VALUES (
      v_tenant_id,
      v_owner_email,
      'owner',
      auth.uid(),
      encode(extensions.digest(v_invite_token, 'sha256'), 'hex')
    );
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

REVOKE ALL ON FUNCTION public.superadmin_onboard_tenant(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.superadmin_onboard_tenant(jsonb) TO authenticated;
