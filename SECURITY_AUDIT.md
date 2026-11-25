# Auditoria de Segurança — DeliveryOS (Fase 7)

> **Nota:** Nenhum sistema é 100% seguro. Esta auditoria documenta os controles verificados e as limitações conhecidas antes da publicação.

## 1. Classificação de Vulnerabilidades Encontradas e Corrigidas
- **Críticas:** `0` encontradas em produção.
- **Altas:** `1` corrigida (`assert_superadmin_privileged` com `REVOKE ALL FROM PUBLIC, anon` na migration `0014`).
- **Médias:** `1` identificada em dependências de produção (`npm audit --omit=dev`: 1 vulnerabilidade `high` transitiva sem impacto direto em runtime no navegador — documentada para atualização contínua).
- **Baixas:** `0` pendentes.

## 2. Controles Verificados
- **Isolamento Multi-Tenant:** `FORCE ROW LEVEL SECURITY` em todas as tabelas + `tenant_id` validado server-side.
- **Funções `SECURITY DEFINER`:** todas possuem `SET search_path = public` e permissões `EXECUTE` restritas (`anon` bloqueado em todas as funções administrativas e do SuperAdmin).
- **Bundle `dist/`:** varredura automatizada confirmou ausência de `service_role` ou segredos administrativos.
- **MFA AAL2:** exigido no backend (`auth.jwt() ->> 'aal' = 'aal2'`) para onboarding, assinaturas, pagamentos e suspensão.
- **Auditoria Imutável:** `audit_logs` e `billing_events` protegidos contra `UPDATE`/`DELETE` por trigger.
