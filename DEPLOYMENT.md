# DEPLOYMENT.md — Guia de Implantação

> **Nota:** Nenhuma credencial ou ambiente de produção está provisionado nesta Fase 1. Este documento define o padrão operacional para as fases seguintes.

---

## 1. Frontend — Cloudflare Pages

- **Diretório raiz:** `/`
- **Comando de build:** `npm run build`
- **Diretório de saída:** `dist`
- **Versão do Node:** `20.x` ou superior (`22.x` / `24.x`)
- **Roteamento SPA:** Garantido por `public/_redirects` (`/* /index.html 200`).
- **Headers de Segurança:** Configurados em `public/_headers` (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`).

### Variáveis de Ambiente no Cloudflare Pages
Configurar apenas variáveis públicas:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `VITE_APP_ENV` (`staging` ou `production`)
- `VITE_DEFAULT_TENANT_SLUG`
- `VITE_APP_TIMEZONE` (`America/Sao_Paulo`)

---

## 2. Backend — Supabase

1. **Migrations:** Aplicar via `supabase db push` a partir de `supabase/migrations/`.
2. **Edge Functions:** Publicar via `supabase functions deploy` utilizando secrets configurados exclusivamente no painel/CLI do Supabase (`SUPABASE_SERVICE_ROLE_KEY` nunca vai para o frontend).
3. **Storage:** Criar bucket com prefixo por `tenant_id` e políticas RLS impedindo sobrescrita entre estabelecimentos.
4. **Realtime:** Habilitar publicação para `orders` e `order_status_history` com filtros por `tenant_id`.
5. **Auth:** Configurar Site URL e Redirect URLs para os domínios de staging e produção no Cloudflare Pages.

---

## 3. Checklist Pré-Publicação (Fase 7)
- [ ] `npm run typecheck`, `npm run lint`, `npm run test` e `npm run build` sem erros.
- [ ] Testes E2E Playwright aprovados.
- [ ] Testes de isolamento multi-tenant aprovados.
- [ ] Backup automático habilitado no Supabase.
- [ ] Verificação de cabeçalhos HTTP e política de privacidade LGPD publicada.
