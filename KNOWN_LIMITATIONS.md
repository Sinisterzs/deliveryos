# Limitações Conhecidas — DeliveryOS

1. **Infraestrutura Gratuita:** o projeto atual utiliza Supabase Free Tier (sem backups automáticos/PITR e com limites de conexões simultâneas).
2. **Pagamentos:** não há integração automática com gateway de pagamento/cartão nesta versão; pagamentos são na entrega/retirada e confirmados manualmente no painel.
3. **SEO em SPA:** metadados dinâmicos são atualizados via JavaScript no cliente (`useDocumentMeta`); crawlers que não executam JS verão os metadados base de `index.html`.
4. **Jurídico:** `/privacidade` e `/termos` são modelos técnicos editáveis que exigem revisão jurídica antes do lançamento comercial.
5. **Alerta de pedidos:** som e aviso funcionam somente com a Central de Pedidos aberta.
6. **Bancos sem a `0022` e a `0023`:** desenvolvimento e demonstração já as têm (29 e 30/11/2026). Em bancos sem elas, membros alteram pedidos pela API, SuperAdmin sem MFA opera dados de qualquer estabelecimento e as RPCs de pedido aceitam chamadas sem versão.
7. **Privilégios padrão:** as tabelas fora de pedidos e auditoria mantêm os privilégios amplos de `anon` e `authenticated`; a proteção delas depende somente da RLS.
8. **Antiabuso:** o limite de criação de pedidos é por telefone; trocar o número o contorna.
9. **Exclusão de estabelecimento:** pelo painel use arquivar. A exclusão definitiva só é possível com a chave `service_role`, porque os registros de auditoria são imutáveis.
10. **Operação:** sem monitoramento de erros e sem CI. Vencimento de assinatura é controlado manualmente.
11. **Telas administrativas:** apenas a Central e o Histórico de Pedidos tiveram o tratamento de falha de consulta revisado.
12. **Recuperação do SuperAdmin:** não há códigos de recuperação. Cadastre um segundo fator TOTP em outro aparelho. O nome do autenticador fica em metadados editáveis pelo próprio usuário e serve somente para exibição.
13. **Publicação manual:** a demonstração é servida por uma implantação enviada pelo Wrangler (`9470d49b`). Com as implantações automáticas pausadas, merge na `main` não publica; o build nativo do Cloudflare não foi validado.
14. **Credenciais de teste (S8, P1, aberto):** acessos administrativos pessoais e de teste estão misturados em arquivos locais. Não executar `scripts/provision-demo-accounts.mjs` até a resolução.

## Pendências da validação manual (29/11/2026, desenvolvimento)

Lista consolidada e plano de correção em [PLANO_CORRECOES_9A.md](./PLANO_CORRECOES_9A.md).
