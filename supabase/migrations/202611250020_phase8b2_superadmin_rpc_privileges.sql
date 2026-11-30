-- DeliveryOS — Fase 8B.2: privilégios das RPCs de SuperAdmin
--
-- Justificativa:
--   A 0011 revogou EXECUTE apenas de PUBLIC. Os privilégios padrão do Supabase
--   concedem EXECUTE diretamente a anon, então estas funções continuavam chamáveis
--   sem autenticação (a checagem interna recusava a operação).
--
-- Impacto:
--   Somente privilégios. Nenhum corpo de função muda: SUPERADMIN_REQUIRED e
--   MFA_AAL2_REQUIRED continuam como estavam. authenticated mantém o acesso.
--   superadmin_onboard_tenant já é restrita pela 0019.
--
-- Rollback:
--   GRANT EXECUTE ON FUNCTION <função> TO anon;

REVOKE ALL ON FUNCTION public.superadmin_set_tenant_status(uuid, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.superadmin_update_subscription(uuid, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.superadmin_record_payment(jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.superadmin_confirm_payment(uuid, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.superadmin_platform_metrics() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.superadmin_list_users() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.superadmin_manage_member(text, uuid, uuid, public.tenant_role) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.superadmin_set_tenant_status(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.superadmin_update_subscription(uuid, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.superadmin_record_payment(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.superadmin_confirm_payment(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.superadmin_platform_metrics() TO authenticated;
GRANT EXECUTE ON FUNCTION public.superadmin_list_users() TO authenticated;
GRANT EXECUTE ON FUNCTION public.superadmin_manage_member(text, uuid, uuid, public.tenant_role) TO authenticated;
