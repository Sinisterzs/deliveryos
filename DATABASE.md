# DATABASE.md — Modelo Relacional e Segurança de Dados

Todos os valores monetários são armazenados como inteiros em centavos (`integer`, sufixo `_cents`). Datas e horários usam `timestamptz` (UTC no banco, exibidos em `America/Sao_Paulo`).

---

## 1. Tabelas Planejadas (19 Tabelas)

| # | Tabela | Escopo | Finalidade Principal |
| --- | --- | --- | --- |
| 1 | `tenants` | Global | Estabelecimentos, `slug` único, tema white-label, `pizza_pricing_rule`, status manual aberta/fechada |
| 2 | `profiles` | Global | Perfil básico vinculado a `auth.users(id)` |
| 3 | `tenant_members` | Tenant | Vínculo usuário ↔ estabelecimento com papel (`owner`, `manager`, `staff`) |
| 4 | `subscriptions` | Tenant | Plano, status (`trial`, `active`, `past_due`, `suspended`, `cancelled`), valor contratado em centavos, vencimento |
| 5 | `categories` | Tenant | Categorias do cardápio com ordenação e disponibilidade |
| 6 | `products` | Tenant | Produtos gerais (bebidas, combos, sobremesas, pizzas prontas), preço base em centavos, imagem |
| 7 | `pizza_sizes` | Tenant | Tamanhos (ex.: Brotinho 20cm/2 fatias/1 sabor até Super Gigante 45cm/16 fatias/4 sabores) |
| 8 | `pizza_flavors` | Tenant | Sabores salgados e doces, descrição, ingredientes, disponibilidade |
| 9 | `flavor_prices` | Tenant | Preço específico por par `(flavor_id, size_id)` em centavos |
| 10 | `crusts` | Tenant | Bordas recheadas com preço adicional em centavos |
| 11 | `extras` | Tenant | Adicionais extras com preço em centavos |
| 12 | `promotions` | Tenant | Banners e promoções exibidos no carrossel da vitrine |
| 13 | `coupons` | Tenant | Cupons de desconto (percentual ou fixo em centavos), validade e limite de uso |
| 14 | `delivery_zones` | Tenant | Bairros atendidos, taxa de entrega em centavos, pedido mínimo e tempo estimado |
| 15 | `business_hours` | Tenant | Horários de funcionamento por dia da semana (`0-6`) |
| 16 | `orders` | Tenant | Pedidos, `tracking_token` único, `idempotency_key`, tipo (`delivery`/`pickup`), pagamento, totais em centavos |
| 17 | `order_items` | Tenant | Snapshot imutável dos itens comprados (nome, sabores, borda, adicionais, regra aplicada, preço unitário/total) |
| 18 | `order_status_history` | Tenant | Histórico imutável de transições de status com `timestamptz` e autor |
| 19 | `audit_logs` | Global/Tenant | Registro de ações administrativas e de superadmin sem exposição desnecessária de PII |

---

## 2. Integridade e Regras Críticas

- **Imutabilidade do Pedido:** `order_items` grava cópia textual e monetária no momento da compra; alterações futuras no cardápio não alteram pedidos passados.
- **Anti-duplicação:** `UNIQUE (tenant_id, idempotency_key)` em `orders`.
- **Rastreamento Seguro:** `tracking_token` gerado com alta entropia (`gen_random_bytes(24)` em hex/base64url), permitindo consulta pública apenas daquele pedido específico via RPC controlada, sem expor dados de outros clientes.
- **Escrita somente por RPC (`0022`):** `anon` e `authenticated` têm apenas leitura, sujeita à RLS, em `orders`, `order_items`, `order_status_history`, `audit_logs`, `tenant_order_counters` e `order_rate_limits`.
- **Máquina de Estados de Pedido:** as RPCs exigem a versão do pedido; `ready_for_pickup` vale somente para retirada e `out_for_delivery` somente para entrega (`0023`).
  - `pending_confirmation` → `confirmed` | `cancelled`
  - `confirmed` → `preparing` | `cancelled`
  - `preparing` → `ready_for_pickup` | `out_for_delivery` | `cancelled`
  - `ready_for_pickup` → `delivered` | `cancelled`
  - `out_for_delivery` → `delivered` | `cancelled`

---

## 3. Política de Row Level Security (RLS)

- **Padrão:** `ENABLE ROW LEVEL SECURITY` e `FORCE ROW LEVEL SECURITY` em todas as tabelas.
- **Funções auxiliares (`SECURITY DEFINER`):**
  - `is_superadmin()`: perfil marcado como SuperAdmin **e** sessão AAL2 (`0023`).
  - `has_tenant_role(p_tenant_id uuid, p_roles text[])`: verifica vínculo ativo em `tenant_members`.
- **Leitura pública controlada:** Apenas dados públicos de catálogo, horários, zonas de entrega e promoções de tenants ativos. `orders` e `order_items` **nunca** são listáveis publicamente via `SELECT` direto; o acompanhamento público usa exclusivamente a função RPC `get_order_by_token(p_slug, p_token)`.
