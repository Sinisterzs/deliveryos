# ARCHITECTURE.md — Arquitetura do Sistema DeliveryOS

## 1. Visão Geral

O **DeliveryOS** é uma plataforma SaaS multi-tenant de delivery próprio para restaurantes e pizzarias. Uma única base de código frontend e um único banco de dados PostgreSQL (Supabase) atendem múltiplos estabelecimentos com isolamento rigoroso de dados, identidade visual personalizável (white-label) e operação em tempo real.

---

## 2. Arquitetura Multi-Tenant

### 2.1 Estratégia de Isolamento
- **Modelo:** Banco compartilhado com coluna discriminadora `tenant_id` em todas as tabelas pertencentes a estabelecimentos.
- **Imposição:** Row Level Security (RLS) habilitada e forçada no PostgreSQL. Nenhuma consulta de estabelecimento depende apenas de filtro no frontend.
- **Roteamento:** O identificador público do estabelecimento na URL é `:slug` (ex.: `/loja/campos-pizza`). A arquitetura também está preparada para resolução futura por domínio customizado.

### 2.2 White-Label e Tema Dinâmico
- `TenantThemeProvider` injeta variáveis CSS (`--tenant-bg`, `--tenant-surface`, `--tenant-surface-elevated`, `--tenant-primary`, `--tenant-primary-hover`, `--tenant-text`, `--tenant-text-muted`, `--tenant-border`) no escopo da loja.
- Para a **Campos Pizza**, a paleta padrão segue a direção artística: preto e grafite predominantes, vermelho vibrante de destaque, branco e creme para contraste.

---

## 3. Hierarquia de Rotas e Shells

- **`StorefrontShell`** (`/loja/:slug/*`): Cabeçalho da loja, indicador aberta/fechada, previsão de entrega, navegação de cardápio/carrinho e rodapé com política de privacidade (LGPD).
- **`AdminShell`** (`/admin/:slug`): Área autenticada para membros do estabelecimento (`owner`, `manager`, `staff`).
- **`SuperAdminShell`** (`/superadmin`): Área restrita ao proprietário da plataforma (`superadmin`).

---

## 4. Separação de Estado no Frontend

1. **Estado de Servidor (TanStack Query):**
   - Catálogo, configurações do tenant, zonas de entrega, pedidos e métricas.
   - Reconciliação automática com **Supabase Realtime**: se a conexão WebSocket cair, o cliente executa refetch ao reconectar para evitar perda de pedidos.
2. **Estado de Carrinho (Zustand):**
   - Armazenado em `cartsByTenant[tenantSlug]` para evitar vazamento de itens entre lojas diferentes.
   - Contém apenas seleções do usuário e **preços de pré-visualização**. Nunca é fonte de verdade financeira nem banco de dados de produção.
3. **Formulários (React Hook Form + Zod):**
   - Validação estrita no cliente espelhada por validação idêntica no backend (Edge Functions / SQL RPCs).

---

## 5. Motor de Cálculo de Pizzas e Integridade Financeira

- **Regra Configurável:** Cada estabelecimento define em `tenants.pizza_pricing_rule` como pizzas com múltiplos sabores são precificadas (ex.: `highest_flavor` para maior valor entre os sabores, `average_flavor` para média aritmética).
- **Não Presunção:** A regra comercial oficial da Campos Pizza não é presumida no código; permanece configurável pelo administrador.
- **Autoridade do Backend:** O frontend exibe apenas uma prévia (`calculatePizzaPreviewCents`). No checkout, uma função transacional no backend recalcula todos os valores em centavos inteiros a partir das tabelas do banco (`flavor_prices`, `crusts`, `extras`, `coupons`, `delivery_zones`), ignorando preços enviados pelo cliente.

---

## 6. Ciclo de Vida da Assinatura

Estados previstos em `subscriptions`: `trial`, `active`, `past_due`, `suspended`, `cancelled`.

- Quando um estabelecimento está **suspenso** (`suspended`) ou com assinatura inativa:
  - A criação de novos pedidos é bloqueada no backend e sinalizada na vitrine.
  - Os dados históricos não são apagados.
  - O acompanhamento de pedidos já existentes (`/loja/:slug/pedido/:token`) continua funcionando normalmente.

---

## 7. Convenções Transversais

- **Moeda:** Todos os valores monetários são armazenados como inteiros em centavos (`integer`) no banco e formatados via `Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })`.
- **Fuso Horário:** `America/Sao_Paulo` para exibição, cálculo de horário de funcionamento e filtros de período.
- **Idioma:** Português Brasileiro (`pt-BR`).
