import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Search } from 'lucide-react';
import { ORDER_STATUS_LABELS, PAYMENT_METHOD_LABELS } from '@/config/constants';
import { formatCurrencyFromCents, formatDateTimeBR } from '@/lib/format';
import { getSupabaseClient } from '@/lib/supabase';
import { useAdminContext } from '@/features/admin/admin-context';
import { ComandaPrintModal } from '@/features/admin/components/ComandaPrintModal';
import { OrderActionFeedback } from '@/features/admin/components/OrderActionFeedback';
import { OrderDetailModal } from '@/features/admin/components/OrderDetailModal';
import { useOrderActions } from '@/features/admin/hooks/useOrderActions';
import {
  buildOrdersCsv,
  type AdminOrderRow,
} from '@/features/admin/lib/analytics';
import {
  computeClosedPagination,
  computePeriodStartIso,
  type ClosedPeriodFilter,
} from '@/features/admin/lib/orders-reliability';
import type { OrderStatus, PaymentMethod } from '@/types/domain';

const PAGE_SIZE = 15;

export function AdminHistoryPage() {
  const { tenant, canExportPii } = useAdminContext();
  const supabase = getSupabaseClient();
  const queryClient = useQueryClient();

  const [searchNumber, setSearchNumber] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [paymentFilter, setPaymentFilter] = useState<string>('all');
  const [periodFilter, setPeriodFilter] = useState<ClosedPeriodFilter>('30d');
  const [page, setPage] = useState(1);
  const [selectedOrder, setSelectedOrder] = useState<AdminOrderRow | null>(null);
  const [printOrder, setPrintOrder] = useState<AdminOrderRow | null>(null);

  const historyQuery = useQuery<{ rows: AdminOrderRow[]; totalCount: number }>({
    queryKey: [
      'admin-history-orders',
      tenant?.id,
      page,
      searchNumber,
      statusFilter,
      paymentFilter,
      periodFilter,
    ],
    enabled: Boolean(supabase && tenant?.id),
    queryFn: async () => {
      if (!supabase || !tenant) {
        return { rows: [], totalCount: 0 };
      }
      const offset = (page - 1) * PAGE_SIZE;
      let query = supabase
        .from('orders')
        .select('*, order_items(*)', { count: 'exact' })
        .eq('tenant_id', tenant.id)
        .order('created_at', { ascending: false })
        .range(offset, offset + PAGE_SIZE - 1);

      const num = Number(searchNumber.trim());
      if (searchNumber.trim() && Number.isInteger(num) && num > 0) {
        query = query.eq('order_number', num);
      }
      if (statusFilter !== 'all') {
        query = query.eq('status', statusFilter as OrderStatus);
      }
      if (paymentFilter !== 'all') {
        query = query.eq('payment_method', paymentFilter as PaymentMethod);
      }
      const startIso = computePeriodStartIso(periodFilter);
      if (startIso) {
        query = query.gte('created_at', startIso);
      }

      const { data, count, error } = await query;
      if (error) throw error;
      return {
        rows: (data ?? []) as unknown as AdminOrderRow[],
        totalCount: count ?? 0,
      };
    },
  });

  /** `undefined` = ainda não sabemos o que existe (nunca "nenhum pedido"). */
  const history = historyQuery.data;
  // errorUpdatedAt persiste durante as novas tentativas, evitando piscar o aviso.
  const loadFailed = history === undefined && historyQuery.errorUpdatedAt > 0;
  const paginated = history?.rows ?? [];
  const { totalPages } = computeClosedPagination(
    history?.totalCount ?? 0,
    page,
    PAGE_SIZE,
  );
  const retry = () => void historyQuery.refetch();

  const { transition, feedback, inFlightOrderIds } = useOrderActions({
    setSelectedOrder,
    // Refetch já concluído: a lista filtrada pode não conter mais o pedido.
    findOrder: (orderId) =>
      queryClient
        .getQueriesData<{ rows: AdminOrderRow[] }>({
          queryKey: ['admin-history-orders', tenant?.id],
          type: 'active',
        })
        .flatMap(([, data]) => data?.rows ?? [])
        .find((o) => o.id === orderId),
  });

  const handleExportCsv = () => {
    const csv = buildOrdersCsv(paginated, canExportPii);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pedidos-${tenant?.slug ?? 'loja'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold tracking-tight">
          Histórico de Pedidos
        </h1>
        {canExportPii ? (
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={history === undefined}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#2a2a32] bg-[#16161a] px-3 py-2 text-xs font-semibold hover:border-[#dc2626] disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Exportar CSV</span>
          </button>
        ) : null}
      </div>

      <div className="grid gap-3 sm:grid-cols-4">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#a1a1aa]" />
          <input
            type="text"
            value={searchNumber}
            onChange={(e) => {
              setSearchNumber(e.target.value);
              setPage(1);
            }}
            placeholder="Buscar por nº do pedido"
            className="w-full rounded-lg border border-[#2a2a32] bg-[#16161a] py-2 pr-3 pl-9 text-xs"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-[#2a2a32] bg-[#16161a] px-3 py-2 text-xs"
        >
          <option value="all">Todos os status</option>
          {Object.entries(ORDER_STATUS_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>

        <select
          value={paymentFilter}
          onChange={(e) => {
            setPaymentFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-[#2a2a32] bg-[#16161a] px-3 py-2 text-xs"
        >
          <option value="all">Todas as formas de pagamento</option>
          {Object.entries(PAYMENT_METHOD_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>

        <select
          value={periodFilter}
          onChange={(e) => {
            setPeriodFilter(e.target.value as ClosedPeriodFilter);
            setPage(1);
          }}
          className="rounded-lg border border-[#2a2a32] bg-[#16161a] px-3 py-2 text-xs"
        >
          <option value="today">Hoje</option>
          <option value="7d">Últimos 7 dias</option>
          <option value="30d">Últimos 30 dias</option>
          <option value="all">Todo o período</option>
        </select>
      </div>

      <OrderActionFeedback feedback={feedback} />

      {historyQuery.isError && history !== undefined ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-100"
        >
          <span>
            Não foi possível atualizar o histórico. A lista pode estar
            desatualizada desde{' '}
            {formatDateTimeBR(new Date(historyQuery.dataUpdatedAt).toISOString())}.
          </span>
          <button
            type="button"
            onClick={retry}
            className="rounded bg-rose-600 px-2.5 py-1 font-semibold text-white hover:bg-rose-500"
          >
            Tentar novamente
          </button>
        </div>
      ) : null}

      <div className="overflow-x-auto rounded-xl border border-[#2a2a32] bg-[#16161a]">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#2a2a32] text-[#a1a1aa]">
            <tr>
              <th className="p-3">#</th>
              <th className="p-3">Data</th>
              <th className="p-3">Cliente</th>
              <th className="p-3">Status</th>
              <th className="p-3">Pagamento</th>
              <th className="p-3">Total</th>
              <th className="p-3">Ação</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#2a2a32]">
            {loadFailed ? (
              <tr>
                <td colSpan={7} className="p-6 text-center">
                  <div role="alert" className="space-y-3">
                    <p className="text-sm font-semibold text-rose-100">
                      Não foi possível carregar o histórico.
                    </p>
                    <button
                      type="button"
                      onClick={retry}
                      className="rounded-lg bg-[#dc2626] px-4 py-2 text-xs font-semibold text-white hover:bg-[#b91c1c]"
                    >
                      Tentar novamente
                    </button>
                  </div>
                </td>
              </tr>
            ) : paginated.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-6 text-center text-[#a1a1aa]">
                  {history === undefined
                    ? 'Carregando pedidos...'
                    : 'Nenhum pedido encontrado.'}
                </td>
              </tr>
            ) : (
              paginated.map((o) => (
                <tr key={o.id}>
                  <td className="p-3 font-mono font-bold">#{o.order_number}</td>
                  <td className="p-3">{formatDateTimeBR(o.created_at)}</td>
                  <td className="p-3">{o.customer_name}</td>
                  <td className="p-3">{ORDER_STATUS_LABELS[o.status]}</td>
                  <td className="p-3">
                    {PAYMENT_METHOD_LABELS[o.payment_method]}
                  </td>
                  <td className="p-3 font-semibold tabular-nums">
                    {formatCurrencyFromCents(o.total_cents)}
                  </td>
                  <td className="p-3">
                    <button
                      type="button"
                      onClick={() => setSelectedOrder(o)}
                      className="rounded border border-[#2a2a32] px-2.5 py-1 font-semibold hover:border-[#dc2626]"
                    >
                      Ver
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between text-xs text-[#a1a1aa]">
        <span>
          {history === undefined
            ? `Página ${page}`
            : `Página ${page} de ${totalPages} (${history.totalCount} pedidos)`}
        </span>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="rounded border border-[#2a2a32] px-3 py-1 disabled:opacity-40"
          >
            Anterior
          </button>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="rounded border border-[#2a2a32] px-3 py-1 disabled:opacity-40"
          >
            Próxima
          </button>
        </div>
      </div>

      <OrderDetailModal
        order={selectedOrder}
        onClose={() => setSelectedOrder(null)}
        onTransition={transition}
        onPrint={(o) => setPrintOrder(o)}
        isMutating={
          selectedOrder ? inFlightOrderIds.includes(selectedOrder.id) : false
        }
      />

      <ComandaPrintModal
        order={printOrder}
        tenantName={tenant?.name ?? ''}
        onClose={() => setPrintOrder(null)}
      />
    </div>
  );
}
