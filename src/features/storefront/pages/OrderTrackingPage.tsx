import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Bike,
  CheckCircle2,
  Clock,
  Flame,
  Home,
  Info,
  PackageCheck,
  RefreshCw,
  WifiOff,
  XCircle,
} from 'lucide-react';
import { ORDER_STATUS_LABELS, PAYMENT_METHOD_LABELS } from '@/config/constants';
import { env, isSupabaseConfigured } from '@/config/env';
import { formatCurrencyFromCents, formatDateTimeBR } from '@/lib/format';
import { fetchOrderTrackingFromSupabase } from '@/features/storefront/services/orders';
import { useTenantContext } from '@/features/tenant/tenant-context';
import type { OrderStatus } from '@/types/domain';

const DELIVERY_STATUS_SEQUENCE: OrderStatus[] = [
  'pending_confirmation',
  'confirmed',
  'preparing',
  'out_for_delivery',
  'delivered',
];

const PICKUP_STATUS_SEQUENCE: OrderStatus[] = [
  'pending_confirmation',
  'confirmed',
  'preparing',
  'ready_for_pickup',
  'delivered',
];

function StatusIcon({
  status,
  className,
}: {
  status: OrderStatus;
  className?: string;
}) {
  switch (status) {
    case 'pending_confirmation':
      return <Clock className={className} />;
    case 'confirmed':
      return <CheckCircle2 className={className} />;
    case 'preparing':
      return <Flame className={className} />;
    case 'ready_for_pickup':
      return <PackageCheck className={className} />;
    case 'out_for_delivery':
      return <Bike className={className} />;
    case 'delivered':
      return <Home className={className} />;
    case 'cancelled':
      return <XCircle className={className} />;
  }
}

export function OrderTrackingPage() {
  const { slug, storefront } = useTenantContext();
  const { token = '' } = useParams<{ token: string }>();
  const supabaseReady = isSupabaseConfigured(env);
  const isDemoToken = token.startsWith('tok_demo_');

  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const {
    data: realOrder,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ['order-tracking', slug, token],
    queryFn: () => fetchOrderTrackingFromSupabase(slug, token),
    enabled: Boolean(supabaseReady && !isDemoToken && token),
    refetchOnReconnect: true,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      if (status === 'delivered' || status === 'cancelled') {
        return false;
      }
      return 5000;
    },
  });

  const fallbackDemoOrder = useMemo(() => {
    if (!isDemoToken && supabaseReady) {
      return null;
    }
    return {
      tracking_token: token,
      order_number: 1,
      status: 'confirmed' as OrderStatus,
      fulfillment_type: 'delivery' as const,
      payment_method: 'pix_on_delivery' as const,
      subtotal_cents: 6500,
      discount_cents: 0,
      delivery_fee_cents: 600,
      total_cents: 7100,
      created_at: new Date().toISOString(),
      estimated_delivery_min: storefront?.tenant.estimatedDeliveryMinutesMin ?? 40,
      estimated_delivery_max: storefront?.tenant.estimatedDeliveryMinutesMax ?? 55,
      tenant_name: storefront?.tenant.name ?? slug,
      items: [
        {
          id: 'demo-item-1',
          item_name: 'Pizza Média (Calabresa / Mussarela)',
          item_description: '30 cm, 6 fatias',
          quantity: 1,
          unit_price_cents: 6500,
          total_price_cents: 6500,
        },
      ],
      timeline: [
        {
          to_status: 'pending_confirmation' as OrderStatus,
          note: 'Pedido recebido pelo estabelecimento.',
          created_at: new Date().toISOString(),
        },
        {
          to_status: 'confirmed' as OrderStatus,
          note: 'Pedido confirmado para preparo.',
          created_at: new Date().toISOString(),
        },
      ],
    };
  }, [isDemoToken, supabaseReady, token, storefront, slug]);

  const order = realOrder ?? fallbackDemoOrder;

  if (isLoading && !order) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 py-8">
        <div className="h-44 animate-pulse rounded-lg bg-[var(--tenant-surface)]" />
        <div className="h-32 animate-pulse rounded-lg bg-[var(--tenant-surface)]" />
      </div>
    );
  }

  if (!order) {
    return (
      <div className="mx-auto max-w-xl rounded-lg border border-[var(--tenant-border)] bg-[var(--tenant-surface)] p-8 text-center">
        <h1 className="text-xl font-bold text-[var(--tenant-text)]">
          Pedido não encontrado
        </h1>
        <p className="mt-2 text-sm text-[var(--tenant-text-muted)]">
          Verifique se o link de acompanhamento está correto.
        </p>
        <Link
          to={`/loja/${slug}`}
          className="mt-5 inline-flex min-h-[42px] items-center rounded-lg bg-[var(--tenant-primary)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--tenant-primary-hover)]"
        >
          Voltar para a loja
        </Link>
      </div>
    );
  }

  const statusSequence =
    order.fulfillment_type === 'pickup'
      ? PICKUP_STATUS_SEQUENCE
      : DELIVERY_STATUS_SEQUENCE;
  const currentIndex = statusSequence.indexOf(order.status);

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      {!isOnline ? (
        <div className="flex items-center gap-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
          <WifiOff className="h-4 w-4 shrink-0" />
          <p>
            Sem conexão com a internet. O acompanhamento será retomado
            automaticamente ao reconectar.
          </p>
        </div>
      ) : null}

      {isDemoToken ? (
        <div className="flex items-center gap-2.5 rounded-lg border border-[var(--tenant-border)] bg-[var(--tenant-surface)] px-4 py-2.5 text-xs text-[var(--tenant-text-muted)]">
          <Info className="h-4 w-4 shrink-0 text-[var(--tenant-primary)]" />
          <p>Ambiente demonstrativo: o andamento abaixo é ilustrativo.</p>
        </div>
      ) : null}

      <section className="rounded-lg border border-[var(--tenant-border)] bg-[var(--tenant-surface)] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="font-mono text-xs text-[var(--tenant-text-muted)]">
              Pedido #{order.order_number}
            </span>
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-[var(--tenant-text)]">
              {ORDER_STATUS_LABELS[order.status]}
            </h1>
            {order.fulfillment_type === 'delivery' ? (
              <p className="mt-1 text-xs text-[var(--tenant-text-muted)]">
                Previsão estimada: {order.estimated_delivery_min}–
                {order.estimated_delivery_max} min
              </p>
            ) : null}
          </div>

          {!isDemoToken ? (
            <button
              type="button"
              onClick={() => void refetch()}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[var(--tenant-border)] bg-[var(--tenant-surface-elevated)] px-3 py-2 text-xs font-semibold text-[var(--tenant-text)] transition hover:border-[var(--tenant-primary)]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Atualizar</span>
            </button>
          ) : null}
        </div>

        <ol className="mt-6 space-y-1">
          {statusSequence.map((stepStatus, idx) => {
            const reached = idx <= currentIndex;
            const isCurrent = idx === currentIndex;
            const isLast = idx === statusSequence.length - 1;
            const entry = order.timeline.find((t) => t.to_status === stepStatus);

            return (
              <li key={stepStatus} className="relative flex gap-3.5 pb-5 last:pb-0">
                {!isLast ? (
                  <span
                    aria-hidden="true"
                    className={`absolute top-9 left-4 h-[calc(100%-24px)] w-px ${
                      idx < currentIndex
                        ? 'bg-[var(--tenant-primary)]/60'
                        : 'bg-[var(--tenant-border)]'
                    }`}
                  />
                ) : null}

                <span
                  className={`relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border ${
                    isCurrent
                      ? 'border-[var(--tenant-primary)] bg-[var(--tenant-primary)] text-white'
                      : reached
                        ? 'border-[var(--tenant-primary)]/50 bg-[var(--tenant-primary)]/15 text-[var(--tenant-primary)]'
                        : 'border-[var(--tenant-border)] bg-[var(--tenant-bg)] text-[var(--tenant-text-muted)]'
                  }`}
                >
                  <StatusIcon status={stepStatus} className="h-4 w-4" />
                </span>

                <div className="pt-0.5">
                  <p
                    className={`text-sm font-semibold ${
                      reached
                        ? 'text-[var(--tenant-text)]'
                        : 'text-[var(--tenant-text-muted)]'
                    }`}
                  >
                    {ORDER_STATUS_LABELS[stepStatus]}
                  </p>
                  {entry ? (
                    <p className="text-xs text-[var(--tenant-text-muted)]">
                      {formatDateTimeBR(entry.created_at)}
                      {entry.note ? ` — ${entry.note}` : ''}
                    </p>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      <section className="rounded-lg border border-[var(--tenant-border)] bg-[var(--tenant-surface)] p-5 sm:p-6">
        <h2 className="text-base font-bold text-[var(--tenant-text)]">
          Detalhes do pedido
        </h2>
        <p className="mt-1 text-xs text-[var(--tenant-text-muted)]">
          Pagamento: {PAYMENT_METHOD_LABELS[order.payment_method]}
        </p>

        <ul className="mt-4 space-y-2 border-y border-[var(--tenant-border)] py-3 text-sm">
          {order.items.map((item) => (
            <li key={item.id} className="flex justify-between gap-2">
              <span>
                {item.quantity}x {item.item_name}
              </span>
              <span className="font-semibold tabular-nums">
                {formatCurrencyFromCents(item.total_price_cents)}
              </span>
            </li>
          ))}
        </ul>

        <div className="mt-3 flex justify-between text-base font-extrabold text-[var(--tenant-cream)]">
          <span>Total</span>
          <span className="tabular-nums">
            {formatCurrencyFromCents(order.total_cents)}
          </span>
        </div>

        <div className="mt-6">
          <Link
            to={`/loja/${slug}`}
            className="inline-flex min-h-[42px] items-center rounded-lg bg-[var(--tenant-primary)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--tenant-primary-hover)]"
          >
            Voltar para {order.tenant_name}
          </Link>
        </div>
      </section>
    </div>
  );
}
