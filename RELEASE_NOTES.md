# Release Notes — DeliveryOS

As Fases 8B a 8B.4 foram publicadas na demonstração em 30/11/2026 (commit `f522e56`) e integradas à `main` no mesmo dia, pelo PR #1. Não há ambiente de produção.

## Fase 8B.4 (demonstração, 30/11/2026)

- SuperAdmin precisa de MFA para ler ou alterar dados da plataforma; sem ele, é levado à tela de verificação (migration `0023`).
- Mudança de status e confirmação de pagamento exigem a versão do pedido. Frontends anteriores deixam de confirmar pagamento.
- Pedidos de retirada não saem para entrega e pedidos de entrega não ficam prontos para retirada.

## Fase 8B.3 (demonstração, 30/11/2026)

- Pedidos, histórico e auditoria deixam de aceitar escrita direta pela API; alterações somente pelas funções do banco (migration `0022`).
- Botões de status no Histórico de Pedidos passam a funcionar.
- Testes E2E remotos usam estabelecimentos e usuários descartáveis.

## Fase 8B.2 (demonstração, 30/11/2026)

- Funções de SuperAdmin deixam de ser chamáveis sem autenticação (migration `0020`).
- Estabelecimento com proprietário pode ser excluído com a chave `service_role` (migration `0021`).
- Onboarding aceita horários de funcionamento enviados no cadastro (correção na `0019`).
- Histórico de Pedidos mostra falha de carga e de atualização, com nova tentativa, e bloqueia o CSV sem dados.
- Testes de integração usam estabelecimentos e usuários descartáveis.
- `vitest` 4.1.12.

## Fase 8B.1 (demonstração, 30/11/2026)

- Onboarding do SuperAdmin volta a gerar o link de convite do proprietário (migration `0019`).
- Cadastro por convite passa a aguardar a confirmação de e-mail e retorna ao próprio convite.
- Painel carrega o novo vínculo logo após o aceite, sem exigir recarregar a página.
- Recuperação de senha em `/recuperar-senha` e `/redefinir-senha`, com MFA quando exigido.
- Central de Pedidos mostra falha de carga e de atualização, com nova tentativa, em vez de "Nenhum pedido".
- Senhas novas exigem 8 caracteres.
- Testes locais de banco e concorrência (`npm run test:db`); testes remotos bloqueados por padrão.

## Fase 8B (demonstração, 30/11/2026)

- Gestão de equipe e convites (token armazenado como hash), proteção do último proprietário.
- Central de Pedidos com contingência de conexão, concorrência otimista e histórico paginado.
- Migration `0018`.

## Fase 8A

- Gestão de catálogo, preços, horários de funcionamento e proteções de pedido (migrations `0016` e `0017`).

## v1.0.0-mvp

- **Fase 1:** Arquitetura multi-tenant, TypeScript strict, Vite, Tailwind CSS e documentação base.
- **Fase 2 + Refinamento:** Vitrine pública dark-studio, personalizador visual de pizza multi-sabor, carrinho e checkout.
- **Fase 3:** Schema PostgreSQL (19+ tabelas), `FORCE ROW LEVEL SECURITY`, Auth, Storage isolado por tenant.
- **Fase 4:** Catálogo real no Supabase, carrinho persistente, checkout atômico (`create_order`) com idempotência e rate limiting.
- **Fase 5 + 5.1:** Painel administrativo completo, Quadro de pedidos em tempo real, comanda 58mm/80mm, CRUD de cardápio, entregas e confirmação explícita de pagamento.
- **Fase 6:** Painel SuperAdmin, MFA AAL2 server-side, onboarding em 6 etapas, planos, assinaturas, financeiro e auditoria imutável.
- **Fase 7:** Hardening de segurança, índice de performance, anonimização LGPD, code-splitting, PWA segura, SEO white-label e documentação operacional.
