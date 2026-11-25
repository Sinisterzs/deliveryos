# Backup e Recuperação — DeliveryOS

## Limitações do Plano Gratuito (Supabase Free Tier)
- Backups automáticos diários e recuperação Point-in-Time (PITR) **não estão disponíveis** no plano gratuito do Supabase.

## Procedimento Recomendado de Backup Manual
1. **Banco de Dados:** executar exportação lógica periódica via `pg_dump` (usando a connection string direta do painel Supabase) para armazenamento seguro fora do servidor.
2. **Storage (`tenant-assets`):** sincronizar os objetos do bucket periodicamente via CLI ou script administrativo.
3. **Migrations:** manter todas as migrations versionadas em `supabase/migrations/` (nunca editar migrations já aplicadas).

## Rollback de Deploy (Cloudflare Pages)
1. Acessar o painel do Cloudflare Pages → **Deployments**.
2. Selecionar o deployment estável anterior e clicar em **Rollback to this deployment** (efeito imediato, sem downtime).
