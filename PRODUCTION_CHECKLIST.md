# Checklist de Produção — DeliveryOS

## 1. Pré-requisitos Técnicos
- [x] Migrations `0001` a `0014` aplicadas e sincronizadas no Supabase.
- [x] `FORCE ROW LEVEL SECURITY` ativo em todas as tabelas.
- [x] `SUPABASE_SERVICE_ROLE_KEY` ausente do frontend e do bundle `dist/`.
- [x] MFA (TOTP AAL2) obrigatório no backend para operações privilegiadas do SuperAdmin.
- [x] Cabeçalhos HTTP de segurança (`public/_headers`) e redirecionamento SPA (`public/_redirects`) configurados.
- [ ] Configurar URLs autorizadas (Site URL e Redirect URLs) no Supabase Auth para o domínio final.
- [ ] Configurar variáveis públicas (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`) no Cloudflare Pages.

## 2. Checklist Comercial — Campos Pizza (`campos-pizza`)
> **Status atual:** `accepting_orders = false` (somente demonstração). Não habilitar pedidos reais sem confirmação formal do proprietário.

- [ ] Confirmar preços oficiais de todos os tamanhos e sabores (atualmente apenas Brotinho, Broto, Média e Combo Super Gigante têm preço confirmado).
- [ ] Confirmar regra de precificação multi-sabor (`Maior valor entre sabores` ou `Média`).
- [ ] Confirmar taxas de entrega por bairro e pedido mínimo.
- [ ] Confirmar horários de funcionamento e formas de pagamento aceitas.
- [ ] Realizar revisão jurídica da Política de Privacidade (`/privacidade`) e Termos de Uso (`/termos`) com CNPJ/Razão Social.
