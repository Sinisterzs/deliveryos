# DeliveryOS

Plataforma SaaS multi-tenant de delivery próprio, comercializável por assinatura mensal para restaurantes e pizzarias.

Primeiro estabelecimento demonstrativo: **Campos Pizza** (Camboriú/SC).

---

## Stack Tecnológica

- **Frontend:** React 19, Vite 6, TypeScript (strict), Tailwind CSS v4, Lucide React
- **Roteamento e Estado:** React Router v7, TanStack Query v5, Zustand v5 (carrinho por tenant)
- **Formulários e Validação:** React Hook Form + Zod
- **Backend / BaaS:** Supabase (PostgreSQL, Auth, Realtime, Storage)
- **Hospedagem Frontend:** Cloudflare Pages
- **Testes:** Vitest + Testing Library + Playwright

---

## Arquitetura de Rotas

| Rota | Descrição |
| --- | --- |
| `/loja/:slug` | Vitrine pública e identidade do estabelecimento |
| `/loja/:slug/cardapio` | Cardápio completo, categorias, busca e personalização |
| `/loja/:slug/carrinho` | Carrinho persistente isolado por estabelecimento |
| `/loja/:slug/checkout` | Checkout sem cadastro obrigatório (entrega/retirada) |
| `/loja/:slug/pedido/:token` | Acompanhamento do pedido em tempo real por token seguro |
| `/admin/:slug` | Painel administrativo do estabelecimento (autenticado) |
| `/superadmin` | Painel exclusivo do proprietário da plataforma |
| `/login` | Acesso administrativo |
| `/convite/:token` | Aceite de convite de equipe |
| `/recuperar-senha`, `/redefinir-senha` | Recuperação de senha |

---

## Estrutura do Projeto

```text
DeliveryOS/
├── docs & specs/
│   ├── ARCHITECTURE.md
│   ├── DATABASE.md
│   ├── DEPLOYMENT.md
│   ├── IMPLEMENTATION_PLAN.md
│   ├── SECURITY.md
│   └── README.md
├── public/                 # _redirects (Cloudflare SPA), _headers, favicon
├── supabase/               # config.toml, migrations/, functions/, seed.sql
├── e2e/                    # Testes end-to-end Playwright
└── src/
    ├── app/                # Router, providers, App root
    ├── components/         # Layouts (Storefront/Admin/SuperAdmin) e feedback
    ├── config/             # Constantes (pt-BR, America/Sao_Paulo) e env (Zod)
    ├── features/           # Módulos por domínio (storefront, admin, superadmin, tenant)
    ├── lib/                # Utilitários (format, pricing preview, supabase client, cn)
    ├── stores/             # Zustand cart store isolado por tenantSlug
    ├── styles/             # Tailwind CSS v4 + tokens CSS white-label
    ├── test/               # Testes unitários e de integração (Vitest)
    └── types/              # Tipos de domínio e placeholder do schema Supabase
```

---

## Setup Local

1. Instale as dependências:
   ```bash
   npm install
   ```
2. Copie `.env.example` para `.env.local` e preencha apenas variáveis públicas (`VITE_*`) quando o projeto Supabase estiver provisionado:
   ```bash
   cp .env.example .env.local
   ```
3. Inicie o servidor de desenvolvimento:
   ```bash
   npm run dev
   ```

### Comandos Disponíveis

| Comando | Finalidade |
| --- | --- |
| `npm run dev` | Servidor de desenvolvimento Vite |
| `npm run build` | Verificação de tipos (`tsc -b`) + build de produção |
| `npm run typecheck` | Verificação estrita TypeScript sem emitir arquivos |
| `npm run lint` | Análise estática ESLint |
| `npm run test` | Execução dos testes unitários (Vitest) |
| `npm run test:db` | Migrations, RPCs e concorrência em PostgreSQL local descartável |
| `npm run test:integration` | Integração remota (bloqueada por padrão) |
| `npm run test:e2e` | E2E locais (Playwright); specs remotas bloqueadas por padrão |

Detalhes em [TESTING.md](./TESTING.md).

---

## Documentação

- [ARCHITECTURE.md](./ARCHITECTURE.md) — Arquitetura multi-tenant, white-label, estado e fluxo de dados
- [IMPLEMENTATION_PLAN.md](./IMPLEMENTATION_PLAN.md) — Plano detalhado das fases e pendências
- [TESTING.md](./TESTING.md) — Gates locais e testes remotos
- [HANDOFF_FASE_8B1.md](./HANDOFF_FASE_8B1.md) — Estado atual e próximos passos
- [DATABASE.md](./DATABASE.md) — Modelo relacional (19 tabelas), constraints, índices e RLS
- [SECURITY.md](./SECURITY.md) — Isolamento multi-tenant, RBAC, anti-fraude de preços e LGPD
- [DEPLOYMENT.md](./DEPLOYMENT.md) — Deploy em Cloudflare Pages e Supabase

---

## Progresso das Fases

| Fase | Escopo | Status |
| --- | --- | --- |
| Fase 1 | Arquitetura, documentação e estrutura inicial | Concluída |
| Fase 2 | Design system, interface pública e cardápio demonstrativo | Concluída |
| Fase 3 | Banco de dados, migrations, autenticação e segurança multi-tenant | Concluída |
| Fase 4 | Personalização de pizzas, carrinho e checkout funcional | Concluída |
| Fase 5 | Painel administrativo e gerenciamento de pedidos em tempo real | Concluída |
| Fase 6 | Painel superadmin e gerenciamento de estabelecimentos | Concluída |
| Fase 7 | Segurança, performance e responsividade | Concluída; publicação em produção pendente |
| Fase 8A | Catálogo, preços, horários e proteções de pedido | Concluída |
| Fase 8B / 8B.1 / 8B.2 / 8B.3 / 8B.4 | Equipe, convites, recuperação de senha, confiabilidade de pedidos e estabilização | Aplicada em desenvolvimento e demonstração e integrada à `main` (30/11/2026); há validações pendentes e não há produção |
