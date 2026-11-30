# Testes — DeliveryOS

## Gates locais (não tocam em nenhum projeto Supabase)

| Comando | O que valida |
| --- | --- |
| `npm run typecheck` | TypeScript estrito |
| `npm run lint` | ESLint |
| `npm run test` | Testes unitários e de interface (Supabase desligado) |
| `npm run test:db` | Migrations, RPCs, RLS e concorrência em PostgreSQL 17 descartável |
| `npm run test:e2e` | Specs locais: `smoke` e `storefront` com Supabase desligado; `sw-cache` com o service worker real (cache, atualização e rollback) |
| `npm run build` | Verificação de tipos e build |

`npm run build` grava em `dist/` usando as variáveis de `.env.local`. Esse build não serve como artefato de produção.

## `npm run test:db`

- Sobe um PostgreSQL local temporário (`embedded-postgres`), em porta livre de `127.0.0.1`, e apaga tudo ao final. Não precisa de Docker.
- `src/test/db/supabase-shim.sql` emula o mínimo do Supabase (`auth`, `storage`, papéis e privilégios padrão).
- O banco-modelo aplica as migrations pelo caminho de produção (sem a `0007`). Cada arquivo de teste usa um clone isolado.
- Os testes de concorrência abrem duas transações e exigem que a segunda fique bloqueada antes de confirmar a primeira.
- O npm pode avisar que o script de instalação de `@embedded-postgres/*` não foi aprovado. No Windows os testes funcionam sem ele. Em Linux ou macOS, se o PostgreSQL não iniciar, revise o script e aprove com `npm install-scripts approve`.

**Limite:** o shim não é o Supabase. PostgREST, GoTrue (e-mails, confirmação, recuperação), Realtime e Storage só são validados em um projeto Supabase real.

## Testes remotos (alteram projetos Supabase)

`npm run test:integration` e as demais specs de `e2e/` gravam em projetos Supabase remotos. Ficam bloqueados por padrão.

Somente com autorização para alterar o ambiente remoto (PowerShell):

```powershell
$env:ALLOW_REMOTE_INTEGRATION = 'true'
npm run test:integration
Remove-Item Env:ALLOW_REMOTE_INTEGRATION
```

### Integração (`src/test/integration/`)

- Pré-requisito: migrations até a `0023` no projeto de destino. Sem a `0021`, a limpeza falha e deixa resíduos; sem a `0022` e a `0023`, os testes de escrita direta e de MFA falham.
- Roda no desenvolvimento (`.env.local` e `.env.test.local`). A URL precisa ser a do projeto esperado.
- Cada suíte cria os próprios estabelecimentos (slug `it-...`), usuários e SuperAdmin, e apaga ao final. Os tenants existentes não são usados.
- `demo-env.test.ts` só roda com `RUN_DEMO_INTEGRATION=true`, contra a demonstração (`.env.demo.local`). Lê a base existente e grava apenas em tenants descartáveis.
- Sobras esperadas: linhas imutáveis em `audit_logs` e `billing_events` sem estabelecimento e, se a exclusão for recusada, usuários bloqueados (listados no console). SuperAdmins temporários são rebaixados antes da exclusão.
- As senhas são aleatórias e não são gravadas. A limpeza retira o privilégio de todos os usuários criados e continua mesmo que um passo falhe. Um processo encerrado à força não executa a limpeza: nesse caso, procure no projeto SuperAdmins chamados `SuperAdmin Teste`, rebaixe e bloqueie.
- Se o Auth responder com limite de requisições, aguarde alguns minutos ou rode um arquivo por vez.

### E2E remotos (`e2e/`)

```powershell
$env:ALLOW_REMOTE_INTEGRATION = 'true'
npm run test:e2e
Remove-Item Env:ALLOW_REMOTE_INTEGRATION
```

- Com a autorização, rodam as specs remotas (`smoke`, `storefront` e `sw-cache` só rodam sem ela), em um worker, contra o desenvolvimento e um servidor próprio na porta `5198`, que não pode estar em uso.
- Cada spec cria os próprios estabelecimentos e usuários (`e2e/support.ts`) e apaga ao final, com as mesmas sobras esperadas da integração. Mesmo pré-requisito de migrations.
- `phase9-realtime` intercepta o canal do Realtime para segurar a confirmação, descartar um evento e derrubar a conexão; confere que os pedidos chegam antes, durante e depois. Para repetir: `npx playwright test phase9-realtime --repeat-each=10 --retries=0`.
- `phase6` cadastra um estabelecimento pela interface, cria um SuperAdmin temporário com MFA e deixa registros de auditoria.
- `demo-env` e `user-journey-demo` exigem também `RUN_DEMO_E2E=true` e um servidor ligado à demonstração, iniciado à parte, em `DEMO_E2E_BASE_URL` (padrões `5174` e `4175`). Entram com as contas demo; a única escrita é um usuário descartável, apagado ao final.
- Capturas de tela ficam em `screenshots/`.
- **Última execução (29/11/2026, desenvolvimento):** 10 de 10 specs remotas aprovadas, com o código do `d6a4158`, anterior à correção do service worker. As specs da demonstração não foram executadas.
