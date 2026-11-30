import type { AdminOrderRow } from '@/features/admin/lib/analytics';
import type { OrderStatus } from '@/types/domain';

export const ACTIVE_ORDER_STATUSES: readonly OrderStatus[] = [
  'pending_confirmation',
  'confirmed',
  'preparing',
  'ready_for_pickup',
  'out_for_delivery',
];

export const CLOSED_ORDER_STATUSES: readonly OrderStatus[] = [
  'delivered',
  'cancelled',
];

export type ClosedPeriodFilter = 'today' | '7d' | '30d' | 'all';

export function isActiveOrderStatus(status: OrderStatus): boolean {
  return status !== 'delivered' && status !== 'cancelled';
}

export function dedupeAndSortActiveOrders(
  orders: AdminOrderRow[],
): AdminOrderRow[] {
  const byId = new Map<string, AdminOrderRow>();
  for (const order of orders) {
    if (!isActiveOrderStatus(order.status)) continue;
    const existing = byId.get(order.id);
    if (!existing || order.version >= existing.version) {
      byId.set(order.id, order);
    }
  }
  return Array.from(byId.values()).sort((a, b) => {
    const timeDiff =
      new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
    if (timeDiff !== 0) return timeDiff;
    return a.order_number - b.order_number;
  });
}

export function dedupeAndSortClosedOrders(
  orders: AdminOrderRow[],
): AdminOrderRow[] {
  const byId = new Map<string, AdminOrderRow>();
  for (const order of orders) {
    if (isActiveOrderStatus(order.status)) continue;
    const existing = byId.get(order.id);
    if (!existing || order.version >= existing.version) {
      byId.set(order.id, order);
    }
  }
  return Array.from(byId.values()).sort((a, b) => {
    const timeDiff =
      new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    if (timeDiff !== 0) return timeDiff;
    return b.order_number - a.order_number;
  });
}

export function computePeriodStartIso(
  period: ClosedPeriodFilter,
  now = new Date(),
): string | null {
  if (period === 'all') return null;
  const start = new Date(now);
  if (period === 'today') {
    start.setHours(0, 0, 0, 0);
  } else if (period === '7d') {
    start.setDate(start.getDate() - 6);
    start.setHours(0, 0, 0, 0);
  } else if (period === '30d') {
    start.setDate(start.getDate() - 29);
    start.setHours(0, 0, 0, 0);
  }
  return start.toISOString();
}

export function computeClosedPagination(
  totalCount: number,
  page: number,
  pageSize: number,
): {
  totalPages: number;
  safePage: number;
  offset: number;
} {
  const safeSize = Math.max(1, pageSize);
  const totalPages = Math.max(1, Math.ceil(totalCount / safeSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const offset = (safePage - 1) * safeSize;
  return { totalPages, safePage, offset };
}

/** Depois de uma falha, insiste no intervalo curto mesmo com o realtime ativo. */
export function ordersRefetchInterval(
  status: 'pending' | 'error' | 'success',
  pollingIntervalMs: number | false,
): number | false {
  if (pollingIntervalMs === false) return false;
  return status === 'error' ? 5_000 : pollingIntervalMs;
}

export function mapOrderMutationError(message: string): {
  isConflict: boolean;
  isUnauthorized: boolean;
  text: string;
} {
  const upper = message.toUpperCase();
  if (upper.includes('FAILED TO FETCH') || upper.includes('NETWORKERROR')) {
    // A resposta se perdeu: a alteração pode ou não ter sido gravada.
    return {
      isConflict: true,
      isUnauthorized: false,
      text: 'Falha de conexão. Confira o status atual do pedido antes de tentar de novo.',
    };
  }
  if (upper.includes('CONCURRENT_MODIFICATION')) {
    return {
      isConflict: true,
      isUnauthorized: false,
      text: 'Este pedido foi alterado por outro operador. Os dados foram atualizados.',
    };
  }
  if (upper.includes('INVALID_STATUS_TRANSITION')) {
    return {
      isConflict: true,
      isUnauthorized: false,
      text: 'Esta transição não é mais válida porque o status do pedido mudou.',
    };
  }
  if (upper.includes('CANCELLATION_REASON_REQUIRED')) {
    return {
      isConflict: false,
      isUnauthorized: false,
      text: 'Informe o motivo do cancelamento.',
    };
  }
  if (upper.includes('CANCELLED_ORDER_CANNOT_CONFIRM_PAYMENT')) {
    return {
      isConflict: true,
      isUnauthorized: false,
      text: 'Não é possível confirmar pagamento de um pedido cancelado.',
    };
  }
  if (upper.includes('UNAUTHORIZED') || upper.includes('MFA_AAL2_REQUIRED')) {
    return {
      isConflict: false,
      isUnauthorized: true,
      text: 'Sua permissão para operar pedidos foi revogada ou exige verificação.',
    };
  }
  return {
    isConflict: false,
    isUnauthorized: false,
    text: `Erro ao atualizar pedido: ${message}`,
  };
}
