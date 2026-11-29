import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Bell,
  LayoutGrid,
  List,
  Printer,
  RefreshCw,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { ORDER_STATUS_LABELS } from '@/config/constants';
import { formatCurrencyFromCents, formatDateTimeBR } from '@/lib/format';
import { getSupabaseClient } from '@/lib/supabase';
import { useAdminContext } from '@/features/admin/admin-context';
import { useAuth } from '@/features/auth/auth-context';
import { ComandaPrintModal } from '@/features/admin/components/ComandaPrintModal';
import { OrderDetailModal } from '@/features/admin/components/OrderDetailModal';
import {
  useOrdersRealtime,
  type SyncReason,
} from '@/features/admin/hooks/useOrdersRealtime';
import type { AdminOrderRow } from '@/features/admin/lib/analytics';
import {
  ACTIVE_ORDER_STATUSES,
  CLOSED_ORDER_STATUSES,
  computeClosedPagination,
  computePeriodStartIso,
  dedupeAndSortActiveOrders,
  dedupeAndSortClosedOrders,
  mapOrderMutationError,
  ordersRefetchInterval,
  type ClosedPeriodFilter,
} from '@/features/admin/lib/orders-reliability';
import {
  detectNewUnalertedOrders,
  getSoundPreference,
  markOrderAlerted,
  playNewOrderChime,
  setSoundPreference,
  subscribeAlertChannel,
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

const ACTIVE_BATCH_SIZE = 200;
const CLOSED_PAGE_SIZE = 15;
// Referências estáveis para não disparar efeitos a cada renderização.
const NO_ORDERS: AdminOrderRow[] = [];
const EMPTY_CLOSED_RESULT = { rows: NO_ORDERS, totalCount: 0 };

export function AdminOrdersPage() {
  const { tenant } = useAdminContext();
  const { user, refreshUserDetails } = useAuth();
  const supabase = getSupabaseClient();
  const queryClient = useQueryClient();

  const soundScope = user?.id && tenant?.id ? `${user.id}:${tenant.id}` : 'default';

  const [viewMode, setViewMode] = useState<'kanban' | 'list'>('kanban');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() =>
    getSoundPreference(soundScope),
  );
  const [soundBlocked, setSoundBlocked] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [fulfillmentFilter, setFulfillmentFilter] = useState<
    'all' | 'delivery' | 'pickup'
  >('all');

  const [closedPage, setClosedPage] = useState(1);
  const [closedStatusFilter, setClosedStatusFilter] = useState<
    'all' | 'delivered' | 'cancelled'
  >('all');
  const [closedPeriodFilter, setClosedPeriodFilter] =
    useState<ClosedPeriodFilter>('today');

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [selectedOrder, setSelectedOrder] = useState<AdminOrderRow | null>(null);
  const [printOrder, setPrintOrder] = useState<AdminOrderRow | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{
    type: 'error' | 'info';
    text: string;
  } | null>(null);
  const [inFlightOrderIds, setInFlightOrderIds] = useState<string[]>([]);
  const [visualAlert, setVisualAlert] = useState<{
    title: string;
    order?: AdminOrderRow;
  } | null>(null);

  const baselineSeenIdsRef = useRef<Set<string> | null>(null);
  const isReconnectSyncRef = useRef(false);

  useEffect(() => {
    setSoundEnabled(getSoundPreference(soundScope));
  }, [soundScope]);

  // Limpar estado local ao trocar de estabelecimento
  useEffect(() => {
    baselineSeenIdsRef.current = null;
    isReconnectSyncRef.current = false;
    setSelectedOrder(null);
    setPrintOrder(null);
    setVisualAlert(null);
    setActionFeedback(null);
    setClosedPage(1);
  }, [tenant?.id]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const invalidateOrders = useCallback(async () => {
    if (!tenant?.id) return;
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: ['admin-orders-active', tenant.id],
      }),
      queryClient.invalidateQueries({
        queryKey: ['admin-orders-closed', tenant.id],
      }),
    ]);
  }, [queryClient, tenant?.id]);

  const handleSyncNeeded = useCallback(
    (reason: SyncReason) => {
      if (reason === 'reconnected' || reason === 'online') {
        isReconnectSyncRef.current = true;
      }
      void invalidateOrders();
    },
    [invalidateOrders],
  );

  const { connectionState, pollingIntervalMs, isStale } = useOrdersRealtime({
    supabase,
    tenantId: tenant?.id,
    onSyncNeeded: handleSyncNeeded,
  });

  // Consulta 1: TODOS os pedidos ativos com paginação por cursor determinístico (created_at, id)
  const activeQuery = useQuery<AdminOrderRow[]>({
    queryKey: ['admin-orders-active', tenant?.id],
    enabled: Boolean(supabase && tenant?.id),
    refetchInterval: (query) =>
      ordersRefetchInterval(query.state.status, pollingIntervalMs),
    refetchOnReconnect: true,
    queryFn: async ({ signal }) => {
      if (!supabase || !tenant) return [];
      const collected: AdminOrderRow[] = [];
      let cursor: { created_at: string; id: string } | null = null;

      while (true) {
        let query = supabase
          .from('orders')
          .select('*, order_items(*)')
          .eq('tenant_id', tenant.id)
          .in('status', [...ACTIVE_ORDER_STATUSES])
          .order('created_at', { ascending: true })
          .order('id', { ascending: true })
          .limit(ACTIVE_BATCH_SIZE)
          .abortSignal(signal);

        if (cursor) {
          query = query.or(
            `created_at.gt.${cursor.created_at},and(created_at.eq.${cursor.created_at},id.gt.${cursor.id})`,
          );
        }

        const { data, error } = await query;
        if (error) throw new Error(error.message);
        const batch = (data ?? []) as unknown as AdminOrderRow[];
        collected.push(...batch);
        if (batch.length < ACTIVE_BATCH_SIZE) break;
        const last = batch[batch.length - 1];
        if (!last) break;
        cursor = { created_at: last.created_at, id: last.id };
      }

      return dedupeAndSortActiveOrders(collected);
    },
  });
  /** `undefined` = ainda não sabemos quais pedidos existem (nunca "nenhum pedido"). */
  const loadedActiveOrders = activeQuery.data;
  const activeOrders = loadedActiveOrders ?? NO_ORDERS;
  // errorUpdatedAt persiste durante as novas tentativas, evitando piscar o aviso.
  const activeLoadFailed =
    loadedActiveOrders === undefined && activeQuery.errorUpdatedAt > 0;
  const activeSyncFailed =
    loadedActiveOrders !== undefined && activeQuery.isError;

  // Consulta 2: Histórico paginado de pedidos finalizados e cancelados
  const closedQuery = useQuery<typeof EMPTY_CLOSED_RESULT>({
    queryKey: [
      'admin-orders-closed',
      tenant?.id,
      closedPage,
      closedStatusFilter,
      closedPeriodFilter,
    ],
    enabled: Boolean(supabase && tenant?.id),
    refetchInterval: (query) =>
      ordersRefetchInterval(query.state.status, pollingIntervalMs),
    refetchOnReconnect: true,
    queryFn: async ({ signal }) => {
      if (!supabase || !tenant) {
        return EMPTY_CLOSED_RESULT;
      }

      const statuses =
        closedStatusFilter === 'all'
          ? [...CLOSED_ORDER_STATUSES]
          : [closedStatusFilter];
      const offset = (closedPage - 1) * CLOSED_PAGE_SIZE;

      let query = supabase
        .from('orders')
        .select('*, order_items(*)', { count: 'exact' })
        .eq('tenant_id', tenant.id)
        .in('status', statuses)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .range(offset, offset + CLOSED_PAGE_SIZE - 1)
        .abortSignal(signal);

      const startIso = computePeriodStartIso(closedPeriodFilter);
      if (startIso) {
        query = query.gte('created_at', startIso);
      }

      const { data, count, error } = await query;
      if (error) throw new Error(error.message);

      return {
        rows: dedupeAndSortClosedOrders(
          (data ?? []) as unknown as AdminOrderRow[],
        ),
        totalCount: count ?? 0,
      };
    },
  });

  const closedResult = closedQuery.data ?? EMPTY_CLOSED_RESULT;
  const closedLoadFailed =
    closedQuery.data === undefined && closedQuery.errorUpdatedAt > 0;
  const closedOrders = closedResult.rows;
  const closedPagination = computeClosedPagination(
    closedResult.totalCount,
    closedPage,
    CLOSED_PAGE_SIZE,
  );

  // Sincronização entre abas para não duplicar alertas
  useEffect(() => {
    return subscribeAlertChannel((orderId) => {
      baselineSeenIdsRef.current?.add(orderId);
    });
  }, []);

  // Detecção deduplicada de novos pedidos e coalescing pós-reconexão
  useEffect(() => {
    // Sem dados carregados não há referência para decidir o que é pedido novo.
    if (loadedActiveOrders === undefined) return;

    if (baselineSeenIdsRef.current === null) {
      baselineSeenIdsRef.current = new Set(loadedActiveOrders.map((o) => o.id));
      return;
    }

    const { newOrders, coalescedCount } = detectNewUnalertedOrders(
      loadedActiveOrders,
      baselineSeenIdsRef.current,
      isReconnectSyncRef.current,
    );
    isReconnectSyncRef.current = false;

    if (newOrders.length === 0) return;

    for (const o of newOrders) {
      baselineSeenIdsRef.current.add(o.id);
      markOrderAlerted(o.id);
    }

    if (coalescedCount > 1) {
      setVisualAlert({
        title: `${coalescedCount} novos pedidos recebidos durante a reconexão.`,
      });
    } else {
      const latest = newOrders[newOrders.length - 1];
      if (latest) {
        setVisualAlert({
          title: `Novo pedido #${latest.order_number} de ${latest.customer_name}`,
          order: latest,
        });
      }
    }

    if (soundEnabled) {
      void playNewOrderChime().then((res) => {
        setSoundBlocked(res.blocked);
      });
    }
  }, [loadedActiveOrders, soundEnabled]);

  const handleToggleSound = async () => {
    if (soundEnabled) {
      setSoundEnabled(false);
      setSoundPreference(false, soundScope);
      setSoundBlocked(false);
      return;
    }

    try {
      const unlocked = await unlockAudio();
      setSoundEnabled(true);
      setSoundPreference(true, soundScope);
      setSoundBlocked(!unlocked);
      if (unlocked) {
        const res = await playNewOrderChime();
        setSoundBlocked(res.blocked);
      }
    } catch {
      setSoundEnabled(true);
      setSoundPreference(true, soundScope);
      setSoundBlocked(true);
    }
  };

  const handleTestSound = async () => {
    try {
      await unlockAudio();
      const res = await playNewOrderChime();
      setSoundBlocked(res.blocked);
    } catch {
      setSoundBlocked(true);
    }
  };

  const syncSelectedOrderFromCache = useCallback(
    (orderId: string) => {
      if (!tenant?.id) return;
      const freshActive =
        queryClient.getQueryData<AdminOrderRow[]>([
          'admin-orders-active',
          tenant.id,
        ]) ?? [];
      const found = freshActive.find((o) => o.id === orderId) ?? null;
      setSelectedOrder(found);
    },
    [queryClient, tenant?.id],
  );

  const handleConfirmPayment = async (order: AdminOrderRow) => {
    if (!supabase || !tenant || isStale) return;
    if (inFlightOrderIds.includes(order.id)) return;

    setActionFeedback(null);
    setInFlightOrderIds((prev) => [...prev, order.id]);

    try {
      const { data, error } = await supabase.rpc('confirm_order_payment', {
        p_order_id: order.id,
        p_expected_version: order.version,
      });

      if (error) {
        const mapped = mapOrderMutationError(error.message);
        setActionFeedback({ type: 'error', text: mapped.text });
        if (mapped.isUnauthorized) {
          await refreshUserDetails();
        }
        await invalidateOrders();
        if (mapped.isConflict) {
          syncSelectedOrderFromCache(order.id);
        }
        return;
      }

      const res = data as unknown as { already_confirmed?: boolean } | null;
      if (res?.already_confirmed) {
        setActionFeedback({
          type: 'info',
          text: `O pagamento do pedido #${order.order_number} já havia sido confirmado.`,
        });
      }

      await invalidateOrders();
      setSelectedOrder(null);
    } finally {
      setInFlightOrderIds((prev) => prev.filter((id) => id !== order.id));
    }
  };

  const handleTransition = async (
    order: AdminOrderRow,
    toStatus: OrderStatus,
    note?: string,
    estimatedMinutes?: number,
  ) => {
    if (!supabase || !tenant || isStale) return;
    if (inFlightOrderIds.includes(order.id)) return;

    setActionFeedback(null);
    setInFlightOrderIds((prev) => [...prev, order.id]);

    try {
      const { error } = await supabase.rpc('transition_order_status', {
        p_order_id: order.id,
        p_to_status: toStatus,
        p_expected_version: order.version,
        p_note: note,
        p_estimated_minutes: estimatedMinutes,
      });

      if (error) {
        const mapped = mapOrderMutationError(error.message);
        setActionFeedback({ type: 'error', text: mapped.text });
        if (mapped.isUnauthorized) {
          await refreshUserDetails();
        }
        await invalidateOrders();
        if (mapped.isConflict) {
          syncSelectedOrderFromCache(order.id);
        }
        return;
      }

      await invalidateOrders();
      setSelectedOrder(null);
    } finally {
      setInFlightOrderIds((prev) => prev.filter((id) => id !== order.id));
    }
  };

  const filterList = (list: AdminOrderRow[]) =>
    list.filter((o) => {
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

  const filteredActive = filterList(activeOrders);
  const filteredClosed = filterList(closedOrders);

  const pendingCount = activeOrders.filter(
    (o) => o.status === 'pending_confirmation',
  ).length;

  const formatElapsed = (iso: string) => {
    const mins = Math.max(
      0,
      Math.floor((nowMs - new Date(iso).getTime()) / 60_000),
    );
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

  const hasSyncError =
    connectionState !== 'offline' && (activeLoadFailed || activeSyncFailed);

  const connectionBadge = hasSyncError
    ? {
        label: 'Falha na sincronização',
        className: 'border-rose-500/40 bg-rose-500/10 text-rose-200',
        icon: <AlertTriangle className="h-3.5 w-3.5" />,
      }
    : connectionState === 'realtime'
      ? {
          label: 'Tempo real ativo',
          className: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
          icon: <Wifi className="h-3.5 w-3.5" />,
        }
      : connectionState === 'polling_fallback'
        ? {
            label: 'Modo contingência (polling)',
            className: 'border-amber-500/40 bg-amber-500/10 text-amber-300',
            icon: <RefreshCw className="h-3.5 w-3.5 animate-spin" />,
          }
        : connectionState === 'offline'
          ? {
              label: 'Sem conexão — dados podem estar desatualizados',
              className: 'border-rose-500/40 bg-rose-500/10 text-rose-200',
              icon: <WifiOff className="h-3.5 w-3.5" />,
            }
          : {
              label: 'Conectando...',
              className: 'border-[#2a2a32] bg-[#16161a] text-[#a1a1aa]',
              icon: <RefreshCw className="h-3.5 w-3.5 animate-spin" />,
            };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">
            Central de Pedidos
          </h1>
          <p className="text-xs text-[#a1a1aa]">
            Todos os pedidos ativos em tempo real e histórico paginado sem cortes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            data-testid="orders-connection-status"
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold ${connectionBadge.className}`}
          >
            {connectionBadge.icon}
            <span>{connectionBadge.label}</span>
          </span>

          <button
            type="button"
            disabled={isStale}
            onClick={() => void invalidateOrders()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#2a2a32] bg-[#16161a] px-3 py-2 text-xs font-semibold hover:border-[#dc2626] disabled:opacity-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Sincronizar</span>
          </button>

          <button
            type="button"
            onClick={() => void handleToggleSound()}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
              soundEnabled
                ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-300'
                : 'border-[#2a2a32] bg-[#16161a] text-[#f8f5f0] hover:border-[#dc2626]'
            }`}
          >
            {soundEnabled ? (
              <Volume2 className="h-3.5 w-3.5" />
            ) : (
              <VolumeX className="h-3.5 w-3.5" />
            )}
            <span>{soundEnabled ? 'Som ativo' : 'Ativar som'}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleTestSound()}
            className="rounded-lg border border-[#2a2a32] bg-[#16161a] px-3 py-2 text-xs font-semibold hover:border-[#dc2626]"
          >
            Testar som
          </button>

          <div className="flex rounded-lg border border-[#2a2a32] bg-[#16161a] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`inline-flex items-center gap-1 rounded px-2.5 py-1.5 font-semibold ${
                viewMode === 'kanban'
                  ? 'bg-[#dc2626] text-white'
                  : 'text-[#a1a1aa]'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>Quadro de pedidos</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1 rounded px-2.5 py-1.5 font-semibold ${
                viewMode === 'list'
                  ? 'bg-[#dc2626] text-white'
                  : 'text-[#a1a1aa]'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              <span>Lista</span>
            </button>
          </div>
        </div>
      </div>

      {soundBlocked ? (
        <div
          role="status"
          className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200"
        >
          Áudio bloqueado pelo navegador. Clique em <strong>Testar som</strong> para liberar o alerta sonoro nesta aba.
        </div>
      ) : null}

      {visualAlert ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/50 bg-emerald-500/15 px-4 py-2.5 text-xs font-semibold text-emerald-100"
        >
          <span>{visualAlert.title}</span>
          <div className="flex items-center gap-2">
            {visualAlert.order ? (
              <button
                type="button"
                onClick={() => {
                  setSelectedOrder(visualAlert.order ?? null);
                  setVisualAlert(null);
                }}
                className="rounded bg-emerald-600 px-2.5 py-1 text-white hover:bg-emerald-500"
              >
                Ver pedido
              </button>
            ) : null}
            <button
              type="button"
              aria-label="Dispensar alerta"
              onClick={() => setVisualAlert(null)}
              className="rounded p-1 hover:bg-black/20"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ) : null}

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

      {actionFeedback ? (
        <div
          role={actionFeedback.type === 'error' ? 'alert' : 'status'}
          className={`rounded-lg border px-4 py-2.5 text-xs ${
            actionFeedback.type === 'error'
              ? 'border-[#dc2626]/50 bg-[#dc2626]/10 text-red-200'
              : 'border-sky-500/40 bg-sky-500/10 text-sky-200'
          }`}
        >
          {actionFeedback.text}
        </div>
      ) : null}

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

      {activeSyncFailed || closedQuery.isRefetchError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-100"
        >
          <span>
            Não foi possível atualizar os pedidos. A lista pode estar
            desatualizada desde{' '}
            {formatDateTimeBR(
              new Date(
                activeSyncFailed
                  ? activeQuery.dataUpdatedAt
                  : closedQuery.dataUpdatedAt,
              ).toISOString(),
            )}
            .
          </span>
          <button
            type="button"
            onClick={() => void invalidateOrders()}
            className="rounded bg-rose-600 px-2.5 py-1 font-semibold text-white hover:bg-rose-500"
          >
            Tentar novamente
          </button>
        </div>
      ) : null}

      {activeLoadFailed ? (
        <div
          role="alert"
          className="flex h-64 flex-col items-center justify-center gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 text-center"
        >
          <AlertTriangle className="h-6 w-6 text-rose-300" />
          <p className="text-sm font-semibold text-rose-100">
            Não foi possível carregar os pedidos.
          </p>
          <p className="text-xs text-rose-200">
            Pode haver pedidos aguardando. Nova tentativa automática em instantes.
          </p>
          <button
            type="button"
            onClick={() => void invalidateOrders()}
            className="rounded-lg bg-[#dc2626] px-4 py-2 text-xs font-semibold text-white hover:bg-[#b91c1c]"
          >
            Tentar novamente
          </button>
        </div>
      ) : loadedActiveOrders === undefined ? (
        <div className="h-64 animate-pulse rounded-xl border border-[#2a2a32] bg-[#16161a]" />
      ) : viewMode === 'kanban' ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {KANBAN_COLUMNS.map((col) => {
            const isClosedCol = col.status === 'delivered';
            const colOrders = isClosedCol
              ? filteredClosed
              : filteredActive.filter((o) => o.status === col.status);
            const badgeCount = isClosedCol
              ? closedResult.totalCount
              : colOrders.length;

            return (
              <section
                key={col.status}
                className="flex flex-col rounded-xl border border-[#2a2a32] bg-[#16161a] p-3"
              >
                <div className="flex items-center justify-between border-b border-[#2a2a32] pb-2">
                  <h2 className="text-xs font-bold uppercase tracking-wider">
                    {isClosedCol ? 'Finalizados / Cancelados' : col.title}
                  </h2>
                  <span className="rounded bg-[#202026] px-2 py-0.5 text-xs font-bold tabular-nums">
                    {isClosedCol && closedQuery.data === undefined
                      ? '—'
                      : badgeCount}
                  </span>
                </div>

                {isClosedCol ? (
                  <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
                    <select
                      aria-label="Filtrar status finalizados"
                      value={closedStatusFilter}
                      onChange={(e) => {
                        setClosedStatusFilter(
                          e.target.value as 'all' | 'delivered' | 'cancelled',
                        );
                        setClosedPage(1);
                      }}
                      className="rounded border border-[#2a2a32] bg-[#0c0c0e] px-2 py-1"
                    >
                      <option value="all">Finalizados e cancelados</option>
                      <option value="delivered">Somente finalizados</option>
                      <option value="cancelled">Somente cancelados</option>
                    </select>
                    <select
                      aria-label="Filtrar período finalizados"
                      value={closedPeriodFilter}
                      onChange={(e) => {
                        setClosedPeriodFilter(
                          e.target.value as ClosedPeriodFilter,
                        );
                        setClosedPage(1);
                      }}
                      className="rounded border border-[#2a2a32] bg-[#0c0c0e] px-2 py-1"
                    >
                      <option value="today">Hoje</option>
                      <option value="7d">Últimos 7 dias</option>
                      <option value="30d">Últimos 30 dias</option>
                      <option value="all">Todo o período</option>
                    </select>
                  </div>
                ) : null}

                <div className="mt-3 max-h-[65vh] space-y-2.5 overflow-y-auto pr-1">
                  {isClosedCol && closedLoadFailed ? (
                    <p role="alert" className="py-6 text-center text-xs text-rose-300">
                      Falha ao carregar finalizados.
                    </p>
                  ) : isClosedCol && closedQuery.data === undefined ? (
                    <div className="h-24 animate-pulse rounded-lg bg-[#0c0c0e]" />
                  ) : colOrders.length === 0 ? (
                    <p className="py-6 text-center text-xs text-[#a1a1aa]">
                      Nenhum pedido
                    </p>
                  ) : (
                    colOrders.map((order) => {
                      const delayed = isDelayed(order);
                      const isMutating = inFlightOrderIds.includes(order.id);

                      return (
                        <article
                          key={order.id}
                          className={`rounded-lg border p-3 text-xs transition ${
                            order.status === 'pending_confirmation' &&
                            !order.viewed_at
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
                              {order.status === 'pending_confirmation' &&
                              !order.viewed_at ? (
                                <span className="rounded bg-[#dc2626] px-1.5 py-0.5 text-[10px] font-bold text-white">
                                  Novo
                                </span>
                              ) : null}
                              {order.status === 'cancelled' ? (
                                <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold text-rose-300">
                                  Cancelado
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
                          <p className="mt-1 font-semibold">
                            {order.customer_name}
                          </p>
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
                                disabled={isMutating || isStale}
                                onClick={() =>
                                  void handleTransition(
                                    order,
                                    'confirmed',
                                    'Aceito rapidamente.',
                                    45,
                                  )
                                }
                                className="min-h-[40px] rounded bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 sm:min-h-0 sm:py-1"
                              >
                                {isMutating ? 'Salvando...' : 'Aceitar'}
                              </button>
                            ) : null}
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>

                {isClosedCol && closedPagination.totalPages > 1 ? (
                  <div className="mt-2 flex items-center justify-between border-t border-[#2a2a32] pt-2 text-[11px] text-[#a1a1aa]">
                    <span>
                      Página {closedPagination.safePage} de{' '}
                      {closedPagination.totalPages}
                    </span>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        disabled={closedPage <= 1}
                        onClick={() => setClosedPage((p) => p - 1)}
                        className="rounded border border-[#2a2a32] px-2 py-1 disabled:opacity-40"
                      >
                        Anterior
                      </button>
                      <button
                        type="button"
                        disabled={closedPage >= closedPagination.totalPages}
                        onClick={() => setClosedPage((p) => p + 1)}
                        className="rounded border border-[#2a2a32] px-2 py-1 disabled:opacity-40"
                      >
                        Próxima
                      </button>
                    </div>
                  </div>
                ) : null}
              </section>
            );
          })}
        </div>
      ) : (
        <div className="space-y-4">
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
                {filteredActive.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-5 text-center text-[#a1a1aa]">
                      Nenhum pedido ativo encontrado.
                    </td>
                  </tr>
                ) : (
                  filteredActive.map((order) => (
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
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <OrderDetailModal
        order={selectedOrder}
        onClose={() => setSelectedOrder(null)}
        onTransition={handleTransition}
        onConfirmPayment={handleConfirmPayment}
        onPrint={(o) => setPrintOrder(o)}
        isMutating={
          selectedOrder ? inFlightOrderIds.includes(selectedOrder.id) : false
        }
        disabledOffline={isStale}
      />

      <ComandaPrintModal
        order={printOrder}
        tenantName={tenant?.name ?? ''}
        onClose={() => setPrintOrder(null)}
      />
    </div>
  );
}
