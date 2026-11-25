-- DeliveryOS — Fase 5: Usa auth.role() em prevent_tenant_platform_bypass para compatibilidade com PostgREST

CREATE OR REPLACE FUNCTION public.prevent_tenant_platform_bypass()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF (NEW.accepting_orders IS DISTINCT FROM OLD.accepting_orders)
     OR (NEW.is_active IS DISTINCT FROM OLD.is_active) THEN
    IF COALESCE(auth.role(), '') <> 'service_role'
       AND NOT public.is_superadmin() THEN
      RAISE EXCEPTION 'PLATFORM_LOCK_BYPASS_DENIED';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
