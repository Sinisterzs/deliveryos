# Plano de integração da `feat/phase8b1-reliability` à `main`

Preparado em 30/11/2026 sobre o commit `321bda2`. **Integração concluída em 30/11/2026** (passos 1 a 6): o PR #1 foi integrado por merge commit. O passo 7 continua pendente e exige autorização própria. As implantações automáticas do Cloudflare permanecem pausadas.

## Execução em 30/11/2026

| Item | Resultado |
| --- | --- |
| Documentos pendentes | Commits `3e5b70f` e `1f9a79b`; somente documentos |
| Build em Linux | Aprovado sobre o `1f9a79b`: Ubuntu 22.04.5, Node 22.16.0, npm 10.9.2, com script executado pelo responsável em distribuição temporária do WSL, com SHA-256 dos downloads conferido. `npm ci` e build concluídos; 54 arquivos gerados, 52 comparados com o site publicado (`_headers` e `_redirects` não são servidos), 0 diferenças, textos sem considerar fim de linha. Ambiente temporário removido |
| Push | Concluído pelo responsável; branch remota no `1f9a79b` |
| Pull request | [#1](https://github.com/Sinisterzs/deliveryos/pull/1): 10 commits e 102 arquivos (52 novos, 49 modificados, 1 removido), sem conflitos e sem auto-merge. Nenhuma verificação concluída no GitHub; a suíte do Cloudflare ficou em fila, sem execuções |
| Merge | 30/11/2026 às 14:00:42 UTC, com merge commit `ce5898359ca99f5bdd7d01073f499c1e35b158dc`; pais `88cdfeaaff62edc94c0b6bcb3116610902e2889a` e `1f9a79b9edf73e82cfe3d978b1222fcea6c9639b` |
| Conteúdo | Árvore da `main` igual à do `1f9a79b`; `f522e56` presente no histórico; branch `feat/phase8b1-reliability` preservada |
| GitHub após o merge | Nenhum registro de implantação; a suíte do Cloudflare no merge commit estava em fila, sem execuções, na última consulta |
| Site após o merge (somente leitura) | 52 arquivos com bytes iguais aos do pacote enviado pelo Wrangler, antes e depois do merge; implantação `9470d49b` servindo o mesmo conteúdo |
| Cloudflare após o merge | Conferido pelo responsável no painel: implantação automática pausada, evento do `ce58983` ignorado e implantação `9470d49b` preservada |
| Supabase após o merge | Integração com o GitHub **não reconferida** nos painéis. A conferência do responsável antes do merge indicava os dois projetos desconectados. Os bancos não foram acessados |

**Pendente:** o build nativo do Cloudflare a partir da `main` não foi validado (passo 7). O S8 continua aberto como P1 ([PLANO_CORRECOES_9A.md](./PLANO_CORRECOES_9A.md)); a proibição de executar `scripts/provision-demo-accounts.mjs` segue valendo.

As seções **Situação conferida** a **Compatibilidade com a demonstração publicada** registram a análise anterior ao push, sobre o `321bda2`.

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

Passos 1 a 6 concluídos em 30/11/2026; o 7 está pendente. Parar na primeira divergência.

| # | Passo | Conferência | Autorização |
| --- | --- | --- | --- |
| 1 | No Cloudflare, confirmar implantações automáticas de produção pausadas e pré-visualização em **None**. No Supabase, confirmar se há integração com o GitHub | Sem integração que aplique migrations ou publique sozinha | responsável |
| 2 | Commit local dos documentos pendentes | Somente documentos; sem segredos | commit |
| 3 | Consultar a `main` remota | Continua em `88cdfea`; se mudou, refazer esta análise | nenhuma |
| 4 | `git push -u origin feat/phase8b1-reliability` | Nenhuma implantação nova no Cloudflare | push |
| 5 | Abrir pull request para a `main` e revisar | Mesmos commits e arquivos; sem conflito | pull request |
| 6 | Merge com **Create a merge commit** (sem squash nem rebase, para preservar o `f522e56` citado nos documentos e na implantação) | Árvore da `main` igual à da branch; nenhuma implantação nova; produção segue na `9470d49b` | merge |
| 7 | Reativar as implantações automáticas e gerar um build pelo Cloudflare | Variáveis do painel conferidas antes; arquivos publicados iguais aos atuais, sem considerar fim de linha (o pacote atual foi gerado no Windows); `sw.js` com cache `v3`; vitrine e logins | deploy |

O passo 7 é uma decisão separada e pode ficar para depois: até lá, a demonstração continua servida pela implantação `9470d49b`. Confirmar no painel se a reativação sozinha dispara um build; isso não foi verificado.

## Rollback

| Situação | Ação |
| --- | --- |
| Problema antes do merge (situação superada) | Fechar o pull request. Produção e banco não mudam |
| Problema depois do merge, com deploy pausado | `git revert -m 1 ce5898359ca99f5bdd7d01073f499c1e35b158dc` por pull request, com autorização. Produção não muda enquanto a pausa for mantida |
| Build do Cloudflare com defeito (passo 7) | Com o banco na `0023`, **Rollback to this deployment** na `9470d49b` e pausar novamente. Se o esquema tiver mudado, verificar antes a compatibilidade |

**Não voltar à `48c731db` nem publicar o `88cdfea` com o banco na `0023`:** essa versão é incompatível. Voltar a ela exige antes o rollback do banco, que reabre vulnerabilidades e depende de autorização específica. Um revert na `main` seguido de build publicaria essa mesma versão.
