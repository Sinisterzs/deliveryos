# Handoff — Fases 8B.1 a 8B.4 (29/11/2026)

## Estado
- Branch `feat/phase8b1-reliability`. Checkpoint da 8B: commit `efc02f2`; 8B.1 e 8B.2: commit `7124b0b`; 8B.3: commit `e1ef364`; 8B.4 em commit local posterior.
- Nada foi publicado: sem push, deploy ou alteração em projetos Supabase.
- Demonstração tem a `0018` (sem a `0019` a `0023`). Desenvolvimento não tem a `0018` a `0023`.
- **A `main` é incompatível com a `0023`**: ver [DEPLOYMENT.md](./DEPLOYMENT.md), seção 3.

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

## Próximos passos (cada um exige autorização)
1. Validar no desenvolvimento: [DEPLOYMENT.md](./DEPLOYMENT.md), seção 3, incluindo integração e E2E remotos.
2. Aplicar `0019` a `0023` na demonstração, com backup, junto com o frontend atual.
3. Criar o projeto de produção.

## Não verificado
- As migrations `0022` e `0023`, a integração e os E2E remotos nunca rodaram em um projeto Supabase real.

## Pendências
Ver `KNOWN_LIMITATIONS.md` e `PRODUCTION_CHECKLIST.md`.
