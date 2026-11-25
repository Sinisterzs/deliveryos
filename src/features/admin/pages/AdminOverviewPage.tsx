import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { formatCurrencyFromCents } from '@/lib/format';
import { getSupabaseClient } from '@/lib/supabase';
import { useAdminContext } from '@/features/admin/admin-context';
import {
  computeDashboardMetrics,
  filterOrdersByPeriod,
  type AdminOrderRow,
  type DashboardPeriod,
} from '@/features/admin/lib/analytics';

export function AdminOverviewPage() {
  const { tenant, surfaceClass, mutedClass } = useAdminContext();
  const supabase = getSupabaseClient();

  const [period, setPeriod] = useState<DashboardPeriod>('today');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');

  const { data: orders = [], isPending } = useQuery({
    queryKey: ['admin-overview-orders', tenant?.id],
    enabled: Boolean(supabase && tenant?.id),
    queryFn: async () => {
      if (!supabase || !tenant) return [];
      const { data } = await supabase
        .from('orders')
        .select('*, order_items(*)')
        .eq('tenant_id', tenant.id)
        .order('created_at', { ascending: false })
        .limit(500);
      return (data ?? []) as unknown as AdminOrderRow[];
    },
  });

  const filtered = useMemo(
    () => filterOrdersByPeriod(orders, period, customStart, customEnd),
    [orders, period, customStart, customEnd],
  );

  const metrics = useMemo(() => computeDashboardMetrics(filtered), [filtered]);
  const maxDayTotal = Math.max(
    1,
    ...metrics.salesByDay.map((d) => d.totalCents),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Visão geral</h1>
          <p className={`text-xs ${mutedClass}`}>
            Indicadores calculados exclusivamente a partir dos pedidos reais
            registrados (Horário de Brasília).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['today', 'Hoje'],
              ['yesterday', 'Ontem'],
              ['7d', '7 dias'],
              ['30d', '30 dias'],
              ['custom', 'Personalizado'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setPeriod(key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                period === key
                  ? 'bg-[#dc2626] text-white'
                  : 'border border-[#2a2a32] bg-[#16161a] text-[#a1a1aa] hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {period === 'custom' ? (
        <div className="flex flex-wrap gap-3 rounded-lg border border-[#2a2a32] bg-[#16161a] p-3 text-xs">
          <label className="flex items-center gap-2">
            Início:
            <input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="rounded border border-[#2a2a32] bg-[#0c0c0e] px-2 py-1"
            />
          </label>
          <label className="flex items-center gap-2">
            Fim:
            <input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="rounded border border-[#2a2a32] bg-[#0c0c0e] px-2 py-1"
            />
          </label>
        </div>
      ) : null}

      {isPending ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className={`h-24 animate-pulse rounded-xl border ${surfaceClass}`}
            />
          ))}
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className={`rounded-xl border p-4 ${surfaceClass}`}>
              <p className={`text-xs ${mutedClass}`}>Vendas registradas</p>
              <p className="mt-1 text-2xl font-extrabold tabular-nums">
                {formatCurrencyFromCents(metrics.registeredRevenueCents)}
              </p>
              <p className={`mt-1 text-[11px] ${mutedClass}`}>
                Pedidos não cancelados no período
              </p>
            </div>

            <div className={`rounded-xl border p-4 ${surfaceClass}`}>
              <p className={`text-xs ${mutedClass}`}>Pedidos concluídos</p>
              <p className="mt-1 text-2xl font-extrabold text-emerald-400 tabular-nums">
                {formatCurrencyFromCents(metrics.completedRevenueCents)}
              </p>
              <p className={`mt-1 text-[11px] ${mutedClass}`}>
                {metrics.completedCount} pedido(s) entregue(s)
              </p>
            </div>

            <div className={`rounded-xl border p-4 ${surfaceClass}`}>
              <p className={`text-xs ${mutedClass}`}>Pagamentos confirmados</p>
              <p className="mt-1 text-2xl font-extrabold text-indigo-400 tabular-nums">
                {formatCurrencyFromCents(metrics.confirmedPaymentRevenueCents)}
              </p>
              <p className={`mt-1 text-[11px] ${mutedClass}`}>
                {metrics.confirmedPaymentCount} confirmação(ões) explícita(s)
              </p>
            </div>

            <div className={`rounded-xl border p-4 ${surfaceClass}`}>
              <p className={`text-xs ${mutedClass}`}>Pedidos e ticket médio</p>
              <p className="mt-1 text-2xl font-extrabold tabular-nums">
                {metrics.totalOrders} ·{' '}
                {formatCurrencyFromCents(metrics.averageTicketCents)}
              </p>
              <p className={`mt-1 text-[11px] ${mutedClass}`}>
                Em andamento: {metrics.inProgressCount} • Cancelados:{' '}
                {metrics.cancelledCount} • Entrega: {metrics.deliveryCount} /
                Retirada: {metrics.pickupCount}
              </p>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Gráfico simples de vendas por dia */}
            <section className="rounded-xl border border-[#2a2a32] bg-[#16161a] p-5">
              <h2 className="text-sm font-bold">Vendas por dia</h2>
              {metrics.salesByDay.length === 0 ? (
                <p className="mt-6 text-xs text-[#a1a1aa]">
                  Nenhuma venda registrada no período selecionado.
                </p>
              ) : (
                <div className="mt-4 space-y-2.5">
                  {metrics.salesByDay.map((d) => (
                    <div key={d.dateKey} className="space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span className="font-mono">{d.dateKey}</span>
                        <span className="font-semibold tabular-nums">
                          {formatCurrencyFromCents(d.totalCents)} ({d.count})
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded bg-[#0c0c0e]">
                        <div
                          className="h-full bg-[#dc2626]"
                          style={{
                            width: `${Math.round((d.totalCents / maxDayTotal) * 100)}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Produtos mais vendidos e Pagamentos */}
            <div className="space-y-6">
              <section className="rounded-xl border border-[#2a2a32] bg-[#16161a] p-5">
                <h2 className="text-sm font-bold">Produtos mais vendidos</h2>
                {metrics.topProducts.length === 0 ? (
                  <p className="mt-4 text-xs text-[#a1a1aa]">
                    Sem itens vendidos neste período.
                  </p>
                ) : (
                  <ul className="mt-3 space-y-2 text-xs">
                    {metrics.topProducts.map((p) => (
                      <li key={p.name} className="flex justify-between gap-2">
                        <span className="truncate">{p.name}</span>
                        <span className="shrink-0 font-semibold tabular-nums">
                          {p.quantity}x • {formatCurrencyFromCents(p.revenueCents)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="rounded-xl border border-[#2a2a32] bg-[#16161a] p-5">
                <h2 className="text-sm font-bold">Formas de pagamento</h2>
                <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="rounded-lg bg-[#0c0c0e] p-2.5">
                    <p className="text-[#a1a1aa]">Pix</p>
                    <p className="mt-1 text-base font-bold tabular-nums">
                      {metrics.paymentBreakdown.pix_on_delivery}
                    </p>
                  </div>
                  <div className="rounded-lg bg-[#0c0c0e] p-2.5">
                    <p className="text-[#a1a1aa]">Cartão</p>
                    <p className="mt-1 text-base font-bold tabular-nums">
                      {metrics.paymentBreakdown.card_on_delivery}
                    </p>
                  </div>
                  <div className="rounded-lg bg-[#0c0c0e] p-2.5">
                    <p className="text-[#a1a1aa]">Dinheiro</p>
                    <p className="mt-1 text-base font-bold tabular-nums">
                      {metrics.paymentBreakdown.cash}
                    </p>
                  </div>
                </div>
              </section>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
