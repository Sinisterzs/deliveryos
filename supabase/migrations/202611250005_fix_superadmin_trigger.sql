-- DeliveryOS — Fase 3: Corrige prevent_superadmin_escalation para verificar role JWT em vez de current_user (SECURITY DEFINER)

CREATE OR REPLACE FUNCTION public.prevent_superadmin_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.is_superadmin IS DISTINCT FROM OLD.is_superadmin THEN
    IF COALESCE(current_setting('request.jwt.claim.role', true), '') <> 'service_role' THEN
      RAISE EXCEPTION 'Alteração de is_superadmin não permitida pelo cliente.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
