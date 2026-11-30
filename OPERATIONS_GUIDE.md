# Guia de Operações — DeliveryOS

## Monitoramento Diário
- **Central de Pedidos (`/admin/:slug/pedidos`):** Supabase Realtime com atualização de segurança a cada 30 segundos. Em contingência ou após erro de consulta, a cada 5 segundos.
- **Indicador de conexão:** mostra "Tempo real ativo", "Modo contingência", "Falha na sincronização" ou "Sem conexão". Sem internet, as ações ficam bloqueadas e os pedidos são sincronizados ao reconectar.
- **Falha ao carregar:** a tela informa o erro e oferece "Tentar novamente". Não presuma que não há pedidos enquanto o aviso estiver visível.
- **Alerta sonoro:** manter a Central de Pedidos aberta no equipamento da loja.
- **Suspensão de Estabelecimento:** realizada manualmente pelo SuperAdmin; bloqueia novos pedidos mantendo o acompanhamento e a gestão dos pedidos já existentes.
