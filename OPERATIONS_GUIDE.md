# Guia de Operações — DeliveryOS

## Monitoramento Diário
- **Central de Pedidos (`/admin/:slug/pedidos`):** opera com Supabase Realtime + polling de recuperação a cada 8 segundos.
- **Queda de Internet:** o indicador `Online / Offline` no cabeçalho alerta imediatamente. Ao reconectar, os pedidos são sincronizados automaticamente.
- **Suspensão de Estabelecimento:** realizada manualmente pelo SuperAdmin; bloqueia novos pedidos mantendo o acompanhamento e a gestão dos pedidos já existentes.
