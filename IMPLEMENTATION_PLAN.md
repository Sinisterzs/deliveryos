# IMPLEMENTATION_PLAN.md — Plano de Implementação

## Visão Geral das Fases

### Fase 1 — Arquitetura, Documentação e Estrutura Inicial *(Concluída)*
- Definição da arquitetura multi-tenant, modelo de dados (19 tabelas), modelo de segurança e estratégia de deploy.
- Criação dos documentos obrigatórios (`README.md`, `ARCHITECTURE.md`, `IMPLEMENTATION_PLAN.md`, `DATABASE.md`, `SECURITY.md`, `DEPLOYMENT.md`, `.env.example`).
- Estruturação do projeto React + Vite + TypeScript (strict) + Tailwind CSS v4 + React Router + TanStack Query + Zustand + Zod + Vitest + Playwright.
- Criação dos shells de layout, rotas base, utilitários de formatação (`pt-BR`, `BRL`, `America/Sao_Paulo`), store de carrinho isolada por tenant e testes unitários iniciais.

### Fase 2 — Design System, Interface Pública e Cardápio Demonstrativo *(Concluída)*
- Implementação do design system dark/grafite/vermelho/creme para a Campos Pizza.
- Cabeçalho com status aberta/fechada, tempo estimado de entrega, banner principal, carrossel de promoções, categorias, busca e cards de produtos.
- Dados demonstrativos claramente sinalizados como **fictícios / pendentes de confirmação**.

### Fase 3 — Banco de Dados, Migrations, Autenticação e Segurança Multi-Tenant *(Concluída)*
- Criação das migrations SQL versionadas no Supabase para as 19 tabelas, índices, constraints e políticas RLS.
- Implementação de `Supabase Auth`, papéis (`superadmin`, `owner`, `manager`, `staff`) e testes automatizados de isolamento entre tenants.

### Fase 4 — Personalização de Pizzas, Carrinho e Checkout Funcional *(Concluída)*
- Modal completo de personalização (tamanhos Brotinho a Super Gigante, sabores salgados/doces, bordas, adicionais, observações, regra de cálculo configurável).
- Checkout sem cadastro obrigatório (entrega/retirada, pagamento na entrega: dinheiro com troco, cartão, pix).
- Criação atômica de pedido no backend com validação de preços, taxa por bairro, idempotência e geração de `tracking_token`.

### Fase 5 — Painel Administrativo e Gerenciamento de Pedidos em Tempo Real *(Concluída)*
- Dashboard autenticado em `/admin/:slug` com Supabase Realtime + alerta sonoro (após interação inicial do operador) + fallback de reconexão.
- Aceite, cancelamento, transição de status, impressão de comanda, histórico, filtros e métricas reais registradas.
- CRUD completo de cardápio, tamanhos, sabores, bordas, adicionais, promoções, cupons, zonas de entrega, horários e identidade visual.

### Fase 6 — Painel Superadmin e Gerenciamento de Estabelecimentos
- Dashboard em `/superadmin` para cadastro/edição de estabelecimentos, ativação/suspensão, planos, controle manual de assinaturas, vencimentos, receita recorrente contratada, gestores e logs de auditoria.

### Fase 7 — Testes de Segurança, Performance, Responsividade e Publicação
- Testes E2E com Playwright, verificação de segurança cross-tenant, auditoria de acessibilidade/SEO/performance e publicação em Cloudflare Pages + Supabase.
- Publicação em produção ainda pendente.

### Fase 8A — Catálogo e Horários *(Concluída)*
- Gestão de catálogo, preços e horários de funcionamento; proteções de pedido (migrations `0016` e `0017`).

### Fase 8B — Equipe e Confiabilidade de Pedidos *(Implementada)*
- Convites com hash, proteção do último proprietário, contingência de conexão e concorrência otimista (migration `0018`).

### Fase 8B.1 — Correções de Retomada *(Validada localmente)*
- Onboarding com link de convite (`0019`), aceite de convite, recuperação de senha, erros na Central de Pedidos e testes isolados de banco e concorrência.
- Pendente na época: aplicar migrations nos ambientes remotos e validar com Supabase real.

### Fase 8B.2 — Estabilização antes da integração remota *(Validada localmente)*
- Privilégios de SuperAdmin (`0020`), exclusão de estabelecimento (`0021`), erros no Histórico de Pedidos, integração com tenants descartáveis e dependências atualizadas.

### Fase 8B.3 — Integridade dos Pedidos *(Validada localmente)*
- Escrita de pedidos somente por RPC (`0022`), testes de segurança por papel, ações no Histórico de Pedidos e E2E remotos isolados.
- Pendente na época: aplicar a `0022` e executar integração e E2E remotos.

### Fase 8B.4 — MFA e Regras de Pedido *(Validada localmente)*
- MFA em todo privilégio de SuperAdmin, versão obrigatória e status compatível com entrega ou retirada (`0023`).
- Pendente na época: aplicar a `0023` junto com o frontend atual e validar em Supabase real.

### Situação em 30/11/2026
- Migrations até a `0023` em desenvolvimento e demonstração; integração e E2E remotos executados no desenvolvimento; frontend publicado na demonstração e código integrado à `main` (PR #1).
- Validações e correções pendentes: [PLANO_CORRECOES_9A.md](./PLANO_CORRECOES_9A.md).

---

## Pendências Comerciais e Visuais (Campos Pizza)

Os itens abaixo não devem ser inventados e aguardam confirmação do cliente antes/durante as próximas fases:
1. **Prints de referência visual:** Os prints mencionados no briefing não estavam anexados ou presentes no diretório. Necessário envio para fidelidade visual na Fase 2.
2. **Preços oficiais:** Todos os preços demonstrativos serão explicitamente marcados como fictícios/pendentes de confirmação.
3. **Regra comercial de múltiplos sabores:** O sistema suportará configuração pelo administrador sem presumir a regra da Campos Pizza.
4. **Dados operacionais reais:** Endereço completo em Camboriú/SC, telefone/WhatsApp oficial, horários de funcionamento, taxas por bairro e fotografias oficiais dos produtos.
