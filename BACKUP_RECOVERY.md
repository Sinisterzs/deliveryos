# Backup e Recuperação — DeliveryOS

## Limitações do Plano Gratuito (Supabase Free Tier)
- Backups automáticos diários e recuperação Point-in-Time (PITR) **não estão disponíveis** no plano gratuito do Supabase.

## Procedimento Recomendado de Backup Manual
1. **Banco de Dados:** executar exportação lógica periódica via `pg_dump` (usando a connection string direta do painel Supabase) para armazenamento seguro fora do servidor.
2. **Storage (`tenant-assets`):** sincronizar os objetos do bucket periodicamente via CLI ou script administrativo.
3. **Migrations:** manter todas as migrations versionadas em `supabase/migrations/` (nunca editar migrations já aplicadas).

## Rollback de Deploy (Cloudflare Pages)
> **Atenção:** com o banco na `0023`, não voltar à implantação `48c731db` (`88cdfea`) nem a anteriores a ela: são incompatíveis. Destino de rollback conhecido e compatível com o banco na `0023` (30/11/2026): implantação `9470d49b` (`f522e56`). Se o esquema do banco mudar, verificar novamente a compatibilidade antes de usá-la. Ver [DEPLOYMENT.md](./DEPLOYMENT.md).

1. Acessar o painel do Cloudflare Pages → **Deployments**.
2. Selecionar um deployment estável **compatível com o banco** e clicar em **Rollback to this deployment**.
3. Se o defeito estiver na própria `9470d49b`, não existe outra implantação compatível conhecida: preparar uma versão corrigida, cuja publicação exige autorização específica.
