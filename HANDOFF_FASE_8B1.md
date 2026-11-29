# Handoff — Fases 8B.1 e 8B.2 (29/11/2026)

## Estado
- Branch `feat/phase8b1-reliability`. Checkpoint da 8B: commit `efc02f2`. 8B.1 e 8B.2 em commit local posterior.
- Nada foi publicado: sem push, deploy ou alteração em projetos Supabase.
- Demonstração tem a `0018` (sem a `0019` a `0021`). Desenvolvimento não tem a `0018` a `0021`.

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

## Próximos passos (cada um exige autorização)
1. Validar no desenvolvimento: [DEPLOYMENT.md](./DEPLOYMENT.md), seção 3.
2. Restringir a alteração direta de pedidos (ver [KNOWN_LIMITATIONS.md](./KNOWN_LIMITATIONS.md)).
3. Aplicar `0019` a `0021` na demonstração, com backup.
4. Criar o projeto de produção.

## Pendências
Ver `KNOWN_LIMITATIONS.md` e `PRODUCTION_CHECKLIST.md`.
