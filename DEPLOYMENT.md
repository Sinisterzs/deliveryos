# DEPLOYMENT.md — Guia de Implantação

> **Estado:** existem projetos Supabase de desenvolvimento e demonstração. Não há ambiente de produção provisionado.

---

## 1. Frontend — Cloudflare Pages

- **Diretório raiz:** `/`
- **Comando de build:** `npm run build`
- **Diretório de saída:** `dist`
- **Versão do Node:** `20.x` ou superior (`22.x` / `24.x`)
- **Roteamento SPA:** Garantido por `public/_redirects` (`/* /index.html 200`).
- **Headers de Segurança:** Configurados em `public/_headers`.

### Variáveis de Ambiente no Cloudflare Pages
Configurar apenas variáveis públicas:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `VITE_APP_ENV` (`staging` ou `production`)
- `VITE_DEFAULT_TENANT_SLUG`
- `VITE_APP_TIMEZONE` (`America/Sao_Paulo`)

---

## 2. Banco novo (produção) — sem dados demonstrativos

A migration `202611250007_seed_forno_sul_catalog.sql` insere um cardápio fictício e **falha em banco limpo**, porque o estabelecimento demonstrativo não existe. Ela não contém estrutura de banco e nenhuma migration posterior depende dos dados dela. Em produção, registre-a como aplicada sem executá-la. A migration não é editada.

> **Atenção:** os comandos abaixo alteram o projeto Supabase **linkado**. Hoje a CLI deste computador está linkada ao projeto de desenvolvimento. Confira o destino antes de cada comando.

1. Criar o projeto de produção no Supabase.
2. `npx supabase link --project-ref <ref-de-producao>` e conferir o ref em `supabase/.temp/project-ref`.
3. Conferir em `npx supabase migration repair --help` a opção que aponta para o projeto remoto linkado.
4. `npx supabase migration repair 202611250007 --status applied` (com a opção conferida no passo 3).
5. `npx supabase db push --include-all --dry-run`. A lista deve conter `0001` a `0006` e `0008` em diante, **sem** a `0007`. `--include-all` é necessário porque as versões `0001` a `0006` são anteriores à `0007` já registrada.
6. `npx supabase db push --include-all`. Não usar `--include-seed`.
7. Confirmar no SQL Editor que `SELECT count(*) FROM public.tenants;` retorna `0`.

A ordem de SQL dos passos 4 a 6 é validada em PostgreSQL local (`npm run test:db`). Os comandos da CLI ainda não foram executados em um projeto Supabase real.

### Primeiro SuperAdmin

1. Criar o usuário no painel do Supabase (Authentication), com e-mail confirmado.
2. No SQL Editor, substituindo o UUID do usuário:

```sql
BEGIN;
SELECT set_config('request.jwt.claims', '{"role":"service_role"}', true);
UPDATE public.profiles SET is_superadmin = true WHERE id = '<uuid-do-usuario>';
COMMIT;
```

3. Entrar em `/login` e ativar o MFA em `/superadmin/configuracoes`.

### Banco de demonstração

Em banco demonstrativo limpo, aplicar até a `0006`, executar `supabase/bootstrap_demo.sql` e então aplicar as demais. `supabase/seed_demo.sql` e `scripts/provision-demo-accounts.mjs` completam o ambiente. **Nunca** usar esses arquivos em produção.

---

## 3. Bancos existentes — publicar as Fases 8B a 8B.4

| Migration | Efeito |
| --- | --- |
| `0018`, `0019` | Equipe, convites e concorrência. O frontend atual depende delas |
| `0020`, `0021` | Privilégios das RPCs de SuperAdmin e exclusão de estabelecimento |
| `0022` | Pedidos e auditoria somente por RPC |
| `0023` | MFA em todo privilégio de SuperAdmin, versão obrigatória e tipo de entrega |

### Compatibilidade do frontend

Verificado em 29/11/2026 em PostgreSQL local: chamadas RPC, colunas e privilégios usados pelo código, além do comportamento coberto por `npm run test:db`. Não verificado em um projeto Supabase real.

| Frontend | Banco | Resultado |
| --- | --- | --- |
| Atual | `0018` a `0023` | Compatível |
| Atual | Sem `0018` ou `0019` | Quebra a tela Equipe, a confirmação de pagamento e o link do proprietário no onboarding |
| `main` (`88cdfea`) | `0018` a `0022` | Chamadas e escritas aceitas. Defeitos do próprio código permanecem: Equipe não exibe o link do convite (e o token não pode mais ser recuperado), convite pendente repetido falha sem aviso, cadastro por convite não aguarda a confirmação de e-mail e os botões do Histórico não agem |
| `main` (`88cdfea`) | `0023` | **Incompatível.** Confirmar pagamento falha com `EXPECTED_VERSION_REQUIRED`. SuperAdmin sem MFA na sessão vê telas administrativas vazias ou com erro (o cadastro do fator em Configurações continua disponível) e gravações em lojas alheias são recusadas ou não têm efeito |

### Ordem de publicação

1. Fazer backup do banco.
2. Aplicar as migrations pendentes (`db push --dry-run` antes) e publicar o frontend atual **na mesma janela**: nesse intervalo a `main` não confirma pagamentos. A demonstração já tem a `0018`; o desenvolvimento não, na verificação de 29/11/2026.
3. Cada SuperAdmin entra, cadastra o MFA em `/superadmin/configuracoes` (se ainda não tiver) e informa o código. Quem perder o autenticador fica sem acesso até o fator ser removido pela API administrativa do Auth (`auth.admin.mfa.deleteFactor`, com `service_role`).
4. Para estabelecimentos criados entre a `0018` e a `0019`, o convite do proprietário não tem link: gere outro em **Equipe**, substituindo o convite pendente.

Antes da `0022`, confirme também que nenhuma integração externa grava nas tabelas de pedidos com `anon` ou `authenticated`. Antes da `0023`, confirme que nenhuma integração chama as RPCs de pedido sem `p_expected_version` nem depende de SuperAdmin sem MFA.

Rollback: cada arquivo `0019` a `0023` descreve o seu no cabeçalho. Reverter a `0023` ou a `0022` reabre as falhas que elas fecham. Reverter a `0019` restaura o defeito enquanto a `0018` estiver ativa. Voltar o frontend para a `main` exige reverter a `0023`.

### Validação no Supabase de desenvolvimento

> **Atenção:** estes passos alteram o projeto de desenvolvimento. A `0018` **substitui os tokens de convite em texto puro por hash** e marca convites pendentes duplicados como expirados; sem backup isso não é reversível.

1. **Destino.** `Get-Content supabase/.temp/project-ref` deve mostrar `wvzmbffrnvlizmczzipl`. Se mostrar outro, pare.
2. **Backup.** Exige o cliente PostgreSQL 17 (`pg_dump` não está instalado neste computador, e `supabase db dump` depende de Docker). Use a connection string do painel **sem a senha**; ela será solicitada.
   ```powershell
   pg_dump "<connection-string-sem-senha>" --schema=public --format=custom --file=backups/dev-pre-0018.dump
   pg_restore --list backups/dev-pre-0018.dump
   ```
3. **Estado.** `npx supabase login` e `npx supabase migration list`. O esperado é `0001` a `0017` aplicadas no remoto e `0018` a `0023` pendentes. **Se houver qualquer outra pendência ou o histórico remoto estiver vazio, pare:** um `push` tentaria reaplicar migrations antigas.
4. **Simulação.** `npx supabase db push --dry-run` deve listar somente `0018`, `0019`, `0020`, `0021`, `0022` e `0023`.
5. **Aplicar.** `npx supabase db push` (sem `--include-seed`).
6. **Conferir privilégios** no SQL Editor. Devem voltar 8 linhas, todas com `anon = false` e `authenticated = true`:
   ```sql
   SELECT p.proname,
          has_function_privilege('anon', p.oid, 'EXECUTE') AS anon,
          has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated
   FROM pg_proc p
   WHERE p.pronamespace = 'public'::regnamespace AND p.proname LIKE 'superadmin\_%'
   ORDER BY 1;
   ```
   Para a `0022`, a consulta abaixo deve retornar `0` linhas:
   ```sql
   SELECT t.name, r.role, p.priv
   FROM unnest(ARRAY['orders','order_items','order_status_history','audit_logs','tenant_order_counters','order_rate_limits']) AS t(name)
   CROSS JOIN unnest(ARRAY['anon','authenticated']) AS r(role)
   CROSS JOIN unnest(ARRAY['INSERT','UPDATE','DELETE','TRUNCATE']) AS p(priv)
   WHERE has_table_privilege(r.role, 'public.' || t.name, p.priv);
   ```
   Para a `0023`, a primeira consulta deve retornar `true` e a segunda `2`:
   ```sql
   SELECT prosrc LIKE '%aal2%' FROM pg_proc WHERE oid = 'public.is_superadmin()'::regprocedure;
   SELECT count(*) FROM pg_proc
   WHERE pronamespace = 'public'::regnamespace
     AND proname IN ('transition_order_status', 'confirm_order_payment')
     AND prosrc LIKE '%EXPECTED_VERSION_REQUIRED%';
   ```
7. **Auth.** Cadastrar `http://localhost:5173/convite/**` e `http://localhost:5173/redefinir-senha` em Redirect URLs, manter a confirmação de e-mail e o MFA TOTP ativos.
8. **Integração.** Rodar `npm run test:integration` conforme [TESTING.md](./TESTING.md).
9. **Resíduos.** `SELECT count(*) FROM public.tenants WHERE slug LIKE 'it-%';` deve retornar `0`.
10. **Manual** (`npm run dev`, com e-mails reais):
    - entrar como SuperAdmin: sem fator, cair em Configurações; com fator, informar o código antes de abrir qualquer área;
    - criar estabelecimento pelo SuperAdmin com MFA e abrir o link do proprietário;
    - cadastrar o convidado, confirmar o e-mail, voltar ao convite e aceitar;
    - recuperar a senha em uma conta com e sem MFA;
    - cortar a rede na Central e no Histórico de Pedidos e usar "Tentar novamente";
    - acompanhar um pedido novo chegando em tempo real.

---

## 4. Supabase Auth (obrigatório para convites e recuperação de senha)

- **Confirmação de e-mail:** manter ativada (`accept_tenant_invite` exige e-mail confirmado).
- **Site URL:** `https://<dominio>`.
- **Redirect URLs** (por ambiente):
  - `https://<dominio>/convite/**`
  - `https://<dominio>/redefinir-senha`
  - em desenvolvimento, as mesmas rotas em `http://localhost:5173`.
  - Sem essas entradas, o link do e-mail volta para a Site URL e o convidado perde o convite.
- **SMTP próprio:** configurar antes de receber clientes. O envio padrão do Supabase é restrito e limitado.
- **Senha:** o formulário exige 8 caracteres em senhas novas; configurar o mesmo mínimo no painel.
- O link de confirmação de cadastro carrega o token do convite no endereço de retorno. O aceite continua exigindo o e-mail convidado e confirmado.

---

## 5. Realtime e Storage

Publicação Realtime (`orders`, `order_status_history`) e bucket com políticas por `tenant_id` são criados pelas migrations. Não há Edge Functions no projeto.

---

## 6. Checklist Pré-Publicação
- [ ] Todos os gates de [TESTING.md](./TESTING.md) sem erros.
- [ ] Fluxos de convite e recuperação de senha testados com e-mail real no ambiente de destino.
- [ ] Backup automático habilitado no Supabase e restauração testada.
- [ ] Verificação de cabeçalhos HTTP e política de privacidade LGPD publicada.
