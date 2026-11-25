import { APP_TIMEZONE, ORDER_STATUS_LABELS, PAYMENT_METHOD_LABELS } from '@/config/constants';
import type { FulfillmentType, OrderStatus, PaymentMethod } from '@/types/domain';

export interface AdminOrderItemRow {
  id: string;
  item_name: string;
  item_description: string;
  quantity: number;
  unit_price_cents: number;
  total_price_cents: number;
  customization_snapshot: Record<string, unknown>;
  notes: string | null;
}

export interface AdminOrderRow {
  id: string;
  tenant_id: string;
  order_number: number;
  tracking_token: string;
  customer_name: string;
  customer_phone: string;
  fulfillment_type: FulfillmentType;
  delivery_cep: string | null;
  delivery_street: string | null;
  delivery_number: string | null;
  delivery_neighborhood: string | null;
  delivery_complement: string | null;
  delivery_reference: string | null;
  payment_method: PaymentMethod;
  change_for_cents: number | null;
  notes: string | null;
  subtotal_cents: number;
  discount_cents: number;
  delivery_fee_cents: number;
  total_cents: number;
  status: OrderStatus;
  estimated_delivery_minutes: number | null;
  cancellation_reason: string | null;
  viewed_at: string | null;
  version: number;
  payment_confirmed_at?: string | null;
  created_at: string;
  order_items?: AdminOrderItemRow[];
}

export type DashboardPeriod = 'today' | 'yesterday' | '7d' | '30d' | 'custom';

export function getSaoPauloDateKey(isoDate: string | Date): string {
  const d = typeof isoDate === 'string' ? new Date(isoDate) : isoDate;
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: APP_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

export function filterOrdersByPeriod(
  orders: AdminOrderRow[],
  period: DashboardPeriod,
  customStart?: string,
  customEnd?: string,
  now = new Date(),
): AdminOrderRow[] {
  const todayKey = getSaoPauloDateKey(now);
  const yesterdayDate = new Date(now.getTime() - 86_400_000);
  const yesterdayKey = getSaoPauloDateKey(yesterdayDate);
  const sevenDaysAgoKey = getSaoPauloDateKey(
    new Date(now.getTime() - 6 * 86_400_000),
  );
  const thirtyDaysAgoKey = getSaoPauloDateKey(
    new Date(now.getTime() - 29 * 86_400_000),
  );

  return orders.filter((order) => {
    const key = getSaoPauloDateKey(order.created_at);
    switch (period) {
      case 'today':
        return key === todayKey;
      case 'yesterday':
        return key === yesterdayKey;
      case '7d':
        return key >= sevenDaysAgoKey && key <= todayKey;
      case '30d':
        return key >= thirtyDaysAgoKey && key <= todayKey;
      case 'custom': {
        if (customStart && key < customStart) return false;
        if (customEnd && key > customEnd) return false;
        return true;
      }
    }
  });
}

export interface DashboardMetrics {
  registeredRevenueCents: number;
  receivedRevenueCents: number;
  completedRevenueCents: number;
  completedCount: number;
  confirmedPaymentRevenueCents: number;
  confirmedPaymentCount: number;
  totalOrders: number;
  averageTicketCents: number;
  inProgressCount: number;
  cancelledCount: number;
  deliveryCount: number;
  pickupCount: number;
  paymentBreakdown: Record<PaymentMethod, number>;
  topProducts: Array<{ name: string; quantity: number; revenueCents: number }>;
  salesByDay: Array<{ dateKey: string; totalCents: number; count: number }>;
}

export function computeDashboardMetrics(
  orders: AdminOrderRow[],
): DashboardMetrics {
  const nonCancelled = orders.filter((o) => o.status !== 'cancelled');
  const delivered = orders.filter((o) => o.status === 'delivered');
  const confirmedPaid = nonCancelled.filter((o) => Boolean(o.payment_confirmed_at));
  const inProgress = orders.filter(
    (o) => o.status !== 'delivered' && o.status !== 'cancelled',
  );
  const cancelled = orders.filter((o) => o.status === 'cancelled');

  const registeredRevenueCents = nonCancelled.reduce(
    (sum, o) => sum + o.total_cents,
    0,
  );
  const completedRevenueCents = delivered.reduce(
    (sum, o) => sum + o.total_cents,
    0,
  );
  const confirmedPaymentRevenueCents = confirmedPaid.reduce(
    (sum, o) => sum + o.total_cents,
    0,
  );

  const averageTicketCents =
    nonCancelled.length > 0
      ? Math.round(registeredRevenueCents / nonCancelled.length)
      : 0;

  const paymentBreakdown: Record<PaymentMethod, number> = {
    pix_on_delivery: 0,
    card_on_delivery: 0,
    cash: 0,
  };
  const productMap = new Map<
    string,
    { name: string; quantity: number; revenueCents: number }
  >();
  const dayMap = new Map<string, { totalCents: number; count: number }>();

  let deliveryCount = 0;
  let pickupCount = 0;

  for (const order of nonCancelled) {
    if (order.fulfillment_type === 'delivery') deliveryCount += 1;
    else pickupCount += 1;

    paymentBreakdown[order.payment_method] += 1;

    const dayKey = getSaoPauloDateKey(order.created_at);
    const dayEntry = dayMap.get(dayKey) ?? { totalCents: 0, count: 0 };
    dayEntry.totalCents += order.total_cents;
    dayEntry.count += 1;
    dayMap.set(dayKey, dayEntry);

    for (const item of order.order_items ?? []) {
      const existing = productMap.get(item.item_name) ?? {
        name: item.item_name,
        quantity: 0,
        revenueCents: 0,
      };
      existing.quantity += item.quantity;
      existing.revenueCents += item.total_price_cents;
      productMap.set(item.item_name, existing);
    }
  }

  const topProducts = Array.from(productMap.values())
    .sort((a, b) => b.quantity - a.quantity)
    .slice(0, 5);

  const salesByDay = Array.from(dayMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([dateKey, val]) => ({
      dateKey,
      totalCents: val.totalCents,
      count: val.count,
    }));

  return {
    registeredRevenueCents,
    receivedRevenueCents: completedRevenueCents,
    completedRevenueCents,
    completedCount: delivered.length,
    confirmedPaymentRevenueCents,
    confirmedPaymentCount: confirmedPaid.length,
    totalOrders: orders.length,
    averageTicketCents,
    inProgressCount: inProgress.length,
    cancelledCount: cancelled.length,
    deliveryCount,
    pickupCount,
    paymentBreakdown,
    topProducts,
    salesByDay,
  };
}

export function buildOrdersCsv(
  orders: AdminOrderRow[],
  includePii: boolean,
): string {
  const headers = includePii
    ? [
        'Numero',
        'Data',
        'Status',
        'Cliente',
        'Telefone',
        'Tipo',
        'Pagamento',
        'Total_BRL',
      ]
    : ['Numero', 'Data', 'Status', 'Tipo', 'Pagamento', 'Total_BRL'];

  const rows = orders.map((o) => {
    const total = (o.total_cents / 100).toFixed(2).replace('.', ',');
    const base = [
      String(o.order_number),
      o.created_at,
      ORDER_STATUS_LABELS[o.status],
      o.fulfillment_type === 'delivery' ? 'Entrega' : 'Retirada',
      PAYMENT_METHOD_LABELS[o.payment_method],
      total,
    ];
    if (includePii) {
      return [
        base[0],
        base[1],
        base[2],
        `"${o.customer_name.replace(/"/g, '""')}"`,
        `"${o.customer_phone.replace(/"/g, '""')}"`,
        base[3],
        base[4],
        base[5],
      ].join(';');
    }
    return base.join(';');
  });

  return [headers.join(';'), ...rows].join('\n');
}
