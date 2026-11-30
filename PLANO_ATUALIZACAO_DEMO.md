# Plano de atualização coordenada — demonstração

Preparado em 29/11/2026 e **executado em 30/11/2026**, com autorização, somente na demonstração. Alvos: Supabase `avukyvswquwluxuzogrg` e `https://deliveryos.pages.dev` (Cloudflare Pages). Reverter exige autorização específica. As duas lojas permanecem sem receber pedidos.

## Execução em 30/11/2026

| Passo | Resultado |
| --- | --- |
| Backup antes das migrations | `backups/demo-pre-0019-20261130-0907.dump`, SHA-256 `D7B59520434A2F563E52C303369EBEACEEE48660609AEB43B3DECA972CF66EFD`; restauração e ensaio aprovados |
| Rollback gerado | `backups/demo-rollback-0019-0023-20261130-0907.sql`, SHA-256 `1733CAD796F79B9F0D956B3654204D9AA9ECF270D3258BA070A01CA73767E4BB`. Não executado |
| Publicação | Implantação `9470d49b`, commit `f522e56`, enviada pelo Wrangler. Sem push; login encerrado ao final. Destino de rollback previsto: `48c731db` (`88cdfea`), válido somente antes das migrations; com a `0023`, é incompatível |
| Site antes das migrations | Arquivos iguais aos compilados; vitrine, proprietário e operador sem erros; MFA confirmado pelo responsável com os dois fatores |
| Migrations | `0019` a `0023` aplicadas; histórico com 23 registros |
| Esquema | Sem diferenças em relação ao catálogo do desenvolvimento (791 objetos) |
| Acesso | 27 tabelas com RLS; `anon` e `authenticated` sem escrita nas tabelas de pedidos e auditoria; `anon` não executa as RPCs de SuperAdmin |
| MFA | Com `aal1`, o SuperAdmin vê somente o próprio perfil e os dados públicos, não altera dados e as RPCs privilegiadas recusam; com `aal2` (simulado em transação desfeita), o acesso volta |
| Painel SuperAdmin | Conferido pelo responsável no site publicado, já com a `0023`: acesso com MFA e páginas sem erros. Ao final, nenhuma sessão aberta |
| Dados | Nenhuma linha alterada pelas migrations ou pelas verificações |

Não verificado: criação de estabelecimento com link do proprietário, operações de pedido (não há pedidos na demonstração) e a troca automática do service worker antigo no site publicado.

Atualização posterior, na mesma data: a `main` recebeu o código publicado pelo PR #1 ([PLANO_INTEGRACAO_MAIN.md](./PLANO_INTEGRACAO_MAIN.md)). As implantações automáticas continuam pausadas.

As seções abaixo registram o estado e o plano anteriores à execução.

## Estado conferido

| Item | Situação |
| --- | --- |
| Frontend publicado | Igual ao commit `88cdfea` (`main`): 35 de 35 arquivos de `assets` com mesmo nome e conteúdo; `index.html`, `sw.js` e arquivos estáticos iguais. Usa somente a demonstração e a chave `anon` |
| Cloudflare Pages | Informado pelo responsável: integração GitHub `Sinisterzs/deliveryos`, projeto `deliveryos`, branch de produção `main`, commit publicado `88cdfea`, implantações automáticas pausadas, domínio `deliveryos.pages.dev` |
| Banco | `0001` a `0018`; nenhum pedido; lojas bloqueadas |
| Backup | `backups/demo-pre-0019-20261129-2316.dump`, SHA-256 `5B06F4CF74781F3E210BEBEF5EADB4FE9E9D63DD621836CA15C593C6EAF82B3B`. Cobre `public` e o histórico de migrations; não cobre usuários do Auth nem arquivos |
| Restauração de teste | Completa, em PostgreSQL 17 local: 28 tabelas com contagem e conteúdo iguais |
| Ensaio de `0019` a `0023` | Na cópia restaurada: esquema final igual ao do desenvolvimento; nenhum dado alterado |
| Rollback | `backups/demo-rollback-0019-0023-20261129-2316.sql`, SHA-256 `1733CAD796F79B9F0D956B3654204D9AA9ECF270D3258BA070A01CA73767E4BB`. Ensaiado: esquema volta ao da demonstração e dados preservados |
| Dry-run remoto | Somente `0019` a `0023`; histórico inalterado |
| Sessões | As 15 sessões antigas do SuperAdmin e do operador foram revogadas |
| Candidato | Commit mais recente de `feat/phase8b1-reliability` com a correção do service worker. O código da aplicação é o do `d6a4158`; mudou o `public/sw.js`. Compilar na janela com as variáveis públicas da demonstração |
| Service worker | Corrigido: em `/assets/` só guarda resposta `200` do tipo esperado (JavaScript, CSS, imagem ou fonte); cache `deliveryos-static-v3`. Testes em `e2e/sw-cache.spec.ts`. Atualização, rollback e nova atualização conferidos com os builds reais, em servidor local sem acesso externo |

Nas três comparações de esquema, a única divergência é a escrita do valor padrão de `orders.tracking_token` com ou sem o prefixo `extensions.`, efeito do caminho de busca da cópia local.

## Compatibilidade

| Frontend | Banco | Resultado |
| --- | --- | --- |
| Publicado (`88cdfea`) | `0018` (hoje) | Funciona com os defeitos próprios da versão |
| Publicado (`88cdfea`) | `0023` | **Incompatível:** confirmação de pagamento falha e SuperAdmin sem MFA perde o acesso administrativo |
| Candidato | `0018` | Pela leitura das migrations, falta somente o link do proprietário no onboarding (`0019`). Não testado em um projeto Supabase |
| Candidato | `0023` | Validado no desenvolvimento |

Por isso a ordem é **frontend primeiro, migrations em seguida**.

## Antes da janela

> **Registro histórico:** os passos desta seção e de **Janela de atualização** foram executados ou superados em 30/11/2026. Não repetir. Nelas, "`main`" significa o `88cdfea`, anterior ao PR #1.

1. No painel do Cloudflare, em **Deployments**, anotar a implantação do `88cdfea`: é o destino do rollback.
2. Em **Settings > Build > Branch control**, conferir que a branch de pré-visualização está em **None** antes de qualquer push.
3. **MFA do SuperAdmin:** concluído em 30/11/2026, pelo frontend local ligado somente à demonstração. Dois fatores verificados e nomeados (`Principal DEMO` e `Reserva DEMO`), ambos usados depois do cadastro; nenhuma sessão aberta ao final. Confirmado no banco.

Com o MFA ativo, o site publicado (`88cdfea`) passa a exigir o código no SuperAdmin e usa o primeiro fator devolvido pelo Auth, sem opção de escolha. Se um código for recusado nele, usar o do outro autenticador.

## Janela de atualização

Não cadastrar estabelecimentos entre os passos 3 e 6.

1. **Conferir:** lojas bloqueadas, nenhum pedido; novo backup com restauração e ensaio; dry-run listando somente `0019` a `0023`.
2. **Compilar** o candidato com as variáveis públicas da demonstração e repetir as verificações do pacote.
3. **Publicar** com autorização, enviando a pasta compilada: `npx wrangler pages deploy <pasta dist> --project-name=deliveryos --branch=main`. A documentação do Cloudflare permite o envio direto pelo Wrangler em projeto com integração Git e implantações automáticas pausadas. O Wrangler não está instalado; o login é feito pelo responsável.
4. **Verificar o site:** arquivos publicados iguais aos compilados, `sw.js` com cache `v3`, projeto Supabase correto, vitrine abrindo e login do proprietário.
5. **Conferir o MFA:** entrar como SuperAdmin no site publicado com cada um dos dois fatores.
6. **Aplicar** com autorização: `npx --no-install supabase db push --skip-vault --db-url <conexão da demonstração>`, sem `--include-seed`, `--include-all` ou `--include-roles`, conferindo a lista antes de confirmar. A senha fica somente em variável de ambiente.
7. **Verificar:** histórico até a `0023`; esquema igual ao do desenvolvimento; lojas bloqueadas; SuperAdmin com MFA, proprietário e operador acessando; vitrine abrindo.

Depois da publicação, a `main` no GitHub continua no `88cdfea`. Manter as implantações automáticas pausadas até a `main` receber o mesmo código (push e merge exigem autorização própria). Disparar um build pelo Cloudflare antes disso publicaria a versão antiga, com as variáveis do painel.

Os testes automatizados da demonstração criam contas e estabelecimentos temporários; executá-los exige autorização própria.

## Rollback

> **Atenção:** tabela preparada antes da execução. "`main`" e "implantação anotada" significam o `88cdfea` e a `48c731db`, **incompatíveis com a `0023`**. Não voltar a elas sem antes reverter o banco, com autorização específica. O destino de rollback conhecido do frontend, compatível com a `0023`, é a `9470d49b`; se o esquema mudar, verificar novamente a compatibilidade. Reverter as migrations `0022` ou `0023` **reabre vulnerabilidades** e não é o procedimento recomendado para recuperar o frontend.

Parar na primeira divergência. Nenhum rollback é automático.

| Situação | Ação |
| --- | --- |
| Publicação com defeito, antes das migrations | No Cloudflare, **Deployments** > menu da implantação anotada > **Rollback to this deployment**. Banco inalterado |
| Uma migration falha | Parar, guardar o erro e conferir o histórico. Manter o frontend candidato, compatível com o estado parcial pela leitura das migrations (não ensaiado). Não repetir sem entender a causa |
| Defeito no frontend depois das migrations | Preferir correção e nova publicação, mantendo o banco |
| Necessidade de voltar à `main` depois das migrations | 1) executar o SQL de rollback na demonstração; 2) voltar a implantação no Cloudflare; 3) conferir histórico em `0018`. **Reabre** a escrita direta em pedidos e o privilégio de SuperAdmin sem MFA |
| Dados corrompidos | Restaurar o backup somente por decisão do responsável: dados posteriores a ele são perdidos |

O rollback ensaiado reverte as cinco migrations juntas; a reversão de apenas uma não foi ensaiada. Fatores MFA cadastrados permanecem após o rollback.

Voltar ao `88cdfea` traz de volta o service worker antigo. Cada service worker apaga o cache da outra versão ao ativar, e a página recarrega sozinha. Uma aba que ainda peça um arquivo removido pode guardar HTML no cache antigo; a nova publicação da correção descarta esse cache.
