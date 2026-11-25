import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Building2,
  CreditCard,
  DollarSign,
  Plus,
  ShoppingBag,
  TrendingUp,
} from 'lucide-react';
import { getSupabaseClient } from '@/lib/supabase';
import { useSuperAdminContext } from '@/features/superadmin/superadmin-context';
import type { PlatformMetrics } from '@/features/superadmin/lib/superadmin-analytics';

function formatCurrency(cents: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format((cents || 0) / 100);
}

export function SuperAdminOverviewPage() {
  const supabase = getSupabaseClient();
  const { surfaceClass, mutedClass } = useSuperAdminContext();

  const metricsQuery = useQuery({
    queryKey: ['superadmin-metrics'],
    enabled: Boolean(supabase),
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase não configurado');
      const { data, error } = await supabase.rpc('superadmin_platform_metrics');
      if (error) throw new Error(error.message);
      return data as unknown as PlatformMetrics;
    },
  });

  if (metricsQuery.isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-56 animate-pulse rounded bg-slate-800/50" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className={`h-28 animate-pulse rounded-xl border ${surfaceClass}`}
            />
          ))}
        </div>
      </div>
    );
  }

  if (metricsQuery.isError || !metricsQuery.data) {
    return (
      <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-6 text-sm text-rose-200">
        Erro ao carregar métricas da plataforma:{' '}
        {metricsQuery.error instanceof Error
          ? metricsQuery.error.message
          : 'Erro desconhecido'}
      </div>
    );
  }

  const m = metricsQuery.data;
  const maxGrowth = Math.max(1, ...m.tenant_growth.map((g) => g.count));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">
            Visão Geral da Plataforma
          </h1>
          <p className={`text-xs ${mutedClass}`}>
            Indicadores reais calculados a partir dos estabelecimentos,
            assinaturas e pagamentos registrados.
          </p>
        </div>

        <Link
          to="/superadmin/estabelecimentos/novo"
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-indigo-500"
        >
          <Plus className="h-4 w-4" />
          <span>Novo estabelecimento</span>
        </Link>
      </div>

      {/* Alertas de inadimplência / vencimento */}
      {m.overdue_subscriptions > 0 || m.expiring_soon_subscriptions > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-200">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
            <span>
              <strong>{m.overdue_subscriptions}</strong> assinatura(s) vencida(s)
              e <strong>{m.expiring_soon_subscriptions}</strong> próxima(s) do
              vencimento (7 dias). Nenhuma suspensão é automática.
            </span>
          </div>
          <Link
            to="/superadmin/assinaturas"
            className="font-semibold underline hover:text-white"
          >
            Revisar assinaturas
          </Link>
        </div>
      ) : null}

      {/* KPIs Principais */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className={`rounded-xl border p-4 ${surfaceClass}`}>
          <div className="flex items-center justify-between">
            <span className={`text-xs font-medium ${mutedClass}`}>
              Estabelecimentos
            </span>
            <Building2 className="h-4 w-4 text-indigo-400" />
          </div>
          <p className="mt-2 text-2xl font-bold">{m.total_tenants}</p>
          <p className={`mt-1 text-xs ${mutedClass}`}>
            {m.active_tenants} ativos · {m.demo_tenants} demo ·{' '}
            {m.suspended_tenants} suspensos
          </p>
        </div>

        <div className={`rounded-xl border p-4 ${surfaceClass}`}>
          <div className="flex items-center justify-between">
            <span className={`text-xs font-medium ${mutedClass}`}>
              MRR Contratado
            </span>
            <TrendingUp className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-2 text-2xl font-bold">
            {formatCurrency(m.contracted_mrr_cents)}
          </p>
          <p className={`mt-1 text-xs ${mutedClass}`}>
            ARR Projetado: {formatCurrency(m.projected_arr_cents)}
          </p>
        </div>

        <div className={`rounded-xl border p-4 ${surfaceClass}`}>
          <div className="flex items-center justify-between">
            <span className={`text-xs font-medium ${mutedClass}`}>
              Efetivamente Recebido
            </span>
            <DollarSign className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-2 text-2xl font-bold">
            {formatCurrency(m.received_total_cents)}
          </p>
          <p className={`mt-1 text-xs ${mutedClass}`}>
            Mês atual: {formatCurrency(m.received_this_month_cents)} · Pendente:{' '}
            {formatCurrency(m.pending_receivables_cents)}
          </p>
        </div>

        <div className={`rounded-xl border p-4 ${surfaceClass}`}>
          <div className="flex items-center justify-between">
            <span className={`text-xs font-medium ${mutedClass}`}>
              Pedidos na Plataforma
            </span>
            <ShoppingBag className="h-4 w-4 text-indigo-400" />
          </div>
          <p className="mt-2 text-2xl font-bold">{m.total_orders_count}</p>
          <p className={`mt-1 text-xs ${mutedClass}`}>
            Este mês: {m.orders_this_month_count} pedidos
          </p>
        </div>
      </div>

      {/* Crescimento da base */}
      <div className={`rounded-xl border p-5 ${surfaceClass}`}>
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold">Crescimento da Base</h2>
            <p className={`text-xs ${mutedClass}`}>
              Novos estabelecimentos cadastrados por mês
            </p>
          </div>
          <CreditCard className={`h-4 w-4 ${mutedClass}`} />
        </div>

        {m.tenant_growth.length === 0 ? (
          <p className={`mt-6 text-center text-xs ${mutedClass}`}>
            Sem registros de crescimento no período.
          </p>
        ) : (
          <div className="mt-5 flex h-36 items-end gap-3">
            {m.tenant_growth.map((item) => {
              const heightPct = Math.max(
                12,
                Math.round((item.count / maxGrowth) * 100),
              );
              return (
                <div
                  key={item.month}
                  className="flex flex-1 flex-col items-center gap-1.5"
                >
                  <span className="text-xs font-bold">{item.count}</span>
                  <div
                    style={{ height: `${heightPct}%` }}
                    className="w-full max-w-[44px] rounded-t-md bg-indigo-600/80"
                  />
                  <span className={`text-[11px] ${mutedClass}`}>
                    {item.month}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
