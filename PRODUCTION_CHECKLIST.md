# Checklist de Produção — DeliveryOS

## 1. Pré-requisitos Técnicos
- [x] Migrations `0001` a `0023` versionadas e validadas em PostgreSQL local.
- [ ] Projeto Supabase de produção criado e migrations aplicadas (ver `DEPLOYMENT.md`, sem a `0007`).
- [x] `0016` a `0023` aplicadas no desenvolvimento (29/11/2026).
- [x] `0019` a `0023` aplicadas na demonstração, na mesma janela da publicação do `f522e56` (30/11/2026).
- [x] Build em Linux aprovado (Ubuntu 22.04.5, Node 22.16.0, npm 10.9.2) e código integrado à `main` pelo PR #1 (30/11/2026).
- [ ] Build nativo do Cloudflare a partir da `main` validado e decisão sobre as implantações automáticas (pausadas).
- [ ] Produção: frontend atual publicado na mesma janela da `0023` (o `88cdfea` é incompatível).
- [ ] Credenciais pessoais separadas das de teste (S8, P1).
- [ ] Todos os SuperAdmins com MFA cadastrado.
- [x] Testes remotos (integração e E2E) aprovados no desenvolvimento após as migrations (29/11/2026).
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
