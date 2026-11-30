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
- **Service worker (`public/sw.js`):** em `/assets/`, guarda somente resposta `200` do tipo esperado, porque um arquivo inexistente responde `200` com HTML. Mudou a regra de cache: trocar `CACHE_NAME`, o que apaga os caches anteriores nos navegadores.

### Estado da publicação (30/11/2026)

- **Implantação ativa:** `9470d49b`, commit `f522e56`, enviada pelo Wrangler. É o destino de rollback conhecido e compatível com o banco na `0023`. Se o esquema do banco mudar, verificar novamente a compatibilidade antes de usá-la.
- **Implantações automáticas:** pausadas, com pré-visualização ignorada. O merge do PR #1 na `main` (`ce5898359ca99f5bdd7d01073f499c1e35b158dc`) não publicou nada; o responsável conferiu no painel o evento ignorado e a `9470d49b` preservada.
- **Build nativo do Cloudflare a partir da `main`:** não validado. Reativar as implantações exige autorização ([PLANO_INTEGRACAO_MAIN.md](./PLANO_INTEGRACAO_MAIN.md), passo 7).
- **Build em Linux fora do Cloudflare:** aprovado sobre o `1f9a79b` com Ubuntu 22.04.5, Node 22.16.0 e npm 10.9.2; 52 arquivos comparados com o site publicado, 0 diferenças (textos sem considerar fim de linha).
- **Não voltar à `48c731db` nem publicar o `88cdfea`:** incompatíveis com a `0023`.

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
4. `npx supabase migration repair 202611250007 --status applied` (acrescentando `--remote`).
5. `npx supabase db push --include-all --dry-run --remote` (ver na validação abaixo o aviso sobre a senha do banco). A lista deve conter `0001` a `0006` e `0008` em diante, **sem** a `0007`. `--include-all` é necessário porque as versões `0001` a `0006` são anteriores à `0007` já registrada.
6. `npx supabase db push --include-all --remote`. Não usar `--include-seed`.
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

> **Proibido:** não executar `scripts/provision-demo-accounts.mjs` até a resolução do S8 ([PLANO_CORRECOES_9A.md](./PLANO_CORRECOES_9A.md)). O script redefine as senhas das contas demo, inclusive a do SuperAdmin.

---

## 3. Bancos existentes — publicar as Fases 8B a 8B.4

| Migration | Efeito |
| --- | --- |
| `0016`, `0017` | Matriz de preços, horários e travas na criação de pedidos |
| `0018`, `0019` | Equipe, convites e concorrência. O frontend atual depende delas |
| `0020`, `0021` | Privilégios das RPCs de SuperAdmin e exclusão de estabelecimento |
| `0022` | Pedidos e auditoria somente por RPC |
| `0023` | MFA em todo privilégio de SuperAdmin, versão obrigatória e tipo de entrega |

### Compatibilidade do frontend

Verificado em 29/11/2026 em PostgreSQL local: chamadas RPC, colunas e privilégios usados pelo código, além do comportamento coberto por `npm run test:db`. Não verificado em um projeto Supabase real.

| Frontend | Banco | Resultado |
| --- | --- | --- |
| Atual | `0016` a `0023` | Compatível |
| Atual | Sem `0018` ou `0019` | Quebra a tela Equipe, a confirmação de pagamento e o link do proprietário no onboarding |
| `88cdfea` (`main` anterior ao PR #1) | `0016` a `0022` | Chamadas e escritas aceitas. Defeitos do próprio código permanecem: Equipe não exibe o link do convite (e o token não pode mais ser recuperado), convite pendente repetido falha sem aviso, cadastro por convite não aguarda a confirmação de e-mail e os botões do Histórico não agem |
| `88cdfea` (`main` anterior ao PR #1) | `0023` | **Incompatível.** Confirmar pagamento falha com `EXPECTED_VERSION_REQUIRED`. SuperAdmin sem MFA na sessão vê telas administrativas vazias ou com erro (o cadastro do fator em Configurações continua disponível) e gravações em lojas alheias são recusadas ou não têm efeito |

### Ordem de publicação

1. Fazer backup do banco.
2. Aplicar as migrations pendentes (`db push --dry-run` antes) e publicar o frontend atual **na mesma janela**: nesse intervalo o frontend do `88cdfea` não confirma pagamentos. Desenvolvimento e demonstração já estão na `0023` (29 e 30/11/2026); antes, a demonstração estava na `0018` e o desenvolvimento na `0015`.
3. Cada SuperAdmin entra, cadastra o MFA em `/superadmin/configuracoes` (se ainda não tiver) e informa o código. Quem perder o autenticador fica sem acesso até o fator ser removido pela API administrativa do Auth (`auth.admin.mfa.deleteFactor`, com `service_role`).
4. Para estabelecimentos criados entre a `0018` e a `0019`, o convite do proprietário não tem link: gere outro em **Equipe**, substituindo o convite pendente.

Antes da `0022`, confirme também que nenhuma integração externa grava nas tabelas de pedidos com `anon` ou `authenticated`. Antes da `0023`, confirme que nenhuma integração chama as RPCs de pedido sem `p_expected_version` nem depende de SuperAdmin sem MFA.

Rollback: cada arquivo `0019` a `0023` descreve o seu no cabeçalho. Reverter a `0023` ou a `0022` reabre as falhas que elas fecham. Reverter a `0019` restaura o defeito enquanto a `0018` estiver ativa. Voltar o frontend para o `88cdfea` exige reverter a `0023`.

### Validação no Supabase de desenvolvimento (Fase 9A)

**Resultado em 29/11/2026:** passos 1 a 6, 8 e 9 concluídos. O desenvolvimento está com `0001` a `0023`; funções, permissões de execução, políticas, gatilhos, colunas, restrições, índices e RLS conferem com as migrations, e os privilégios de tabela são iguais ou mais restritos. Integração: 32 aprovados e 5 da demonstração ignorados. E2E remotos: 9 de 9. As falhas encontradas na primeira execução eram dos testes (chaves de idempotência curtas e seletores ambíguos). Nenhuma linha anterior aos testes foi alterada; restaram registros imutáveis e usuários de teste bloqueados. As 25 sessões residuais de contas de teste antigas, todas bloqueadas, foram revogadas. O procedimento abaixo fica como registro.

**Validação manual (passos 7 e 10), 29/11/2026:** conta SuperAdmin própria criada e promovida com autorização; confirmação de e-mail conferida nas configurações públicas do Auth; Redirect URLs configuradas pelo responsável.

| Verificação | Situação |
| --- | --- |
| SuperAdmin sem fator vai para Configurações; MFA TOTP ativado; novo login pede o código | Aprovado (relato do responsável; fator verificado e sessão `aal2` conferidos no banco) |
| Criação do estabelecimento `manual9a` com MFA | Aprovado, com pendências em [KNOWN_LIMITATIONS.md](./KNOWN_LIMITATIONS.md) |
| Aceite do convite por conta criada no painel, com confirmação automática | Aprovado: um único vínculo `owner` ativo, convite `accepted` dentro do prazo, auditoria `invite.accepted` |
| Proprietário em `/superadmin` (acesso restrito), em outra loja (acesso negado) e reutilização do convite | Aprovado (relato do responsável) |
| RLS do proprietário (sessão simulada, transações desfeitas) | Aprovado: nenhuma linha alheia em equipe, assinaturas, cupons, auditoria, cobrança e perfis; nas tabelas públicas de catálogo vê o mesmo que um visitante; escritas em outras lojas, autopromoção e liberação de pedidos recusadas |
| Cadastro do convidado com confirmação de e-mail real | Pendente: o envio embutido do Supabase só entrega à equipe da organização |
| Recuperação de senha do SuperAdmin, com MFA | Aprovado (relato do responsável): e-mail e redirecionamento corretos, código MFA exigido, senha atual recusada como nova, senha anterior invalidada, novo login com MFA e link sem reutilização. No banco: senha alterada, mesmo fator TOTP verificado e somente uma sessão `aal2` posterior à troca |
| Recuperação de senha de conta sem MFA | Pendente: o envio embutido do Supabase só entrega à equipe da organização |
| Falha de requisição na Central e no Histórico | Aprovado no Firefox (relato do responsável): falha detectada e recuperação sem recarregar a página |
| Navegador em modo Offline | Aprovado no Firefox (relato do responsável): desconexão indicada de imediato e reconexão automática |
| Pedido em tempo real em `manual9a`, liberado com autorização pela ação `enable_orders` na sessão MFA do SuperAdmin | Aprovado: chegada automática e alerta sonoro na Central, acompanhamento atualizado sozinho e Histórico (relato do responsável). No banco: pedido #1 `delivered`, versão 5, valores conferem, cinco registros de status e auditoria. Pagamento **não** confirmado |
| Bloqueio de `manual9a` após o teste | Aprovado: `accepting_orders = false`, auditoria `tenant.disable_orders` na sessão MFA do SuperAdmin e nenhuma loja liberada. Teste manual encerrado |
| Segundo fator TOTP do SuperAdmin e nomes personalizados | Aprovado pelo responsável: os dois fatores funcionam no login, com nomes salvos. No banco: dois fatores verificados |

Não havia pedidos nem convites de outras lojas para testar essas tabelas na sessão simulada; o isolamento de pedidos entre lojas é coberto pela integração remota.

Suítes remotas repetidas em 29/11/2026, após a correção da limpeza: integração 32/32 (5 testes da demonstração ignorados); E2E 8/9, com falha no `phase5-admin` (pedido não apareceu na Central em 12 s; passou ao ser repetido isoladamente; item F10 do plano). Conferência no banco: nenhuma linha anterior alterada ou removida; 11 usuários descartáveis restantes, todos bloqueados, sem privilégio, sessão ou vínculo ativo. Restam registros imutáveis de auditoria e cobrança.

Validação da correção de tempo real, na mesma data: integração 32/32 (5 testes da demonstração ignorados), E2E remotos 10/10, `phase9-realtime` 10/10 e `phase5-admin` 10/10, sem retries. Conferência no banco: nenhuma linha anterior alterada ou removida; 22 usuários descartáveis restantes, todos bloqueados, sem privilégio, sessão ou vínculo ativo; lojas anteriores sem recebimento de pedidos. Restam registros imutáveis de auditoria e cobrança.

Pendências e plano de correção: [PLANO_CORRECOES_9A.md](./PLANO_CORRECOES_9A.md).

**Demonstração, 29/11/2026:** única alteração autorizada: neutralização de um SuperAdmin temporário deixado por teste antigo (item S0 do plano). Nenhuma migration aplicada. Após a correção da senha local, uma conferência somente leitura mostrou histórico em `0018`, esquema sem a `0019`, a `0021`, a `0022` e a `0023` (o efeito da `0020` já está presente), nenhuma sessão na conta neutralizada, sessões antigas abertas no SuperAdmin e no operador, nenhum pedido e nenhuma loja recebendo pedidos. Em seguida, com autorização: backup com restauração testada, revogação dessas sessões e dry-run listando somente `0019` a `0023`. Frontend publicado e ordem de atualização em [PLANO_ATUALIZACAO_DEMO.md](./PLANO_ATUALIZACAO_DEMO.md).

**Demonstração, 30/11/2026:** publicado o commit `f522e56` e aplicadas `0019` a `0023`, com o resultado registrado em [PLANO_ATUALIZACAO_DEMO.md](./PLANO_ATUALIZACAO_DEMO.md).

> **Atenção:** os passos 5 em diante alteram o projeto de desenvolvimento e exigem autorização. A `0018` **substitui tokens de convite em texto puro por hash** e expira convites pendentes duplicados; em 29/11/2026 o desenvolvimento não tinha convites.

> **Atenção:** no Supabase CLI 3.x os comandos `db` e `migration` usam o banco **local** por padrão; o projeto vinculado exige `--remote`. Com `--remote` e **sem a senha do banco**, o CLI cria um papel temporário no projeto e pode remover bloqueios de rede, inclusive em `migration list` e `--dry-run`.

0. **Preparar este computador.** Binários do PostgreSQL 17.12 (ZIP oficial da EDB, SHA-256 conferido, sem serviço) em `%LOCALAPPDATA%\Programs\postgresql-17.12-binaries`; o passo 1 os coloca no `PATH` só daquele terminal. Criar `.env.devdb.local` (ignorado pelo Git) com a linha `SUPABASE_DB_PASSWORD=<senha do banco de desenvolvimento>`.
1. **Destino e credenciais.** Executar no mesmo terminal dos passos seguintes:
   ```powershell
   $env:PATH = "$env:LOCALAPPDATA\Programs\postgresql-17.12-binaries\bin;$env:PATH"
   if ((Get-Content supabase/.temp/project-ref -Raw).Trim() -ne 'wvzmbffrnvlizmczzipl') { throw 'O vínculo não é o desenvolvimento' }
   if ((npx --no-install supabase --version | Select-Object -Last 1) -ne '3.4.0') { throw 'Versão do CLI diferente da ensaiada' }
   $pw = @(Get-Content .env.devdb.local) -match '^SUPABASE_DB_PASSWORD=' -replace '^SUPABASE_DB_PASSWORD=', '' | Select-Object -First 1
   if (-not $pw) { throw 'Sem a senha, pare' }
   $env:SUPABASE_DB_PASSWORD = $pw.Trim().Trim('"', "'"); $env:PGPASSWORD = $env:SUPABASE_DB_PASSWORD; $env:PGSSLMODE = 'require'
   $db = '-h', 'aws-0-sa-east-1.pooler.supabase.com', '-p', '5432', '-U', 'postgres.wvzmbffrnvlizmczzipl', '-d', 'postgres'
   ```
2. **Backup** (somente leitura). O arquivo contém dados pessoais: mantenha-o apenas em `backups/`.
   ```powershell
   New-Item -ItemType Directory -Force backups | Out-Null
   $dump = "backups/dev-pre-0016-$(Get-Date -Format yyyyMMdd-HHmm).dump"
   pg_dump @db --schema=public --schema=supabase_migrations --format=custom --file=$dump
   if ($LASTEXITCODE) { throw 'Backup falhou' }
   pg_restore --file="$dump.sql" $dump    # lê o arquivo inteiro
   if ($LASTEXITCODE) { throw 'Backup ilegível' }
   Get-FileHash $dump
   ```
   Antes do passo 5, **testar a restauração** em um PostgreSQL local descartável. `$diferenca` deve ficar vazia (rodar sem uso do sistema entre o backup e a contagem):
   ```powershell
   $local = Join-Path $env:TEMP "dev-restore-$(Get-Random)"
   $copia = 'postgresql://postgres@127.0.0.1:5499/copia?sslmode=disable'
   initdb -D $local -U postgres -E UTF8 --no-locale --auth=trust
   pg_ctl -D $local -l "$local.log" -o "-p 5499 -c listen_addresses=127.0.0.1" -w start
   if ($LASTEXITCODE) { throw 'Servidor local não iniciou' }
   try {
     psql 'postgresql://postgres@127.0.0.1:5499/postgres?sslmode=disable' -v ON_ERROR_STOP=1 -c 'CREATE DATABASE copia'
     psql $copia -v ON_ERROR_STOP=1 -q -f src/test/db/supabase-shim.sql -c 'DROP SCHEMA public CASCADE'
     if ($LASTEXITCODE) { throw 'Preparação local falhou' }
     pg_restore --dbname=$copia --section=pre-data --section=data --no-owner --no-privileges --exit-on-error $dump
     if ($LASTEXITCODE) { throw 'Restauração falhou' }
     $contagem = "SELECT schemaname || '.' || tablename || '=' || (xpath('/row/c/text()', query_to_xml(format('SELECT count(*) AS c FROM %I.%I', schemaname, tablename), false, true, '')))[1]::text FROM pg_tables WHERE schemaname IN ('public', 'supabase_migrations') ORDER BY 1"
     $remoto = psql @db -At -v ON_ERROR_STOP=1 -c $contagem
     if ($LASTEXITCODE -or -not $remoto) { throw 'Contagem remota falhou' }
     $restaurado = psql $copia -At -v ON_ERROR_STOP=1 -c $contagem
     $diferenca = Compare-Object $remoto $restaurado
     "tabelas=$($remoto.Count) diferenças=$(@($diferenca).Count)"; $diferenca
   } finally {
     pg_ctl -D $local -w stop
     Remove-Item $local, "$local.log" -Recurse -Force
   }
   ```
   O dump não inclui o esquema `auth` nem os arquivos do Storage, que as migrations não alteram.
3. **Estado** (somente leitura). `npx --no-install supabase migration list --remote`. Antes da aplicação de 29/11/2026, o desenvolvimento estava com `0001` a `0015` aplicadas e `0016` a `0023` pendentes; o esquema `public` conferia com as migrations até a `0015`. **Se houver qualquer outra pendência ou o histórico remoto estiver vazio, pare:** um `push` tentaria reaplicar migrations antigas.
4. **Simulação** (somente leitura). `npx --no-install supabase db push --dry-run --skip-vault --remote` deve listar somente `0016` a `0023`. A `0016` e a `0017` passam a recusar pedidos fora do horário cadastrado e de produtos esgotados.
5. **Aplicar** (altera o projeto). `npx --no-install supabase db push --skip-vault --remote`, sem `--include-seed`, `--include-all` ou `--include-roles`; conferir a lista antes de confirmar. Em seguida, `npx --no-install supabase migration list --remote` deve mostrar `0001` a `0023` aplicadas.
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

Ao terminar, limpar o terminal: `Remove-Item Env:SUPABASE_DB_PASSWORD, Env:PGPASSWORD, Env:PGSSLMODE`.

### Recuperação em caso de falha

Ensaiado em 29/11/2026 com o CLI 3.4.0 em PostgreSQL local, de `0017` a `0023`: cada arquivo é aplicado em uma transação; uma falha desfaz o arquivo em execução, mantém os anteriores e o novo `push` retoma do ponto. Também ensaiado de `0015` a `0023` sobre uma cópia local do backup do desenvolvimento, sem diferenças de funções, políticas, gatilhos, colunas, restrições e índices em relação às migrations. A aplicação de `0016` a `0023` no desenvolvimento concluiu sem falhas; a recuperação não foi exercitada em um projeto Supabase.

| Situação | Ação |
| --- | --- |
| Falha em uma migration | Parar. Guardar o erro e rodar `migration list`. Não repetir antes de entender a causa. Falha de conexão: conferir e repetir a partir do passo 3. Falha de SQL: corrigir exige autorização (ajuste de dados ou alteração do arquivo ainda não aplicado) |
| Aplicação parcial | `0019` a `0022` podem aguardar. Parar entre `0018` e `0019` deixa o onboarding sem link de convite |
| Defeito após aplicar | Preferir nova migration corretiva. O rollback do cabeçalho do arquivo reabre falhas e depois pede `migration repair <versão> --status reverted --remote` |
| Perda ou corrupção de dados | Parar o uso e preservar o dump. Restaurar primeiro em local e recuperar somente as tabelas afetadas, ou restaurar em um projeto novo. **Não apagar o esquema `public`:** o gatilho em `auth.users` e as políticas do Storage dependem dele |

Qualquer ação de recuperação no projeto remoto exige nova autorização.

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
