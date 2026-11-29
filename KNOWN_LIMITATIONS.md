# Limitações Conhecidas — DeliveryOS

1. **Infraestrutura Gratuita:** o projeto atual utiliza Supabase Free Tier (sem backups automáticos/PITR e com limites de conexões simultâneas).
2. **Pagamentos:** não há integração automática com gateway de pagamento/cartão nesta versão; pagamentos são na entrega/retirada e confirmados manualmente no painel.
3. **SEO em SPA:** metadados dinâmicos são atualizados via JavaScript no cliente (`useDocumentMeta`); crawlers que não executam JS verão os metadados base de `index.html`.
4. **Jurídico:** `/privacidade` e `/termos` são modelos técnicos editáveis que exigem revisão jurídica antes do lançamento comercial.
5. **Alerta de pedidos:** som e aviso funcionam somente com a Central de Pedidos aberta.
6. **Alteração direta de pedidos (segurança):** a política `orders_tenant_update` (`0002`) permite a qualquer membro, inclusive `staff`, alterar pela API qualquer coluna de um pedido, como valor total e status, sem passar pela máquina de estados nem pela versão. Confirmado em PostgreSQL local.
7. **Antiabuso:** o limite de criação de pedidos é por telefone; trocar o número o contorna.
8. **Histórico de Pedidos:** os botões de mudança de status no detalhe do pedido não fazem nada; use a Central de Pedidos.
9. **SuperAdmin sem MFA:** em AAL1 ainda é possível consultar métricas e listar usuários, e-mails da equipe e convites.
10. **Exclusão de estabelecimento:** pelo painel use arquivar. A exclusão definitiva só é possível com a chave `service_role`, porque os registros de auditoria são imutáveis.
11. **Operação:** sem monitoramento de erros e sem CI. Vencimento de assinatura é controlado manualmente.
12. **Telas administrativas:** apenas a Central e o Histórico de Pedidos tiveram o tratamento de falha de consulta revisado.
