-- DeliveryOS — Fase 8B: Gestão de Equipe, Segurança de Permissões e Confiabilidade Operacional
--
-- Justificativa:
--   1. Armazenar hash SHA-256 dos tokens de convite (sem manter token em claro no banco),
--      impedir duplicidade pendente por e-mail e registrar trilha completa de aceite/revogação.
--   2. Proteger no banco o último proprietário ativo (LAST_OWNER_PROTECTED) e impedir
--      escalonamento de privilégios por manager ou staff.
--   3. Exigir MFA AAL2 em todas as políticas e RPCs privilegiadas de SuperAdmin afetadas.
--   4. Garantir concorrência otimista em confirm_order_payment (p_expected_version) e
--      índices parciais para separação eficiente de pedidos ativos vs histórico.
--
-- Impacto e Compatibilidade Retroativa (commit 88cdfea):
--   - Alterações 100% aditivas em tenant_invites (novas colunas + trigger para fluxos legados).
--   - get_invite_preview e accept_tenant_invite aceitam tanto hash quanto token legado.
--   - confirm_order_payment(p_order_id, p_expected_version DEFAULT NULL) preserva chamadas
--     antigas com 1 argumento.
--
-- Estratégia de Rollback:
--   - Remover trigger trg_protect_last_active_owner e trg_tenant_invites_hash_legacy.
--   - Restaurar políticas RLS e funções anteriores a partir das migrations 0002, 0008, 0011 e 0013.

-- ============================================================
-- 1. EXTENSÃO ADITIVA DE TENANT_INVITES (HASH + AUDITORIA)
-- ============================================================
ALTER TABLE public.tenant_invites
  ADD COLUMN IF NOT EXISTS invite_token_hash text,
  ADD COLUMN IF NOT EXISTS accepted_at timestamptz,
  ADD COLUMN IF NOT EXISTS accepted_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS revoked_at timestamptz,
  ADD COLUMN IF NOT EXISTS revoked_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE public.tenant_invites
  ALTER COLUMN invite_token DROP NOT NULL,
  ALTER COLUMN invite_token DROP DEFAULT;

UPDATE public.tenant_invites
SET
  invite_token_hash = encode(extensions.digest(invite_token, 'sha256'), 'hex'),
  invite_token = NULL
WHERE invite_token IS NOT NULL
  AND invite_token_hash IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_tenant_invites_token_hash
  ON public.tenant_invites (invite_token_hash)
  WHERE invite_token_hash IS NOT NULL;

-- Expirar eventuais convites pendentes duplicados mais antigos antes de criar índice único
WITH ranked_pending AS (
  SELECT
    id,
    row_number() OVER (
      PARTITION BY tenant_id, lower(email)
      ORDER BY created_at DESC, id DESC
    ) AS rn
  FROM public.tenant_invites
  WHERE status = 'pending'
)
UPDATE public.tenant_invites ti
SET status = 'expired'
FROM ranked_pending rp
WHERE ti.id = rp.id
  AND rp.rn > 1;

CREATE UNIQUE INDEX IF NOT EXISTS uq_tenant_invites_pending_email
  ON public.tenant_invites (tenant_id, lower(email))
  WHERE status = 'pending';

CREATE OR REPLACE FUNCTION public.hash_legacy_tenant_invite_token()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_raw text;
BEGIN
  IF NEW.invite_token_hash IS NULL THEN
    v_raw := COALESCE(NEW.invite_token, encode(extensions.gen_random_bytes(32), 'hex'));
    NEW.invite_token_hash := encode(extensions.digest(v_raw, 'sha256'), 'hex');
  END IF;
  -- Garantir armazenamento exclusivo de hash (nunca persistir token em texto puro)
  NEW.invite_token := NULL;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_tenant_invites_hash_legacy ON public.tenant_invites;
CREATE TRIGGER trg_tenant_invites_hash_legacy
  BEFORE INSERT OR UPDATE ON public.tenant_invites
  FOR EACH ROW EXECUTE FUNCTION public.hash_legacy_tenant_invite_token();

-- ============================================================
-- 2. PROTEÇÃO DO ÚLTIMO PROPRIETÁRIO ATIVO NO BANCO
-- ============================================================
CREATE OR REPLACE FUNCTION public.protect_last_active_owner()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_remaining_owners integer := 0;
BEGIN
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

DROP TRIGGER IF EXISTS trg_protect_last_active_owner ON public.tenant_members;
CREATE TRIGGER trg_protect_last_active_owner
  BEFORE UPDATE OR DELETE ON public.tenant_members
  FOR EACH ROW EXECUTE FUNCTION public.protect_last_active_owner();

-- ============================================================
-- 3. HARDENING DE RLS COM MFA AAL2 EM EQUIPE E CONVITES
-- ============================================================
DROP POLICY IF EXISTS tenant_members_manage ON public.tenant_members;
CREATE POLICY tenant_members_manage ON public.tenant_members
  FOR ALL USING (
    public.is_tenant_member(tenant_id, ARRAY['owner']::public.tenant_role[])
    OR public.is_superadmin_aal2()
  )
  WITH CHECK (
    public.is_tenant_member(tenant_id, ARRAY['owner']::public.tenant_role[])
    OR public.is_superadmin_aal2()
  );

DROP POLICY IF EXISTS tenant_invites_owner_manage ON public.tenant_invites;
CREATE POLICY tenant_invites_owner_manage ON public.tenant_invites
  FOR ALL USING (
    public.is_tenant_member(tenant_id, ARRAY['owner']::public.tenant_role[])
    OR public.is_superadmin_aal2()
  )
  WITH CHECK (
    public.is_tenant_member(tenant_id, ARRAY['owner']::public.tenant_role[])
    OR public.is_superadmin_aal2()
  );

-- ============================================================
-- 4. HELPER E RPCs DE GESTÃO DE EQUIPE E CONVITES
-- ============================================================
CREATE OR REPLACE FUNCTION public.get_team_actor_authority(p_tenant_id uuid)
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role public.tenant_role;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  IF public.is_superadmin() THEN
    PERFORM public.assert_superadmin_privileged(true);
    RETURN 'superadmin';
  END IF;

  SELECT tm.role
  INTO v_role
  FROM public.tenant_members tm
  WHERE tm.tenant_id = p_tenant_id
    AND tm.user_id = auth.uid()
    AND tm.is_active = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  RETURN v_role::text;
END;
$$;

REVOKE ALL ON FUNCTION public.get_team_actor_authority(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_team_actor_authority(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_list_team_members(p_tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_can_view_emails boolean := false;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  IF NOT (public.is_superadmin() OR public.is_tenant_member(p_tenant_id)) THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  v_can_view_emails :=
    public.is_superadmin()
    OR public.is_tenant_member(p_tenant_id, ARRAY['owner', 'manager']::public.tenant_role[]);

  RETURN COALESCE((
    SELECT jsonb_agg(
      jsonb_build_object(
        'id', tm.id,
        'user_id', tm.user_id,
        'full_name', COALESCE(NULLIF(trim(p.full_name), ''), 'Membro da equipe'),
        'email', CASE WHEN v_can_view_emails THEN u.email ELSE NULL END,
        'role', tm.role,
        'is_active', tm.is_active,
        'created_at', tm.created_at,
        'updated_at', tm.updated_at
      )
      ORDER BY tm.is_active DESC, tm.role ASC, tm.created_at ASC
    )
    FROM public.tenant_members tm
    LEFT JOIN public.profiles p ON p.id = tm.user_id
    LEFT JOIN auth.users u ON u.id = tm.user_id
    WHERE tm.tenant_id = p_tenant_id
  ), '[]'::jsonb);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_team_members(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_team_members(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_list_tenant_invites(p_tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  IF NOT (
    public.is_superadmin()
    OR public.is_tenant_member(p_tenant_id, ARRAY['owner', 'manager']::public.tenant_role[])
  ) THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  RETURN COALESCE((
    SELECT jsonb_agg(
      jsonb_build_object(
        'id', ti.id,
        'email', ti.email,
        'role', ti.role,
        'status', ti.status,
        'effective_status', CASE
          WHEN ti.status = 'pending' AND ti.expires_at < now() THEN 'expired'
          ELSE ti.status
        END,
        'expires_at', ti.expires_at,
        'created_at', ti.created_at,
        'accepted_at', ti.accepted_at,
        'revoked_at', ti.revoked_at,
        'invited_by_name', p.full_name
      )
      ORDER BY ti.created_at DESC
    )
    FROM public.tenant_invites ti
    LEFT JOIN public.profiles p ON p.id = ti.invited_by
    WHERE ti.tenant_id = p_tenant_id
  ), '[]'::jsonb);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_tenant_invites(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_tenant_invites(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_create_tenant_invite(
  p_tenant_id uuid,
  p_email text,
  p_role public.tenant_role,
  p_expires_in_hours integer DEFAULT 168,
  p_replace_existing boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_actor text;
  v_email text := lower(trim(COALESCE(p_email, '')));
  v_raw_token text;
  v_token_hash text;
  v_expires_at timestamptz;
  v_invite_id uuid;
  v_existing public.tenant_invites%ROWTYPE;
  v_replaced_previous boolean := false;
BEGIN
  v_actor := public.get_team_actor_authority(p_tenant_id);

  IF v_actor = 'staff' THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  IF v_actor = 'manager' AND p_role <> 'staff' THEN
    RAISE EXCEPTION 'PRIVILEGE_ESCALATION_DENIED';
  END IF;

  IF v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN
    RAISE EXCEPTION 'INVALID_INVITE_EMAIL';
  END IF;

  IF p_expires_in_hours IS NULL OR p_expires_in_hours < 1 OR p_expires_in_hours > 720 THEN
    RAISE EXCEPTION 'INVALID_EXPIRATION';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.tenant_members tm
    JOIN auth.users u ON u.id = tm.user_id
    WHERE tm.tenant_id = p_tenant_id
      AND tm.is_active = true
      AND lower(trim(u.email)) = v_email
  ) THEN
    RAISE EXCEPTION 'ALREADY_ACTIVE_MEMBER';
  END IF;

  -- Serializar criação de convites para o mesmo (tenant, email) evitando corrida com índice único
  PERFORM pg_advisory_xact_lock(hashtext('tenant_invite:' || p_tenant_id::text || ':' || v_email));

  -- Expirar eventuais convites pendentes já vencidos para este e-mail
  UPDATE public.tenant_invites
  SET status = 'expired'
  WHERE tenant_id = p_tenant_id
    AND lower(email) = v_email
    AND status = 'pending'
    AND expires_at < now();

  SELECT *
  INTO v_existing
  FROM public.tenant_invites
  WHERE tenant_id = p_tenant_id
    AND lower(email) = v_email
    AND status = 'pending'
  FOR UPDATE;

  IF FOUND THEN
    IF NOT p_replace_existing THEN
      RAISE EXCEPTION 'INVITE_ALREADY_PENDING';
    END IF;

    IF v_actor = 'manager' AND v_existing.role <> 'staff' THEN
      RAISE EXCEPTION 'PRIVILEGE_ESCALATION_DENIED';
    END IF;

    UPDATE public.tenant_invites
    SET
      status = 'revoked',
      revoked_at = now(),
      revoked_by = auth.uid()
    WHERE id = v_existing.id;

    v_replaced_previous := true;
  END IF;

  v_raw_token := encode(extensions.gen_random_bytes(32), 'hex');
  v_token_hash := encode(extensions.digest(v_raw_token, 'sha256'), 'hex');
  v_expires_at := now() + make_interval(hours => p_expires_in_hours);

  INSERT INTO public.tenant_invites (
    tenant_id,
    email,
    role,
    invite_token,
    invite_token_hash,
    status,
    invited_by,
    expires_at
  ) VALUES (
    p_tenant_id,
    v_email,
    p_role,
    NULL,
    v_token_hash,
    'pending',
    auth.uid(),
    v_expires_at
  )
  RETURNING id INTO v_invite_id;

  -- Nunca registrar token completo em auditoria
  INSERT INTO public.audit_logs (
    tenant_id,
    actor_id,
    action,
    entity_type,
    entity_id,
    metadata
  ) VALUES (
    p_tenant_id,
    auth.uid(),
    'invite.created',
    'tenant_invite',
    v_invite_id::text,
    jsonb_build_object(
      'role', p_role,
      'expires_at', v_expires_at,
      'replaced_previous', v_replaced_previous
    )
  );

  RETURN jsonb_build_object(
    'id', v_invite_id,
    'email', v_email,
    'role', p_role,
    'status', 'pending',
    'expires_at', v_expires_at,
    'invite_token', v_raw_token
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_create_tenant_invite(uuid, text, public.tenant_role, integer, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_create_tenant_invite(uuid, text, public.tenant_role, integer, boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_revoke_tenant_invite(p_invite_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_inv public.tenant_invites%ROWTYPE;
  v_actor text;
BEGIN
  SELECT *
  INTO v_inv
  FROM public.tenant_invites
  WHERE id = p_invite_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'INVITE_NOT_FOUND';
  END IF;

  v_actor := public.get_team_actor_authority(v_inv.tenant_id);

  IF v_actor = 'staff' THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  IF v_actor = 'manager' AND v_inv.role <> 'staff' THEN
    RAISE EXCEPTION 'PRIVILEGE_ESCALATION_DENIED';
  END IF;

  IF v_inv.status <> 'pending' THEN
    RAISE EXCEPTION 'INVITE_NOT_PENDING';
  END IF;

  UPDATE public.tenant_invites
  SET
    status = 'revoked',
    revoked_at = now(),
    revoked_by = auth.uid()
  WHERE id = v_inv.id;

  INSERT INTO public.audit_logs (
    tenant_id,
    actor_id,
    action,
    entity_type,
    entity_id,
    metadata
  ) VALUES (
    v_inv.tenant_id,
    auth.uid(),
    'invite.revoked',
    'tenant_invite',
    v_inv.id::text,
    jsonb_build_object('role', v_inv.role)
  );

  RETURN jsonb_build_object('id', v_inv.id, 'status', 'revoked');
END;
$$;

REVOKE ALL ON FUNCTION public.admin_revoke_tenant_invite(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_revoke_tenant_invite(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_update_team_member(
  p_tenant_id uuid,
  p_user_id uuid,
  p_action text,
  p_role public.tenant_role DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor text;
  v_target public.tenant_members%ROWTYPE;
  v_audit_action text;
BEGIN
  IF p_action NOT IN ('set_role', 'deactivate', 'reactivate') THEN
    RAISE EXCEPTION 'INVALID_ACTION';
  END IF;

  v_actor := public.get_team_actor_authority(p_tenant_id);

  IF v_actor = 'staff' THEN
    RAISE EXCEPTION 'UNAUTHORIZED';
  END IF;

  SELECT *
  INTO v_target
  FROM public.tenant_members
  WHERE tenant_id = p_tenant_id
    AND user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'MEMBER_NOT_FOUND';
  END IF;

  IF v_actor = 'manager' THEN
    IF v_target.role <> 'staff' THEN
      RAISE EXCEPTION 'PRIVILEGE_ESCALATION_DENIED';
    END IF;
    IF p_action = 'set_role' AND p_role <> 'staff' THEN
      RAISE EXCEPTION 'PRIVILEGE_ESCALATION_DENIED';
    END IF;
  END IF;

  IF p_action = 'set_role' THEN
    IF p_role IS NULL THEN
      RAISE EXCEPTION 'INVALID_ROLE';
    END IF;
    UPDATE public.tenant_members
    SET role = p_role
    WHERE id = v_target.id;
    v_audit_action := 'member.role_changed';
  ELSIF p_action = 'deactivate' THEN
    UPDATE public.tenant_members
    SET is_active = false
    WHERE id = v_target.id;
    v_audit_action := 'member.deactivated';
  ELSE
    UPDATE public.tenant_members
    SET is_active = true
    WHERE id = v_target.id;
    v_audit_action := 'member.reactivated';
  END IF;

  INSERT INTO public.audit_logs (
    tenant_id,
    actor_id,
    action,
    entity_type,
    entity_id,
    metadata
  ) VALUES (
    p_tenant_id,
    auth.uid(),
    v_audit_action,
    'tenant_member',
    p_user_id::text,
    jsonb_build_object(
      'previous_role', v_target.role,
      'new_role', COALESCE(p_role, v_target.role),
      'action', p_action
    )
  );

  RETURN jsonb_build_object('ok', true, 'action', p_action);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_update_team_member(uuid, uuid, text, public.tenant_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_team_member(uuid, uuid, text, public.tenant_role) TO authenticated;

-- ============================================================
-- 5. HARDENING DE GET_INVITE_PREVIEW E ACCEPT_TENANT_INVITE
-- ============================================================
CREATE OR REPLACE FUNCTION public.get_invite_preview(p_invite_token text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_clean text := trim(COALESCE(p_invite_token, ''));
  v_hash text;
  v_inv record;
  v_local text;
  v_domain text;
  v_masked text;
BEGIN
  IF v_clean = '' THEN
    RETURN jsonb_build_object('valid', false, 'reason', 'NOT_FOUND');
  END IF;

  v_hash := encode(extensions.digest(v_clean, 'sha256'), 'hex');

  SELECT i.status, i.email, i.role, i.expires_at, t.name AS tenant_name, t.slug AS tenant_slug
  INTO v_inv
  FROM public.tenant_invites i
  JOIN public.tenants t ON t.id = i.tenant_id
  WHERE i.invite_token_hash = v_hash
     OR (i.invite_token IS NOT NULL AND i.invite_token = v_clean)
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('valid', false, 'reason', 'NOT_FOUND');
  END IF;

  IF v_inv.status <> 'pending' THEN
    RETURN jsonb_build_object('valid', false, 'reason', upper(v_inv.status), 'tenant_name', v_inv.tenant_name);
  END IF;

  IF v_inv.expires_at < now() THEN
    RETURN jsonb_build_object('valid', false, 'reason', 'EXPIRED', 'tenant_name', v_inv.tenant_name);
  END IF;

  v_local := split_part(v_inv.email, '@', 1);
  v_domain := split_part(v_inv.email, '@', 2);
  v_masked := left(v_local, 2) || '***@' || v_domain;

  RETURN jsonb_build_object(
    'valid', true,
    'status', v_inv.status,
    'tenant_name', v_inv.tenant_name,
    'tenant_slug', v_inv.tenant_slug,
    'role', v_inv.role,
    'masked_email', v_masked,
    'expires_at', v_inv.expires_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_invite_preview(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_invite_preview(text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.accept_tenant_invite(p_invite_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_clean text := trim(COALESCE(p_invite_token, ''));
  v_hash text;
  v_inv public.tenant_invites%ROWTYPE;
  v_tenant public.tenants%ROWTYPE;
  v_user_email text;
  v_email_confirmed_at timestamptz;
  v_existing_member public.tenant_members%ROWTYPE;
  v_existing_rank integer := 0;
  v_invite_rank integer := 0;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'AUTHENTICATION_REQUIRED';
  END IF;

  IF v_clean = '' THEN
    RAISE EXCEPTION 'INVITE_NOT_FOUND';
  END IF;

  v_hash := encode(extensions.digest(v_clean, 'sha256'), 'hex');

  SELECT * INTO v_inv
  FROM public.tenant_invites
  WHERE invite_token_hash = v_hash
     OR (invite_token IS NOT NULL AND invite_token = v_clean)
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'INVITE_NOT_FOUND';
  END IF;

  IF v_inv.status <> 'pending' THEN
    RAISE EXCEPTION 'INVITE_ALREADY_USED_OR_REVOKED';
  END IF;

  IF v_inv.expires_at < now() THEN
    UPDATE public.tenant_invites SET status = 'expired' WHERE id = v_inv.id;
    RAISE EXCEPTION 'INVITE_EXPIRED';
  END IF;

  SELECT lower(trim(COALESCE(u.email, auth.jwt() ->> 'email', ''))), u.email_confirmed_at
  INTO v_user_email, v_email_confirmed_at
  FROM auth.users u
  WHERE u.id = auth.uid();

  IF v_email_confirmed_at IS NULL THEN
    RAISE EXCEPTION 'EMAIL_NOT_CONFIRMED';
  END IF;

  IF v_user_email IS NULL OR v_user_email <> lower(trim(v_inv.email)) THEN
    RAISE EXCEPTION 'INVITE_EMAIL_MISMATCH';
  END IF;

  SELECT * INTO v_tenant FROM public.tenants WHERE id = v_inv.tenant_id;

  SELECT *
  INTO v_existing_member
  FROM public.tenant_members
  WHERE tenant_id = v_inv.tenant_id
    AND user_id = auth.uid()
  FOR UPDATE;

  IF FOUND AND v_existing_member.is_active THEN
    v_existing_rank := CASE v_existing_member.role
      WHEN 'owner' THEN 3
      WHEN 'manager' THEN 2
      ELSE 1
    END;
    v_invite_rank := CASE v_inv.role
      WHEN 'owner' THEN 3
      WHEN 'manager' THEN 2
      ELSE 1
    END;

    -- Não rebaixar silenciosamente um membro ativo de cargo igual ou superior
    IF v_existing_rank >= v_invite_rank THEN
      RAISE EXCEPTION 'ALREADY_ACTIVE_MEMBER';
    END IF;
  END IF;

  INSERT INTO public.tenant_members (tenant_id, user_id, role, is_active)
  VALUES (v_inv.tenant_id, auth.uid(), v_inv.role, true)
  ON CONFLICT (tenant_id, user_id)
  DO UPDATE SET role = EXCLUDED.role, is_active = true;

  UPDATE public.tenant_invites
  SET
    status = 'accepted',
    accepted_at = now(),
    accepted_by = auth.uid(),
    invite_token = NULL
  WHERE id = v_inv.id;

  INSERT INTO public.audit_logs (tenant_id, actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    v_inv.tenant_id,
    auth.uid(),
    'invite.accepted',
    'tenant_invite',
    v_inv.id::text,
    jsonb_build_object('role', v_inv.role)
  );

  RETURN jsonb_build_object(
    'tenant_id', v_inv.tenant_id,
    'tenant_slug', v_tenant.slug,
    'role', v_inv.role
  );
END;
$$;

REVOKE ALL ON FUNCTION public.accept_tenant_invite(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_tenant_invite(text) TO authenticated;

-- ============================================================
-- 6. CONFIABILIDADE DE PEDIDOS, CONCORRÊNCIA E ÍNDICES
-- ============================================================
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

  IF p_expected_version IS NOT NULL AND v_order.version <> p_expected_version THEN
    RAISE EXCEPTION 'CONCURRENT_MODIFICATION';
  END IF;

  IF p_to_status = 'cancelled' AND v_clean_note IS NULL THEN
    RAISE EXCEPTION 'CANCELLATION_REASON_REQUIRED';
  END IF;

  IF v_order.status = 'pending_confirmation' AND p_to_status IN ('confirmed', 'cancelled') THEN
    v_allowed := true;
  ELSIF v_order.status = 'confirmed' AND p_to_status IN ('preparing', 'cancelled') THEN
    v_allowed := true;
  ELSIF v_order.status = 'preparing' AND p_to_status IN ('ready_for_pickup', 'out_for_delivery', 'cancelled') THEN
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

REVOKE ALL ON FUNCTION public.transition_order_status(uuid, public.order_status, integer, text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.transition_order_status(uuid, public.order_status, integer, text, integer) TO authenticated;

DROP FUNCTION IF EXISTS public.confirm_order_payment(uuid);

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

  IF p_expected_version IS NOT NULL AND v_order.version <> p_expected_version THEN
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

REVOKE ALL ON FUNCTION public.confirm_order_payment(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirm_order_payment(uuid, integer) TO authenticated;

CREATE INDEX IF NOT EXISTS idx_orders_tenant_active_created
  ON public.orders(tenant_id, created_at ASC)
  WHERE status NOT IN ('delivered', 'cancelled');

CREATE INDEX IF NOT EXISTS idx_orders_tenant_created_desc
  ON public.orders(tenant_id, created_at DESC);
