# Plano de integração da `feat/phase8b1-reliability` à `main`

Verificado em 30/11/2026 sobre o commit `321bda2`. **Nenhum push, merge ou deploy foi feito.** Cada um exige autorização própria. As implantações automáticas do Cloudflare permanecem pausadas.

## Situação conferida

| Item | Resultado |
| --- | --- |
| `main` no GitHub | `88cdfea` (consulta somente leitura); é a única branch remota |
| Branch | 8 commits à frente e nenhum atrás; a `main` é ancestral dela |
| Conflitos | Nenhum. O merge simulado produz a mesma árvore da branch |
| Alterações | 101 arquivos: 51 novos, 49 modificados e 1 removido (`e2e/phase8a-demo.spec.ts`) |
| Repositório | Privado, sem proteção na `main`, sem GitHub Actions; permite merge commit |

Os documentos criados ou alterados depois do `321bda2` precisam de um novo commit antes do push.

## Segredos

Busca no intervalo `88cdfea..321bda2` e em todo o histórico (14 commits):

- Nenhuma chave de API, token, chave privada ou senha de banco. As conexões PostgreSQL com senha apontam para o servidor local de teste ou são o modelo com texto de exemplo.
- Nenhum valor dos arquivos `.env` locais no intervalo. No histórico aparecem somente os e-mails das contas demo, iguais aos exemplos de `.env.demo.example`.
- Nenhum arquivo `.env` local, backup, dump ou binário versionado.
- O e-mail pessoal aparece somente nos metadados de autoria dos commits, o mesmo já presente na `main`.
- O histórico da `main` conserva a regra antiga de senha previsível dos testes. A branch a remove; as contas afetadas estão bloqueadas ou não existem (itens S0 e S2).

A busca compara os valores atuais e padrões conhecidos; ela não prova a ausência de segredos antigos em outro formato.

## Integrações automáticas

Conferido em 30/11/2026, somente leitura:

| Item | Resultado |
| --- | --- |
| Cloudflare no GitHub | O aplicativo `cloudflare-workers-and-pages` está conectado: registrou uma verificação no `88cdfea`. O estado atual da pausa não é visível pelo GitHub |
| Supabase no GitHub | Nenhuma verificação do Supabase no `88cdfea`; sem webhooks, GitHub Actions ou registros de implantação no repositório |
| Branching do Supabase | Nenhuma branch nos projetos de desenvolvimento e demonstração |
| Repositório | `config.toml` declara somente o projeto e o seed, sem `remotes`, funções ou buckets; `supabase/functions` está vazio; fora das migrations, nada em `supabase/` muda |

Essas consultas não mostram a opção **Deploy to production** da integração com o GitHub. Ela só é visível no painel de cada projeto (**Project Settings > Integrations**) e, se estiver ativa, aplica as migrations novas a cada push ou merge na `main`. Conferir antes do push.

Não executar `scripts/provision-demo-accounts.mjs` até a resolução do S8 ([PLANO_CORRECOES_9A.md](./PLANO_CORRECOES_9A.md)).

## Migrations

- A `main` tem 17 arquivos (`0001` a `0017`); a branch tem 23. Entram `0018` a `0023`.
- Nenhum arquivo existente na `main` foi modificado. Cada migration nova foi alterada em um único commit; a última mudança em `supabase/migrations` é do `449c930`.
- Desenvolvimento e demonstração já estão na `0023`, e o esquema da demonstração confere com o do desenvolvimento (791 objetos, 0 diferenças, 30/11/2026). O merge não exige aplicar nada.

## Compatibilidade com a demonstração publicada

| Verificação | Resultado |
| --- | --- |
| Código publicado (`f522e56`) x branch | Diferem somente documentos |
| Instalação limpa (`npm ci`) e build do `321bda2` | 54 arquivos iguais aos publicados (textos comparados sem considerar fim de linha) |
| Variáveis do painel do Cloudflare | O build antigo do Cloudflare (`88cdfea`) coincidia com um build local com as variáveis da demonstração. Os valores atuais do painel não foram conferidos |
| Gates locais | typecheck e build aprovados; lint com 0 erros e 3 avisos; unitários 84/84; banco 59/59; E2E local 6/6 |

Não verificado em 30/11/2026: o build em Linux. A branch muda dependências de desenvolvimento (`vitest` 4, `embedded-postgres`, `pg`); a instalação foi conferida somente no Windows, com Node 26. Uma falha de build não substitui a implantação em produção.

**A publicação atual existe somente neste computador e no Cloudflare.** O `f522e56` não está no GitHub até o push.

## Passos

Parar na primeira divergência.

| # | Passo | Conferência | Autorização |
| --- | --- | --- | --- |
| 1 | No Cloudflare, confirmar implantações automáticas de produção pausadas e pré-visualização em **None**. No Supabase, confirmar se há integração com o GitHub | Sem integração que aplique migrations ou publique sozinha | responsável |
| 2 | Commit local dos documentos pendentes | Somente documentos; sem segredos | commit |
| 3 | Consultar a `main` remota | Continua em `88cdfea`; se mudou, refazer esta análise | nenhuma |
| 4 | `git push -u origin feat/phase8b1-reliability` | Nenhuma implantação nova no Cloudflare | push |
| 5 | Abrir pull request para a `main` e revisar | Mesmos commits e arquivos; sem conflito | pull request |
| 6 | Merge com **Create a merge commit** (sem squash nem rebase, para preservar o `f522e56` citado nos documentos e na implantação) | Árvore da `main` igual à da branch; nenhuma implantação nova; produção segue na `9470d49b` | merge |
| 7 | Reativar as implantações automáticas e gerar um build pelo Cloudflare | Variáveis do painel conferidas antes; arquivos publicados iguais aos atuais; `sw.js` com cache `v3`; vitrine e logins | deploy |

O passo 7 é uma decisão separada e pode ficar para depois: até lá, a demonstração continua servida pela implantação `9470d49b`. Confirmar no painel se a reativação sozinha dispara um build; isso não foi verificado.

## Rollback

| Situação | Ação |
| --- | --- |
| Problema antes do merge | Fechar o pull request. Produção e banco não mudam |
| Problema depois do merge, com deploy pausado | `git revert -m 1 <merge>` por pull request, com autorização. Produção não muda |
| Build do Cloudflare com defeito (passo 7) | **Rollback to this deployment** na `9470d49b` e pausar novamente |

**Não voltar à `48c731db` nem publicar o `88cdfea` com o banco na `0023`:** essa versão é incompatível. Voltar a ela exige antes o rollback do banco, que reabre vulnerabilidades e depende de autorização específica. Um revert na `main` seguido de build publicaria essa mesma versão.
