# Handoff — Fases 8B.1 a 8B.4 (atualizado em 30/11/2026)

## Estado
- Trabalho feito na branch `feat/phase8b1-reliability`, preservada no `1f9a79b`. Checkpoint da 8B: commit `efc02f2`; 8B.1 e 8B.2: commit `7124b0b`; 8B.3: commit `e1ef364`; 8B.4 e Fase 9A em commits posteriores.
- **Proibido executar `scripts/provision-demo-accounts.mjs` até a resolução do S8** ([PLANO_CORRECOES_9A.md](./PLANO_CORRECOES_9A.md)): ele redefine a senha do SuperAdmin da demonstração.
- Em 29/11/2026 as migrations `0016` a `0023` foram aplicadas no desenvolvimento (Fase 9A), naquela data somente nele. Em 30/11/2026 o commit `f522e56` foi publicado na demonstração, antes do push.
- Demonstração: em 30/11/2026 recebeu o frontend `f522e56` e as migrations `0019` a `0023` ([PLANO_ATUALIZACAO_DEMO.md](./PLANO_ATUALIZACAO_DEMO.md)). Desenvolvimento e demonstração estão na `0023`.
- **Integração concluída em 30/11/2026:** build em Linux aprovado, push e PR #1 integrado à `main` pelo merge commit `ce5898359ca99f5bdd7d01073f499c1e35b158dc` ([PLANO_INTEGRACAO_MAIN.md](./PLANO_INTEGRACAO_MAIN.md)).
- Publicação inalterada: implantação `9470d49b` (`f522e56`) e implantações automáticas do Cloudflare pausadas, conferidas pelo responsável após o merge.
- **A versão anterior (`88cdfea`, implantação `48c731db`) é incompatível com a `0023`**: não voltar a ela. Ver [DEPLOYMENT.md](./DEPLOYMENT.md), seção 3.

## Entregue
| Problema | Correção |
| --- | --- |
| Onboarding sem link de convite após a `0018` | Migration `0019` |
| Onboarding falhava com horários no payload | `0019` |
| Convidado novo não concluía o cadastro | Aguarda confirmação e retorna ao convite |
| Painel sem o vínculo logo após o aceite | `refreshUserDetails` lê a sessão atual |
| Sem recuperação de senha | `/recuperar-senha` e `/redefinir-senha` |
| Erro de consulta parecia lista vazia (Central e Histórico) | Aviso, nova tentativa e indicador de falha |
| Funções de SuperAdmin executáveis por `anon` | Migration `0020` |
| Estabelecimento com proprietário não podia ser excluído | Migration `0021` |
| Testes alteravam ambientes e tenants compartilhados | Bloqueio por padrão, tenants descartáveis e `npm run test:db` |
| Alertas nas dependências de desenvolvimento | `vitest` 4.1.12 |
| `0007` impede banco limpo | `migration repair`; equivalência de schema testada |
| Membros alteravam valores, pagamento e status de pedidos pela API | Migration `0022` |
| Linha do tempo de pedido e auditoria podiam ser forjadas | `0022` |
| Botões de status do Histórico não faziam nada | `useOrderActions`, compartilhado com a Central |
| E2E remotos usavam tenants compartilhados | Dados descartáveis por spec (`e2e/support.ts`) |
| SuperAdmin sem MFA lia e alterava dados | Migration `0023` e verificação de MFA no frontend |
| RPCs de pedido aceitavam chamada sem versão | `0023` |
| Status incompatível com entrega ou retirada | `0023` |
| Pedido novo podia demorar até 30 s na Central | Tempo real somente após a confirmação da inscrição, com nova consulta |
| Numeração dos autenticadores mudava com o uso | Ordem por criação e nomes personalizados |
| Limpeza dos testes remotos parava na primeira falha | Passos isolados; privilégio retirado de todo usuário criado |

## Próximos passos (cada um exige autorização)
1. Validar o build nativo do Cloudflare a partir da `main` e decidir sobre a reativação das implantações automáticas (passo 7 do [PLANO_INTEGRACAO_MAIN.md](./PLANO_INTEGRACAO_MAIN.md)). Até lá, mantê-las pausadas.
2. Resolver o S8 (P1) e seguir os lotes do [PLANO_CORRECOES_9A.md](./PLANO_CORRECOES_9A.md).
3. Criar o projeto de produção.

## Não verificado
- No desenvolvimento: confirmação de cadastro com e-mail real e recuperação de senha de conta sem MFA. Pendências e plano em [PLANO_CORRECOES_9A.md](./PLANO_CORRECOES_9A.md). Resultados em [DEPLOYMENT.md](./DEPLOYMENT.md), seção 3.
- Testes da demonstração (`demo-env` e `user-journey-demo`) não foram executados.
- Build nativo do Cloudflare a partir da `main`.
- Integração dos projetos Supabase com o GitHub: não reconferida nos painéis após o merge.

## Pendências
Ver `KNOWN_LIMITATIONS.md` e `PRODUCTION_CHECKLIST.md`.
