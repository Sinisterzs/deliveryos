import { useCallback, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAdminContext } from '@/features/admin/admin-context';
import { useAuth } from '@/features/auth/auth-context';
import type { AdminOrderRow } from '@/features/admin/lib/analytics';
import { mapOrderMutationError } from '@/features/admin/lib/orders-reliability';
import { getSupabaseClient } from '@/lib/supabase';
import type { OrderStatus } from '@/types/domain';

const ORDER_LIST_KEYS = [
  'admin-orders-active',
  'admin-orders-closed',
  'admin-history-orders',
];

/** Recarrega todas as listas de pedidos do estabelecimento atual. */
export function useRefreshOrders() {
  const { tenant } = useAdminContext();
  const queryClient = useQueryClient();

  return useCallback(async () => {
    if (!tenant?.id) return;
    await Promise.all(
      ORDER_LIST_KEYS.map((key) =>
        queryClient.invalidateQueries({ queryKey: [key, tenant.id] }),
      ),
    );
  }, [queryClient, tenant?.id]);
}

/** Mudança de status e confirmação de pagamento, sempre pelas RPCs. */
export function useOrderActions(options: {
  blocked?: boolean;
  setSelectedOrder: (order: AdminOrderRow | null) => void;
  /** Versão atual do pedido nas listas já recarregadas. */
  findOrder: (orderId: string) => AdminOrderRow | undefined;
}) {
  const { blocked = false, setSelectedOrder, findOrder } = options;
  const { refreshUserDetails } = useAuth();
  const supabase = getSupabaseClient();
  const refreshOrders = useRefreshOrders();
  const [feedback, setFeedback] = useState<{
    type: 'error' | 'info';
    text: string;
  } | null>(null);
  const [inFlightOrderIds, setInFlightOrderIds] = useState<string[]>([]);

  const run = async (
    order: AdminOrderRow,
    call: (client: NonNullable<typeof supabase>) => PromiseLike<{
      data: unknown;
      error: { message: string } | null;
    }>,
    onData?: (data: unknown) => void,
  ) => {
    if (!supabase || blocked) return;
    if (inFlightOrderIds.includes(order.id)) return;

    setFeedback(null);
    setInFlightOrderIds((prev) => [...prev, order.id]);

    try {
      const { data, error } = await call(supabase);

      if (error) {
        const mapped = mapOrderMutationError(error.message);
        setFeedback({ type: 'error', text: mapped.text });
        if (mapped.isUnauthorized) {
          await refreshUserDetails();
        }
        await refreshOrders();
        if (mapped.isConflict) {
          setSelectedOrder(findOrder(order.id) ?? null);
        }
        return;
      }

      onData?.(data);
      await refreshOrders();
      setSelectedOrder(null);
    } finally {
      setInFlightOrderIds((prev) => prev.filter((id) => id !== order.id));
    }
  };

  const transition = (
    order: AdminOrderRow,
    toStatus: OrderStatus,
    note?: string,
    estimatedMinutes?: number,
  ) =>
    run(order, (client) =>
      client.rpc('transition_order_status', {
        p_order_id: order.id,
        p_to_status: toStatus,
        p_expected_version: order.version,
        p_note: note,
        p_estimated_minutes: estimatedMinutes,
      }),
    );

  const confirmPayment = (order: AdminOrderRow) =>
    run(
      order,
      (client) =>
        client.rpc('confirm_order_payment', {
          p_order_id: order.id,
          p_expected_version: order.version,
        }),
      (data) => {
        const result = data as { already_confirmed?: boolean } | null;
        if (result?.already_confirmed) {
          setFeedback({
            type: 'info',
            text: `O pagamento do pedido #${order.order_number} já havia sido confirmado.`,
          });
        }
      },
    );

  return { transition, confirmPayment, feedback, setFeedback, inFlightOrderIds };
}
