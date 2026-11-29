# Limitações Conhecidas — DeliveryOS

1. **Infraestrutura Gratuita:** o projeto atual utiliza Supabase Free Tier (sem backups automáticos/PITR e com limites de conexões simultâneas).
2. **Pagamentos:** não há integração automática com gateway de pagamento/cartão nesta versão; pagamentos são na entrega/retirada e confirmados manualmente no painel.
3. **SEO em SPA:** metadados dinâmicos são atualizados via JavaScript no cliente (`useDocumentMeta`); crawlers que não executam JS verão os metadados base de `index.html`.
4. **Jurídico:** `/privacidade` e `/termos` são modelos técnicos editáveis que exigem revisão jurídica antes do lançamento comercial.
5. **Alerta de pedidos:** som e aviso funcionam somente com a Central de Pedidos aberta.
6. **Correções ainda não aplicadas (segurança):** a `0022` fecha a escrita direta em pedidos, histórico e auditoria, mas foi validada somente em PostgreSQL local. Até ser aplicada, qualquer membro pode alterar pedidos pela API.
7. **SuperAdmin sem MFA altera catálogo (segurança):** as políticas de escrita de catálogo, promoções, cupons, bairros, horários, `tenants_owner_update` e `profiles_self_update` aceitam SuperAdmin em AAL1. Pela API direta é possível mudar preços, cupons e taxas sem o MFA que as RPCs de catálogo exigem.
8. **Privilégios padrão:** as tabelas fora de pedidos e auditoria mantêm os privilégios amplos de `anon` e `authenticated`; a proteção delas depende somente da RLS.
9. **RPCs de pedido:** `transition_order_status` e `confirm_order_payment` aceitam `p_expected_version` nulo, o que dispensa o controle de concorrência. A transição não confere se `ready_for_pickup` ou `out_for_delivery` combina com o tipo de entrega.
10. **Antiabuso:** o limite de criação de pedidos é por telefone; trocar o número o contorna.
11. **SuperAdmin sem MFA (leitura):** em AAL1 ainda é possível consultar métricas e listar usuários, e-mails da equipe e convites.
12. **Exclusão de estabelecimento:** pelo painel use arquivar. A exclusão definitiva só é possível com a chave `service_role`, porque os registros de auditoria são imutáveis.
13. **Operação:** sem monitoramento de erros e sem CI. Vencimento de assinatura é controlado manualmente.
14. **Telas administrativas:** apenas a Central e o Histórico de Pedidos tiveram o tratamento de falha de consulta revisado.
