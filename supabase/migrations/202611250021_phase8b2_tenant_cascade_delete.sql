-- DeliveryOS — Fase 8B.2: exclusão de estabelecimento com proprietário
--
-- Justificativa:
--   protect_last_active_owner (0018) também disparava na exclusão em cascata do
--   próprio tenant, tornando impossível apagar um estabelecimento com proprietário
--   (inclusive os descartáveis dos testes de integração).
--
-- Impacto:
--   A única mudança em relação à 0018 é liberar o DELETE do vínculo quando o tenant
--   já não existe (cascata). Remover ou rebaixar o último proprietário de um tenant
--   existente, inclusive pela exclusão do usuário, continua bloqueado.
--
-- Rollback:
--   Reexecutar a definição de protect_last_active_owner da 0018.

CREATE OR REPLACE FUNCTION public.protect_last_active_owner()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_remaining_owners integer := 0;
BEGIN
  -- Cascata da exclusão do tenant: não sobra estabelecimento para proteger.
  IF TG_OP = 'DELETE'
     AND NOT EXISTS (SELECT 1 FROM public.tenants WHERE id = OLD.tenant_id) THEN
    RETURN OLD;
  END IF;

  IF OLD.role = 'owner' AND OLD.is_active = true THEN
    IF TG_OP = 'DELETE' OR NEW.role <> 'owner' OR NEW.is_active = false THEN
      -- Serializar alterações de proprietários do mesmo tenant para evitar deadlocks
      PERFORM pg_advisory_xact_lock(hashtext('tenant_owners:' || OLD.tenant_id::text));

      SELECT count(*)
      INTO v_remaining_owners
      FROM public.tenant_members
      WHERE tenant_id = OLD.tenant_id
        AND role = 'owner'
        AND is_active = true
        AND id <> OLD.id;

      IF v_remaining_owners = 0 THEN
        RAISE EXCEPTION 'LAST_OWNER_PROTECTED';
      END IF;
    END IF;
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;
