# Limitações Conhecidas — DeliveryOS (MVP)

1. **Infraestrutura Gratuita:** o projeto atual utiliza Supabase Free Tier (sem backups automáticos/PITR e com limites de conexões simultâneas).
2. **Pagamentos:** não há integração automática com gateway de pagamento/cartão nesta versão; pagamentos são na entrega/retirada e confirmados manualmente no painel.
3. **SEO em SPA:** metadados dinâmicos são atualizados via JavaScript no cliente (`useDocumentMeta`); crawlers que não executam JS verão os metadados base de `index.html`.
4. **Jurídico:** `/privacidade` e `/termos` são modelos técnicos editáveis que exigem revisão jurídica antes do lançamento comercial.
