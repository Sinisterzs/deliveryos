# Auditoria de Segurança — DeliveryOS (Fase 7)

> **Nota:** Nenhum sistema é 100% seguro. Esta auditoria documenta os controles verificados e as limitações conhecidas antes da publicação.

## 1. Classificação de Vulnerabilidades Encontradas e Corrigidas
- **Críticas:** `0` encontradas em produção.
- **Altas:** `1` corrigida (`assert_superadmin_privileged` com `REVOKE ALL FROM PUBLIC, anon` na migration `0014`).
- **Médias:** `1` identificada em dependências de produção (`npm audit --omit=dev`: 1 vulnerabilidade `high` transitiva sem impacto direto em runtime no navegador — documentada para atualização contínua).
- **Baixas:** `0` pendentes.

## 2. Controles Verificados
- **Isolamento Multi-Tenant:** `FORCE ROW LEVEL SECURITY` em todas as tabelas + `tenant_id` validado server-side.
- **Funções `SECURITY DEFINER`:** definem `search_path`. **Correção (29/11/2026):** em PostgreSQL local com os privilégios padrão do Supabase, `superadmin_confirm_payment`, `superadmin_list_users`, `superadmin_manage_member`, `superadmin_platform_metrics`, `superadmin_record_payment`, `superadmin_set_tenant_status` e `superadmin_update_subscription` continuam executáveis por `anon`, pois só houve `REVOKE ... FROM PUBLIC`. O código delas contém verificação de autorização. Pendente: revogar de `anon` em nova migration e conferir no ambiente real.
- **Bundle `dist/`:** varredura automatizada confirmou ausência de `service_role` ou segredos administrativos.
- **MFA AAL2:** exigido no backend (`auth.jwt() ->> 'aal' = 'aal2'`) para onboarding, assinaturas, pagamentos e suspensão.
- **Auditoria Imutável:** `audit_logs` e `billing_events` protegidos contra `UPDATE`/`DELETE` por trigger.

## 3. Fase 8B.1 (29/11/2026)
- Tokens de convite persistidos somente como hash SHA-256, inclusive no onboarding (`0019`).
- `superadmin_onboard_tenant` exige AAL2 e não é executável por `anon` (testado localmente).
- Recuperação de senha: resposta neutra sobre existência da conta; o formulário só abre em sessão de recuperação; demais sessões são encerradas após a troca. A validação final é do Supabase Auth.
- `npm audit --omit=dev`: 0 vulnerabilidades. Dependências de desenvolvimento: 7 alertas (2 críticos em `vitest`/`tinypool`).

## 4. Fase 8B.2 (29/11/2026) — validada localmente, não aplicada remotamente
- `0020`: as 8 funções `superadmin_*` deixam de ser executáveis por `anon`; autorização e MFA inalterados.
- `0021`: a proteção do último proprietário passa a permitir somente a exclusão em cascata do próprio estabelecimento.
- `npm audit` completo: 0 vulnerabilidades (`vitest` e `@vitest/coverage-v8` 4.1.12).
- Identificado: `staff` conseguia alterar total e status de pedidos direto pela API (`orders_tenant_update`, `0002`). Corrigido na `0022`.

## 5. Fase 8B.3 (29/11/2026) — validada localmente, não aplicada remotamente
- **Alta (`0022`):** removida a alteração direta de valores, pagamento, status e versão de pedidos por membros e por SuperAdmin sem MFA.
- **Alta (`0022`):** membro de outro estabelecimento conseguia inserir entrada na linha do tempo pública de um pedido (`order_status_history_tenant_insert`). Reproduzido localmente com as migrations até a `0021`.
- **Alta (`0022`):** era possível inserir registro de auditoria em nome de outro usuário (`audit_logs_insert`). Reproduzido localmente.
- `anon` e `authenticated` ficam sem `INSERT`, `UPDATE`, `DELETE`, `TRUNCATE`, `REFERENCES` e `TRIGGER` em `orders`, `order_items`, `order_status_history`, `audit_logs`, `tenant_order_counters` e `order_rate_limits`. As RPCs continuam gravando.
- Cobertura: `src/test/db/order-security.test.ts` (anon, staff, manager, owner, usuários de outro estabelecimento e SuperAdmin AAL1/AAL2).
- **Aberto (alta):** SuperAdmin sem MFA ainda altera preços, cupons e taxas direto pela API.
- **Aberto:** privilégios padrão nas demais tabelas; `p_expected_version` nulo aceito nas RPCs de pedido. Ver `KNOWN_LIMITATIONS.md`.
