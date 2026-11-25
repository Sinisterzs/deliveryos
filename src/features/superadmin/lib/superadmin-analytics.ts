import type { Database } from '@/types/database';

type SubscriptionRow = Database['public']['Tables']['subscriptions']['Row'];
type PaymentRow = Database['public']['Tables']['subscription_payments']['Row'];

export interface PlatformMetrics {
  total_tenants: number;
  active_tenants: number;
  demo_tenants: number;
  suspended_tenants: number;
  archived_tenants: number;
  overdue_subscriptions: number;
  expiring_soon_subscriptions: number;
  contracted_mrr_cents: number;
  projected_arr_cents: number;
  received_total_cents: number;
  received_this_month_cents: number;
  pending_receivables_cents: number;
  total_orders_count: number;
  orders_this_month_count: number;
  tenant_growth: Array<{ month: string; count: number }>;
}

export function computeContractedMrrCents(
  subscriptions: Array<
    Pick<SubscriptionRow, 'status' | 'monthly_price_cents' | 'discount_cents'>
  >,
): number {
  return subscriptions.reduce((sum, sub) => {
    if (sub.status === 'active' || sub.status === 'past_due') {
      return sum + Math.max(0, sub.monthly_price_cents - sub.discount_cents);
    }
    return sum;
  }, 0);
}

export function computeProjectedArrCents(mrrCents: number): number {
  return Math.max(0, mrrCents) * 12;
}

export function computeReceivedTotalCents(
  payments: Array<Pick<PaymentRow, 'status' | 'amount_cents'>>,
): number {
  return payments.reduce(
    (sum, p) => (p.status === 'paid' ? sum + p.amount_cents : sum),
    0,
  );
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = String(value ?? '');
  if (str.includes(';') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildFinanceCsv(
  rows: Array<{
    tenantName: string;
    paymentKind: string;
    status: string;
    amountCents: number;
    dueDate: string;
    paidAt: string | null;
    paymentMethod: string | null;
    referenceMonth: string | null;
  }>,
): string {
  const header = [
    'Estabelecimento',
    'Tipo',
    'Status',
    'Valor (R$)',
    'Vencimento',
    'Pago em',
    'Forma de pagamento',
    'Referência',
  ].join(';');

  const lines = rows.map((r) =>
    [
      escapeCsvCell(r.tenantName),
      escapeCsvCell(r.paymentKind),
      escapeCsvCell(r.status),
      escapeCsvCell((r.amountCents / 100).toFixed(2).replace('.', ',')),
      escapeCsvCell(r.dueDate),
      escapeCsvCell(r.paidAt ?? ''),
      escapeCsvCell(r.paymentMethod ?? ''),
      escapeCsvCell(r.referenceMonth ?? ''),
    ].join(';'),
  );

  return [header, ...lines].join('\n');
}

export function buildSubscriptionsCsv(
  rows: Array<{
    tenantName: string;
    tenantSlug: string;
    planName: string;
    status: string;
    monthlyPriceCents: number;
    discountCents: number;
    currentPeriodEnd: string;
  }>,
): string {
  const header = [
    'Estabelecimento',
    'Slug',
    'Plano',
    'Status',
    'Mensalidade (R$)',
    'Desconto (R$)',
    'Vencimento',
  ].join(';');

  const lines = rows.map((r) =>
    [
      escapeCsvCell(r.tenantName),
      escapeCsvCell(r.tenantSlug),
      escapeCsvCell(r.planName),
      escapeCsvCell(r.status),
      escapeCsvCell((r.monthlyPriceCents / 100).toFixed(2).replace('.', ',')),
      escapeCsvCell((r.discountCents / 100).toFixed(2).replace('.', ',')),
      escapeCsvCell(r.currentPeriodEnd.slice(0, 10)),
    ].join(';'),
  );

  return [header, ...lines].join('\n');
}
