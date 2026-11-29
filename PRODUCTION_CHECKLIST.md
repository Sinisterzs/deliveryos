# Checklist de Produção — DeliveryOS

## 1. Pré-requisitos Técnicos
- [x] Migrations `0001` a `0022` versionadas e validadas em PostgreSQL local.
- [ ] Projeto Supabase de produção criado e migrations aplicadas (ver `DEPLOYMENT.md`, sem a `0007`).
- [ ] `0018` a `0022` aplicadas no desenvolvimento; `0019` a `0022` aplicadas na demonstração.
- [ ] Exigir MFA do SuperAdmin na escrita direta de catálogo, cupons, taxas e estabelecimentos (ver `KNOWN_LIMITATIONS.md`).
- [ ] Testes remotos (integração e E2E) aprovados após as migrations.
- [x] `FORCE ROW LEVEL SECURITY` ativo nas tabelas.
- [x] `SUPABASE_SERVICE_ROLE_KEY` ausente do frontend e do bundle.
- [x] MFA (TOTP AAL2) obrigatório no backend para operações privilegiadas do SuperAdmin.
- [x] Cabeçalhos HTTP (`public/_headers`) e redirecionamento SPA (`public/_redirects`) configurados no repositório.
- [ ] Site URL e Redirect URLs (`/convite/**`, `/redefinir-senha`) no Supabase Auth.
- [ ] SMTP próprio configurado; convite e recuperação de senha testados com e-mail real.
- [ ] Variáveis públicas no Cloudflare Pages e domínio definitivo.
- [ ] Backup automático e restauração testada.
- [ ] Monitoramento de erros.

## 2. Checklist Comercial — Campos Pizza (`campos-pizza`)
> **Status atual:** `accepting_orders = false` (somente demonstração). Não habilitar pedidos reais sem confirmação formal do proprietário.

- [ ] Confirmar preços oficiais de todos os tamanhos e sabores (atualmente apenas Brotinho, Broto, Média e Combo Super Gigante têm preço confirmado).
- [ ] Confirmar regra de precificação multi-sabor (`Maior valor entre sabores` ou `Média`).
- [ ] Confirmar taxas de entrega por bairro e pedido mínimo.
- [ ] Confirmar horários de funcionamento e formas de pagamento aceitas.
- [ ] Realizar revisão jurídica da Política de Privacidade (`/privacidade`) e Termos de Uso (`/termos`) com CNPJ/Razão Social.
