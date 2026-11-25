import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, LayoutGrid, List, Printer, Volume2 } from 'lucide-react';
import { ORDER_STATUS_LABELS } from '@/config/constants';
import { formatCurrencyFromCents } from '@/lib/format';
import { getSupabaseClient } from '@/lib/supabase';
import { useAdminContext } from '@/features/admin/admin-context';
import { ComandaPrintModal } from '@/features/admin/components/ComandaPrintModal';
import { OrderDetailModal } from '@/features/admin/components/OrderDetailModal';
import type { AdminOrderRow } from '@/features/admin/lib/analytics';
import {
  hasAlertedOrder,
  markOrderAlerted,
  playNewOrderChime,
  unlockAudio,
} from '@/features/admin/lib/sound-alert';
import type { OrderStatus } from '@/types/domain';

const KANBAN_COLUMNS: Array<{ status: OrderStatus; title: string }> = [
  { status: 'pending_confirmation', title: 'Novos pedidos' },
  { status: 'confirmed', title: 'Confirmados' },
  { status: 'preparing', title: 'Em preparação' },
  { status: 'ready_for_pickup', title: 'Prontos p/ retirada' },
  { status: 'out_for_delivery', title: 'Saiu para entrega' },
  { status: 'delivered', title: 'Finalizados' },
];

export function AdminOrdersPage() {
  const { tenant } = useAdminContext();
  const supabase = getSupabaseClient();
  const queryClient = useQueryClient();

  const [viewMode, setViewMode] = useState<'kanban' | 'list'>('kanban');
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [soundError, setSoundError] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [fulfillmentFilter, setFulfillmentFilter] = useState<'all' | 'delivery' | 'pickup'>('all');
  const [showAllDelivered, setShowAllDelivered] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [selectedOrder, setSelectedOrder] = useState<AdminOrderRow | null>(null);
  const [printOrder, setPrintOrder] = useState<AdminOrderRow | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const { data: orders = [], isLoading } = useQuery({
    queryKey: ['admin-orders-live', tenant?.id],
    enabled: Boolean(supabase && tenant?.id),
    refetchInterval: 8000,
    refetchOnReconnect: true,
    queryFn: async () => {
      if (!supabase || !tenant) return [];
      const { data } = await supabase
        .from('orders')
        .select('*, order_items(*)')
        .eq('tenant_id', tenant.id)
        .order('created_at', { ascending: false })
        .limit(100);
      return (data ?? []) as unknown as AdminOrderRow[];
    },
  });

  // Realtime subscription com fallback automático
  useEffect(() => {
    if (!supabase || !tenant?.id) return;

    const channel = supabase
      .channel(`admin-orders-${tenant.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'orders',
          filter: `tenant_id=eq.${tenant.id}`,
        },
        () => {
          void queryClient.invalidateQueries({
            queryKey: ['admin-orders-live', tenant.id],
          });
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase, tenant?.id, queryClient]);

  // Alerta sonoro deduplicado para novos pedidos não visualizados
  useEffect(() => {
    if (!soundEnabled) return;
    const newUnalerted = orders.filter(
      (o) => o.status === 'pending_confirmation' && !hasAlertedOrder(o.id),
    );
    if (newUnalerted.length > 0) {
      for (const o of newUnalerted) {
        markOrderAlerted(o.id);
      }
      void playNewOrderChime();
    }
  }, [orders, soundEnabled]);

  const handleEnableOrTestSound = async () => {
    try {
      await unlockAudio();
      setSoundEnabled(true);
      setSoundError(false);
      await playNewOrderChime();
    } catch {
      setSoundError(true);
    }
  };

  const handleConfirmPayment = async (order: AdminOrderRow) => {
    if (!supabase || !tenant) return;
    const { error } = await supabase.rpc('confirm_order_payment', {
      p_order_id: order.id,
    });
    if (error) {
      setActionError(`Erro ao confirmar pagamento: ${error.message}`);
      return;
    }
    await queryClient.invalidateQueries({
      queryKey: ['admin-orders-live', tenant.id],
    });
    setSelectedOrder(null);
  };

  const handleTransition = async (
    order: AdminOrderRow,
    toStatus: OrderStatus,
    note?: string,
    estimatedMinutes?: number,
  ) => {
    if (!supabase || !tenant) return;
    setActionError(null);

    const { error } = await supabase.rpc('transition_order_status', {
      p_order_id: order.id,
      p_to_status: toStatus,
      p_expected_version: order.version,
      p_note: note,
      p_estimated_minutes: estimatedMinutes,
    });

    if (error) {
      setActionError(
        error.message.includes('CONCURRENT_MODIFICATION')
          ? 'Este pedido foi atualizado por outro operador. Atualizando lista...'
          : `Erro ao atualizar pedido: ${error.message}`,
      );
      await queryClient.invalidateQueries({
        queryKey: ['admin-orders-live', tenant.id],
      });
      return;
    }

    await queryClient.invalidateQueries({
      queryKey: ['admin-orders-live', tenant.id],
    });
    setSelectedOrder(null);
  };

  const filteredOrders = orders.filter((o) => {
    if (fulfillmentFilter !== 'all' && o.fulfillment_type !== fulfillmentFilter) {
      return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        String(o.order_number).includes(q) ||
        o.customer_name.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const pendingCount = orders.filter(
    (o) => o.status === 'pending_confirmation',
  ).length;

  const formatElapsed = (iso: string) => {
    const mins = Math.max(0, Math.floor((nowMs - new Date(iso).getTime()) / 60_000));
    if (mins < 60) return `há ${mins} min`;
    const hrs = Math.floor(mins / 60);
    return `há ${hrs}h ${mins % 60}m`;
  };

  const isDelayed = (o: AdminOrderRow) => {
    if (o.status === 'delivered' || o.status === 'cancelled') return false;
    const mins = Math.floor((nowMs - new Date(o.created_at).getTime()) / 60_000);
    const limit = o.estimated_delivery_minutes ?? 40;
    return mins > limit;
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">
            Central de Pedidos
          </h1>
          <p className="text-xs text-[#a1a1aa]">
            Atualização em tempo real com recuperação automática de conexão.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleEnableOrTestSound()}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
              soundEnabled
                ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-300'
                : 'border-[#2a2a32] bg-[#16161a] text-[#f8f5f0] hover:border-[#dc2626]'
            }`}
          >
            <Volume2 className="h-3.5 w-3.5" />
            <span>
              {soundError
                ? 'Áudio bloqueado'
                : soundEnabled
                  ? 'Som ativo (testar)'
                  : 'Ativar som'}
            </span>
          </button>

          <div className="flex rounded-lg border border-[#2a2a32] bg-[#16161a] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`inline-flex items-center gap-1 rounded px-2.5 py-1.5 font-semibold ${
                viewMode === 'kanban' ? 'bg-[#dc2626] text-white' : 'text-[#a1a1aa]'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>Quadro de pedidos</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1 rounded px-2.5 py-1.5 font-semibold ${
                viewMode === 'list' ? 'bg-[#dc2626] text-white' : 'text-[#a1a1aa]'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              <span>Lista</span>
            </button>
          </div>
        </div>
      </div>

      {pendingCount > 0 ? (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-lg border border-[#dc2626]/50 bg-[#dc2626]/15 px-4 py-2.5 text-xs font-semibold text-white"
        >
          <Bell className="h-4 w-4 text-[#dc2626]" />
          <span>
            {pendingCount}{' '}
            {pendingCount === 1
              ? 'novo pedido aguardando confirmação'
              : 'novos pedidos aguardando confirmação'}
          </span>
        </div>
      ) : null}

      {actionError ? (
        <div
          role="alert"
          className="rounded-lg border border-[#dc2626]/50 bg-[#dc2626]/10 px-4 py-2.5 text-xs text-red-200"
        >
          {actionError}
        </div>
      ) : null}

      {isLoading ? (
        <div className="h-64 animate-pulse rounded-xl border border-[#2a2a32] bg-[#16161a]" />
      ) : viewMode === 'kanban' ? (
        <>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por nº ou cliente..."
              className="min-w-[180px] flex-1 rounded-lg border border-[#2a2a32] bg-[#16161a] px-3 py-2 text-xs"
            />
            <select
              value={fulfillmentFilter}
              onChange={(e) =>
                setFulfillmentFilter(
                  e.target.value as 'all' | 'delivery' | 'pickup',
                )
              }
              className="rounded-lg border border-[#2a2a32] bg-[#16161a] px-3 py-2 text-xs"
            >
              <option value="all">Entrega e Retirada</option>
              <option value="delivery">Somente Entrega</option>
              <option value="pickup">Somente Retirada</option>
            </select>
          </div>

          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {KANBAN_COLUMNS.map((col) => {
            const allColOrders = filteredOrders.filter(
              (o) => o.status === col.status,
            );
            const colOrders =
              col.status === 'delivered' && !showAllDelivered
                ? allColOrders.slice(0, 5)
                : allColOrders;
            return (
              <section
                key={col.status}
                className="flex flex-col rounded-xl border border-[#2a2a32] bg-[#16161a] p-3"
              >
                <div className="flex items-center justify-between border-b border-[#2a2a32] pb-2">
                  <h2 className="text-xs font-bold uppercase tracking-wider">
                    {col.title}
                  </h2>
                  <span className="rounded bg-[#202026] px-2 py-0.5 text-xs font-bold tabular-nums">
                    {allColOrders.length}
                  </span>
                </div>

                <div className="mt-3 max-h-[65vh] space-y-2.5 overflow-y-auto pr-1">
                  {colOrders.length === 0 ? (
                    <p className="py-6 text-center text-xs text-[#a1a1aa]">
                      Nenhum pedido
                    </p>
                  ) : (
                    colOrders.map((order) => {
                      const delayed = isDelayed(order);
                      return (
                      <article
                        key={order.id}
                        className={`rounded-lg border p-3 text-xs transition ${
                          order.status === 'pending_confirmation' && !order.viewed_at
                            ? 'border-[#dc2626] bg-[#dc2626]/10'
                            : delayed
                              ? 'border-amber-500/60 bg-amber-500/5'
                              : 'border-[#2a2a32] bg-[#0c0c0e]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-bold">
                              #{order.order_number}
                            </span>
                            {order.status === 'pending_confirmation' && !order.viewed_at ? (
                              <span className="rounded bg-[#dc2626] px-1.5 py-0.5 text-[10px] font-bold text-white">
                                Novo
                              </span>
                            ) : null}
                            {delayed ? (
                              <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                                Atrasado
                              </span>
                            ) : null}
                          </div>
                          <span className="text-[11px] text-[#a1a1aa]">
                            {formatElapsed(order.created_at)}
                          </span>
                        </div>
                        <p className="mt-1 font-semibold">{order.customer_name}</p>
                        <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[#a1a1aa]">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              order.fulfillment_type === 'delivery'
                                ? 'bg-sky-500/15 text-sky-300'
                                : 'bg-purple-500/15 text-purple-300'
                            }`}
                          >
                            {order.fulfillment_type === 'delivery'
                              ? 'Entrega'
                              : 'Retirada'}
                          </span>
                          <span>
                            {order.fulfillment_type === 'delivery'
                              ? order.delivery_neighborhood ?? ''
                              : 'Balcão'}
                          </span>
                          <span>•</span>
                          <strong className="text-white tabular-nums">
                            {formatCurrencyFromCents(order.total_cents)}
                          </strong>
                        </p>

                        <div className="mt-3 flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedOrder(order)}
                            className="min-h-[40px] rounded border border-[#2a2a32] bg-[#16161a] px-3 py-1.5 font-semibold hover:border-[#dc2626] sm:min-h-0 sm:py-1"
                          >
                            Detalhes
                          </button>
                          <button
                            type="button"
                            onClick={() => setPrintOrder(order)}
                            aria-label={`Imprimir pedido #${order.order_number}`}
                            className="min-h-[40px] rounded border border-[#2a2a32] bg-[#16161a] px-2.5 py-1.5 hover:border-[#dc2626] sm:min-h-0 sm:py-1"
                          >
                            <Printer className="h-3.5 w-3.5" />
                          </button>
                          {order.status === 'pending_confirmation' ? (
                            <button
                              type="button"
                              onClick={() =>
                                void handleTransition(
                                  order,
                                  'confirmed',
                                  'Aceito rapidamente.',
                                  45,
                                )
                              }
                              className="min-h-[40px] rounded bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-500 sm:min-h-0 sm:py-1"
                            >
                              Aceitar
                            </button>
                          ) : null}
                        </div>
                      </article>
                    );
                    })
                  )}
                </div>

                {col.status === 'delivered' && allColOrders.length > 5 ? (
                  <button
                    type="button"
                    onClick={() => setShowAllDelivered((v) => !v)}
                    className="mt-2 w-full rounded border border-[#2a2a32] py-1.5 text-[11px] font-semibold text-[#a1a1aa] hover:text-white"
                  >
                    {showAllDelivered
                      ? 'Mostrar apenas os 5 mais recentes'
                      : `Ver todos os ${allColOrders.length} finalizados`}
                  </button>
                ) : null}
              </section>
            );
          })}
        </div>
        </>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[#2a2a32] bg-[#16161a]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#2a2a32] text-[#a1a1aa]">
              <tr>
                <th className="p-3">#</th>
                <th className="p-3">Cliente</th>
                <th className="p-3">Status</th>
                <th className="p-3">Total</th>
                <th className="p-3">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#2a2a32]">
              {orders.map((order) => (
                <tr key={order.id}>
                  <td className="p-3 font-mono font-bold">
                    #{order.order_number}
                  </td>
                  <td className="p-3">{order.customer_name}</td>
                  <td className="p-3">{ORDER_STATUS_LABELS[order.status]}</td>
                  <td className="p-3 font-semibold tabular-nums">
                    {formatCurrencyFromCents(order.total_cents)}
                  </td>
                  <td className="p-3">
                    <button
                      type="button"
                      onClick={() => setSelectedOrder(order)}
                      className="rounded border border-[#2a2a32] px-2.5 py-1 font-semibold hover:border-[#dc2626]"
                    >
                      Abrir
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <OrderDetailModal
        order={selectedOrder}
        onClose={() => setSelectedOrder(null)}
        onTransition={handleTransition}
        onConfirmPayment={handleConfirmPayment}
        onPrint={(o) => setPrintOrder(o)}
      />

      <ComandaPrintModal
        order={printOrder}
        tenantName={tenant?.name ?? ''}
        onClose={() => setPrintOrder(null)}
      />
    </div>
  );
}
