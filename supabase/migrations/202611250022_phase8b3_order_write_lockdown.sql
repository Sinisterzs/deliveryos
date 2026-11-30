-- DeliveryOS — Fase 8B.3: integridade dos pedidos (escrita somente por RPC)
--
-- Justificativa:
--   * orders_tenant_update (0002) permitia a qualquer membro, inclusive staff, e a
--     SuperAdmin sem MFA alterar qualquer coluna de um pedido pela API (valores,
--     pagamento, status e versão), contornando as RPCs e a auditoria.
--   * order_status_history_tenant_insert conferia apenas o tenant_id da própria linha:
--     permitia forjar a linha do tempo exibida ao cliente, inclusive em pedido de
--     outro estabelecimento.
--   * audit_logs_insert permitia registrar auditoria em nome de outro usuário.
--
-- Impacto:
--   anon e authenticated passam a ter somente leitura (sujeita à RLS) nestas tabelas.
--   As escritas continuam pelas RPCs SECURITY DEFINER, que executam como o dono das
--   tabelas. service_role não muda. Excluir cupom, bairro ou produto continua zerando
--   as referências nos pedidos, porque ações de chave estrangeira executam como dono.
--   O frontend não fazia escrita direta nestas tabelas.
--
-- Rollback (restaura as falhas):
--   GRANT INSERT, UPDATE, DELETE ON as mesmas tabelas TO authenticated e recriar as
--   três políticas conforme a 0002.

DROP POLICY IF EXISTS orders_tenant_update ON public.orders;
DROP POLICY IF EXISTS order_status_history_tenant_insert ON public.order_status_history;
DROP POLICY IF EXISTS audit_logs_insert ON public.audit_logs;

REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON
  public.orders,
  public.order_items,
  public.order_status_history,
  public.audit_logs,
  public.tenant_order_counters,
  public.order_rate_limits
FROM PUBLIC, anon, authenticated;
