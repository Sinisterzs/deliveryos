import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AlertTriangle, Info, Loader2, MapPin, Store, Tag } from 'lucide-react';
import { PAYMENT_METHOD_LABELS } from '@/config/constants';
import { env, isSupabaseConfigured } from '@/config/env';
import { revalidateCartAgainstCatalog } from '@/lib/cart-revalidation';
import { lookupCep } from '@/lib/cep';
import { formatCurrencyFromCents } from '@/lib/format';
import {
  submitOrderToSupabase,
  validateCouponOnSupabase,
} from '@/features/storefront/services/orders';
import { useTenantContext } from '@/features/tenant/tenant-context';
import { getCartSubtotalCents, useCartStore } from '@/stores/cart-store';

const checkoutSchema = z
  .object({
    fulfillmentType: z.enum(['delivery', 'pickup']),
    customerName: z.string().min(2, 'Informe seu nome completo'),
    customerPhone: z.string().min(8, 'Informe um telefone válido'),
    cep: z.string().optional(),
    street: z.string().optional(),
    number: z.string().optional(),
    zoneId: z.string().optional(),
    complement: z.string().optional(),
    reference: z.string().optional(),
    paymentMethod: z.enum(['cash', 'card_on_delivery', 'pix_on_delivery']),
    changeFor: z.string().optional(),
    notes: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.fulfillmentType === 'delivery') {
      if (!data.street || data.street.trim().length < 2) {
        ctx.addIssue({
          code: 'custom',
          path: ['street'],
          message: 'Informe a rua para entrega',
        });
      }
      if (!data.number || data.number.trim().length < 1) {
        ctx.addIssue({
          code: 'custom',
          path: ['number'],
          message: 'Informe o número',
        });
      }
      if (!data.zoneId) {
        ctx.addIssue({
          code: 'custom',
          path: ['zoneId'],
          message: 'Selecione o bairro',
        });
      }
    }
  });

type CheckoutFormValues = z.infer<typeof checkoutSchema>;

function parseCurrencyInputToCents(raw?: string): number | null {
  if (!raw) return null;
  const normalized = raw.replace(/[^\d.,]/g, '').replace(',', '.');
  const parsed = Number.parseFloat(normalized);
  if (Number.isNaN(parsed) || parsed < 0) return null;
  return Math.round(parsed * 100);
}

export function StoreCheckoutPage() {
  const navigate = useNavigate();
  const { slug, storefront } = useTenantContext();
  const items = useCartStore((state) => state.getTenantItems(slug));
  const clearTenantCart = useCartStore((state) => state.clearTenantCart);
  const syncRevalidatedItems = useCartStore(
    (state) => state.syncRevalidatedItems,
  );

  const zones = useMemo(
    () => storefront?.deliveryZones ?? [],
    [storefront?.deliveryZones],
  );

  const [idempotencyKey] = useState(() =>
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `ord-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
  );
  const [cepLoading, setCepLoading] = useState(false);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountCents: number;
  } | null>(null);
  const [couponMessage, setCouponMessage] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const revalidation = useMemo(() => {
    if (!storefront || items.length === 0) {
      return { validItems: items, removedItems: [], priceChanges: [] };
    }
    return revalidateCartAgainstCatalog(items, storefront);
  }, [items, storefront]);

  const hasPendingCartChanges =
    revalidation.removedItems.length > 0 ||
    revalidation.priceChanges.length > 0;

  const {
    register,
    watch,
    setValue,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<CheckoutFormValues>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: {
      fulfillmentType: 'delivery',
      customerName: '',
      customerPhone: '',
      cep: '',
      street: '',
      number: '',
      zoneId: zones[0]?.id ?? '',
      complement: '',
      reference: '',
      paymentMethod: 'pix_on_delivery',
      changeFor: '',
      notes: '',
    },
  });

  const fulfillmentType = watch('fulfillmentType');
  const paymentMethod = watch('paymentMethod');
  const selectedZoneId = watch('zoneId');
  const cepValue = watch('cep');

  const selectedZone = useMemo(
    () => zones.find((z) => z.id === selectedZoneId),
    [zones, selectedZoneId],
  );

  const subtotalCents = getCartSubtotalCents(items);
  const discountCents = appliedCoupon?.discountCents ?? 0;
  const deliveryFeeCents =
    fulfillmentType === 'delivery' ? (selectedZone?.feeCents ?? 0) : 0;
  const totalCents = Math.max(
    0,
    subtotalCents - discountCents + deliveryFeeCents,
  );

  const supabaseReady = isSupabaseConfigured(env);
  const canAcceptRealOrders = Boolean(
    supabaseReady &&
      storefront?.tenant.acceptingOrders &&
      storefront?.tenant.isManuallyOpen &&
      storefront?.tenant.subscriptionStatus === 'active',
  );

  const handleCepLookup = async () => {
    if (!cepValue) return;
    setCepLoading(true);
    const result = await lookupCep(cepValue);
    setCepLoading(false);
    if (!result) return;
    if (result.street) {
      setValue('street', result.street, { shouldValidate: true });
    }
    if (result.neighborhood) {
      const matchedZone = zones.find((z) =>
        z.neighborhood
          .toLowerCase()
          .includes(result.neighborhood.toLowerCase()),
      );
      if (matchedZone) {
        setValue('zoneId', matchedZone.id, { shouldValidate: true });
      }
    }
  };

  const handleApplyCoupon = async () => {
    const code = couponInput.trim();
    if (!code) return;
    const res = await validateCouponOnSupabase(slug, code, subtotalCents);
    setCouponMessage(res.message);
    if (res.valid && res.code && typeof res.discount_cents === 'number') {
      setAppliedCoupon({ code: res.code, discountCents: res.discount_cents });
    } else {
      setAppliedCoupon(null);
    }
  };

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-xl rounded-lg border border-[var(--tenant-border)] bg-[var(--tenant-surface)] p-8 text-center">
        <h1 className="text-xl font-bold text-[var(--tenant-text)]">
          Nenhum item para finalizar
        </h1>
        <p className="mt-2 text-sm text-[var(--tenant-text-muted)]">
          Adicione itens ao carrinho antes de acessar o checkout.
        </p>
        <Link
          to={`/loja/${slug}/cardapio`}
          className="mt-5 inline-flex min-h-[44px] items-center rounded-lg bg-[var(--tenant-primary)] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[var(--tenant-primary-hover)]"
        >
          Ir para o cardápio
        </Link>
      </div>
    );
  }

  const onSubmit = async (values: CheckoutFormValues) => {
    setSubmitError(null);

    if (hasPendingCartChanges) {
      setSubmitError(
        'Revise e confirme as alterações do carrinho antes de finalizar o pedido.',
      );
      return;
    }

    if (!canAcceptRealOrders) {
      setSubmitError(
        'O recebimento de pedidos online está desabilitado para este estabelecimento.',
      );
      return;
    }

    try {
      const response = await submitOrderToSupabase({
        tenant_slug: slug,
        idempotency_key: idempotencyKey,
        fulfillment_type: values.fulfillmentType,
        payment_method: values.paymentMethod,
        customer_name: values.customerName.trim(),
        customer_phone: values.customerPhone.trim(),
        delivery_cep: values.cep?.trim() || undefined,
        delivery_street: values.street?.trim() || undefined,
        delivery_number: values.number?.trim() || undefined,
        delivery_complement: values.complement?.trim() || undefined,
        delivery_reference: values.reference?.trim() || undefined,
        delivery_zone_id:
          values.fulfillmentType === 'delivery' ? values.zoneId : undefined,
        coupon_code: appliedCoupon?.code,
        change_for_cents:
          values.paymentMethod === 'cash'
            ? parseCurrencyInputToCents(values.changeFor)
            : null,
        notes: values.notes?.trim() || undefined,
        items: items.map((item) => {
          if (item.kind === 'pizza' && item.sizeId && item.flavorIds?.length) {
            return {
              kind: 'pizza' as const,
              size_id: item.sizeId,
              flavor_ids: item.flavorIds,
              crust_id: item.crustId,
              extra_ids: item.extraIds ?? [],
              quantity: item.quantity,
              notes: item.notes,
            };
          }
          return {
            kind: item.kind === 'combo' ? ('combo' as const) : ('standard' as const),
            product_id: item.productId,
            quantity: item.quantity,
            notes: item.notes,
          };
        }),
      });

      clearTenantCart(slug);
      navigate(`/loja/${slug}/pedido/${response.tracking_token}`);
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Não foi possível concluir seu pedido. Tente novamente.',
      );
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {!canAcceptRealOrders ? (
        <div className="flex items-start gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-200">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            <strong>Recebimento de pedidos desabilitado:</strong> este
            estabelecimento está em modo demonstrativo e não aceita pedidos
            reais no momento.
          </p>
        </div>
      ) : null}

      {submitError ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-lg border border-[var(--tenant-primary)]/50 bg-[var(--tenant-primary)]/10 p-4 text-xs text-red-200"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--tenant-primary)]" />
          <p>{submitError}</p>
        </div>
      ) : null}

      <h1 className="text-2xl font-extrabold tracking-tight text-[var(--tenant-text)]">
        Finalizar Pedido
      </h1>

      {hasPendingCartChanges ? (
        <div
          role="alert"
          className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-200 space-y-2"
        >
          <p className="font-bold text-amber-100">
            O cardápio foi atualizado enquanto você montava o pedido:
          </p>
          {revalidation.removedItems.map((rem) => (
            <p key={rem.id}>
              • <strong>{rem.name}</strong> ficou indisponível e será removido.
            </p>
          ))}
          {revalidation.priceChanges.map((chg) => (
            <p key={chg.itemId}>
              • <strong>{chg.itemName}</strong>: preço alterado de{' '}
              {formatCurrencyFromCents(chg.oldPriceCents)} para{' '}
              <strong>{formatCurrencyFromCents(chg.newPriceCents)}</strong>.
            </p>
          ))}
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={() => syncRevalidatedItems(slug, revalidation.validItems)}
              className="rounded-lg bg-amber-500 px-3 py-1.5 font-semibold text-black hover:bg-amber-400"
            >
              Confirmar alterações e atualizar total
            </button>
            <Link
              to={`/loja/${slug}/cardapio`}
              className="rounded-lg border border-amber-400/40 px-3 py-1.5 font-semibold text-amber-100 hover:bg-amber-500/20"
            >
              Revisar no cardápio
            </Link>
          </div>
        </div>
      ) : null}

      <form
        onSubmit={handleSubmit(onSubmit)}
        className="grid gap-6 lg:grid-cols-3"
      >
        <div className="space-y-6 lg:col-span-2">
          {/* Tipo de entrega */}
          <section className="rounded-lg border border-[var(--tenant-border)] bg-[var(--tenant-surface)] p-5">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--tenant-cream)]">
              1. Como deseja receber?
            </h2>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setValue('fulfillmentType', 'delivery')}
                className={`flex min-h-[48px] items-center justify-center gap-2 rounded-lg border text-sm font-semibold transition ${
                  fulfillmentType === 'delivery'
                    ? 'border-[var(--tenant-primary)] bg-[var(--tenant-primary)]/10 text-[var(--tenant-text)]'
                    : 'border-[var(--tenant-border)] bg-[var(--tenant-bg)] text-[var(--tenant-text-muted)]'
                }`}
              >
                <MapPin className="h-4 w-4" />
                <span>Entrega</span>
              </button>
              <button
                type="button"
                onClick={() => setValue('fulfillmentType', 'pickup')}
                className={`flex min-h-[48px] items-center justify-center gap-2 rounded-lg border text-sm font-semibold transition ${
                  fulfillmentType === 'pickup'
                    ? 'border-[var(--tenant-primary)] bg-[var(--tenant-primary)]/10 text-[var(--tenant-text)]'
                    : 'border-[var(--tenant-border)] bg-[var(--tenant-bg)] text-[var(--tenant-text-muted)]'
                }`}
              >
                <Store className="h-4 w-4" />
                <span>Retirar no local</span>
              </button>
            </div>
          </section>

          {/* Dados do cliente */}
          <section className="space-y-4 rounded-lg border border-[var(--tenant-border)] bg-[var(--tenant-surface)] p-5">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--tenant-cream)]">
              2. Seus dados (sem cadastro obrigatório)
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="customerName"
                  className="block text-xs font-medium text-[var(--tenant-text-muted)]"
                >
                  Nome completo *
                </label>
                <input
                  id="customerName"
                  type="text"
                  {...register('customerName')}
                  className="mt-1 min-h-[42px] w-full rounded-lg border border-[var(--tenant-border)] bg-[var(--tenant-bg)] px-3 text-sm text-[var(--tenant-text)] focus:border-[var(--tenant-primary)] focus:outline-none"
                />
                {errors.customerName ? (
                  <p className="mt-1 text-xs text-[var(--tenant-primary)]">
                    {errors.customerName.message}
                  </p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="customerPhone"
                  className="block text-xs font-medium text-[var(--tenant-text-muted)]"
                >
                  Telefone / WhatsApp *
                </label>
                <input
                  id="customerPhone"
                  type="tel"
                  placeholder="(47) 99999-9999"
                  {...register('customerPhone')}
                  className="mt-1 min-h-[42px] w-full rounded-lg border border-[var(--tenant-border)] bg-[var(--tenant-bg)] px-3 text-sm text-[var(--tenant-text)] focus:border-[var(--tenant-primary)] focus:outline-none"
                />
                {errors.customerPhone ? (
                  <p className="mt-1 text-xs text-[var(--tenant-primary)]">
                    {errors.customerPhone.message}
                  </p>
                ) : null}
              </div>
            </div>
          </section>

          {/* Endereço ou Retirada */}
          {fulfillmentType === 'delivery' ? (
            <section className="space-y-4 rounded-lg border border-[var(--tenant-border)] bg-[var(--tenant-surface)] p-5">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--tenant-cream)]">
                3. Endereço de entrega
              </h2>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="cep"
                    className="block text-xs font-medium text-[var(--tenant-text-muted)]"
                  >
                    CEP
                  </label>
                  <div className="mt-1 flex gap-1.5">
                    <input
                      id="cep"
                      type="text"
                      placeholder="88340-000"
                      {...register('cep')}
                      className="min-h-[42px] w-full rounded-lg border border-[var(--tenant-border)] bg-[var(--tenant-bg)] px-3 text-sm text-[var(--tenant-text)] focus:border-[var(--tenant-primary)] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => void handleCepLookup()}
                      disabled={cepLoading}
                      className="shrink-0 rounded-lg border border-[var(--tenant-border)] bg-[var(--tenant-surface-elevated)] px-2.5 text-xs font-semibold text-[var(--tenant-text)] hover:border-[var(--tenant-primary)]"
                    >
                      {cepLoading ? '...' : 'Buscar'}
                    </button>
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="zoneId"
                    className="block text-xs font-medium text-[var(--tenant-text-muted)]"
                  >
                    Bairro *
                  </label>
                  <select
                    id="zoneId"
                    {...register('zoneId')}
                    className="mt-1 min-h-[42px] w-full rounded-lg border border-[var(--tenant-border)] bg-[var(--tenant-bg)] px-3 text-sm text-[var(--tenant-text)] focus:border-[var(--tenant-primary)] focus:outline-none"
                  >
                    {zones.map((zone) => (
                      <option key={zone.id} value={zone.id}>
                        {zone.neighborhood} (+{' '}
                        {formatCurrencyFromCents(zone.feeCents)})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-4">
                <div className="sm:col-span-3">
                  <label
                    htmlFor="street"
                    className="block text-xs font-medium text-[var(--tenant-text-muted)]"
                  >
                    Rua *
                  </label>
                  <input
                    id="street"
                    type="text"
                    {...register('street')}
                    className="mt-1 min-h-[42px] w-full rounded-lg border border-[var(--tenant-border)] bg-[var(--tenant-bg)] px-3 text-sm text-[var(--tenant-text)] focus:border-[var(--tenant-primary)] focus:outline-none"
                  />
                  {errors.street ? (
                    <p className="mt-1 text-xs text-[var(--tenant-primary)]">
                      {errors.street.message}
                    </p>
                  ) : null}
                </div>

                <div>
                  <label
                    htmlFor="number"
                    className="block text-xs font-medium text-[var(--tenant-text-muted)]"
                  >
                    Número *
                  </label>
                  <input
                    id="number"
                    type="text"
                    {...register('number')}
                    className="mt-1 min-h-[42px] w-full rounded-lg border border-[var(--tenant-border)] bg-[var(--tenant-bg)] px-3 text-sm text-[var(--tenant-text)] focus:border-[var(--tenant-primary)] focus:outline-none"
                  />
                  {errors.number ? (
                    <p className="mt-1 text-xs text-[var(--tenant-primary)]">
                      {errors.number.message}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="complement"
                    className="block text-xs font-medium text-[var(--tenant-text-muted)]"
                  >
                    Complemento
                  </label>
                  <input
                    id="complement"
                    type="text"
                    {...register('complement')}
                    className="mt-1 min-h-[42px] w-full rounded-lg border border-[var(--tenant-border)] bg-[var(--tenant-bg)] px-3 text-sm text-[var(--tenant-text)] focus:border-[var(--tenant-primary)] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="reference"
                    className="block text-xs font-medium text-[var(--tenant-text-muted)]"
                  >
                    Ponto de referência
                  </label>
                  <input
                    id="reference"
                    type="text"
                    {...register('reference')}
                    className="mt-1 min-h-[42px] w-full rounded-lg border border-[var(--tenant-border)] bg-[var(--tenant-bg)] px-3 text-sm text-[var(--tenant-text)] focus:border-[var(--tenant-primary)] focus:outline-none"
                  />
                </div>
              </div>
            </section>
          ) : (
            <section className="rounded-lg border border-[var(--tenant-border)] bg-[var(--tenant-surface)] p-5">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--tenant-cream)]">
                3. Local de retirada
              </h2>
              <p className="mt-2 text-sm text-[var(--tenant-text)]">
                {storefront?.address.fullFormatted}
              </p>
            </section>
          )}

          {/* Forma de pagamento */}
          <section className="space-y-4 rounded-lg border border-[var(--tenant-border)] bg-[var(--tenant-surface)] p-5">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--tenant-cream)]">
              4. Pagamento na entrega
            </h2>
            <div className="grid gap-2.5 sm:grid-cols-3">
              {(
                ['pix_on_delivery', 'card_on_delivery', 'cash'] as const
              ).map((method) => (
                <button
                  key={method}
                  type="button"
                  onClick={() => setValue('paymentMethod', method)}
                  className={`min-h-[44px] rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                    paymentMethod === method
                      ? 'border-[var(--tenant-primary)] bg-[var(--tenant-primary)]/10 text-[var(--tenant-text)]'
                      : 'border-[var(--tenant-border)] bg-[var(--tenant-bg)] text-[var(--tenant-text-muted)]'
                  }`}
                >
                  {PAYMENT_METHOD_LABELS[method]}
                </button>
              ))}
            </div>

            {paymentMethod === 'cash' ? (
              <div>
                <label
                  htmlFor="changeFor"
                  className="block text-xs font-medium text-[var(--tenant-text-muted)]"
                >
                  Precisa de troco para quanto?
                </label>
                <input
                  id="changeFor"
                  type="text"
                  placeholder="Ex.: 100,00 ou deixe em branco"
                  {...register('changeFor')}
                  className="mt-1 min-h-[42px] w-full rounded-lg border border-[var(--tenant-border)] bg-[var(--tenant-bg)] px-3 text-sm text-[var(--tenant-text)] focus:border-[var(--tenant-primary)] focus:outline-none"
                />
              </div>
            ) : null}

            <div>
              <label
                htmlFor="notes"
                className="block text-xs font-medium text-[var(--tenant-text-muted)]"
              >
                Observações do pedido (opcional)
              </label>
              <textarea
                id="notes"
                rows={2}
                {...register('notes')}
                className="mt-1 w-full rounded-lg border border-[var(--tenant-border)] bg-[var(--tenant-bg)] p-3 text-sm text-[var(--tenant-text)] focus:border-[var(--tenant-primary)] focus:outline-none"
              />
            </div>
          </section>
        </div>

        {/* Resumo */}
        <aside className="h-fit space-y-4 rounded-lg border border-[var(--tenant-border)] bg-[var(--tenant-surface)] p-5">
          <h2 className="text-base font-bold text-[var(--tenant-text)]">
            Resumo do pedido
          </h2>
          <ul className="space-y-2 border-b border-[var(--tenant-border)] pb-3 text-xs">
            {items.map((item) => (
              <li key={item.id} className="flex justify-between gap-2">
                <span className="text-[var(--tenant-text-muted)]">
                  {item.quantity}x {item.name}
                </span>
                <span className="font-semibold text-[var(--tenant-text)] tabular-nums">
                  {formatCurrencyFromCents(
                    item.previewUnitPriceCents * item.quantity,
                  )}
                </span>
              </li>
            ))}
          </ul>

          {/* Cupom */}
          {supabaseReady ? (
            <div className="space-y-1.5 border-b border-[var(--tenant-border)] pb-3">
              <label
                htmlFor="coupon-code"
                className="flex items-center gap-1.5 text-xs font-medium text-[var(--tenant-text-muted)]"
              >
                <Tag className="h-3.5 w-3.5" />
                <span>Cupom de desconto</span>
              </label>
              <div className="flex gap-1.5">
                <input
                  id="coupon-code"
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value)}
                  placeholder="Código"
                  className="min-h-[38px] w-full rounded-lg border border-[var(--tenant-border)] bg-[var(--tenant-bg)] px-2.5 text-xs uppercase text-[var(--tenant-text)] focus:border-[var(--tenant-primary)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => void handleApplyCoupon()}
                  className="shrink-0 rounded-lg border border-[var(--tenant-border)] bg-[var(--tenant-surface-elevated)] px-3 text-xs font-semibold text-[var(--tenant-text)] hover:border-[var(--tenant-primary)]"
                >
                  Aplicar
                </button>
              </div>
              {couponMessage ? (
                <p className="text-[11px] text-[var(--tenant-text-muted)]">
                  {couponMessage}
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between text-[var(--tenant-text-muted)]">
              <span>Subtotal</span>
              <span className="tabular-nums">
                {formatCurrencyFromCents(subtotalCents)}
              </span>
            </div>
            {discountCents > 0 ? (
              <div className="flex justify-between text-emerald-400">
                <span>Desconto ({appliedCoupon?.code})</span>
                <span className="tabular-nums">
                  - {formatCurrencyFromCents(discountCents)}
                </span>
              </div>
            ) : null}
            <div className="flex justify-between text-[var(--tenant-text-muted)]">
              <span>Taxa de entrega</span>
              <span className="tabular-nums">
                {fulfillmentType === 'pickup'
                  ? 'Retirada (R$ 0,00)'
                  : formatCurrencyFromCents(deliveryFeeCents)}
              </span>
            </div>
            <div className="flex justify-between border-t border-[var(--tenant-border)] pt-2 text-base font-extrabold text-[var(--tenant-cream)]">
              <span>Total</span>
              <span className="tabular-nums">
                {formatCurrencyFromCents(totalCents)}
              </span>
            </div>
          </div>

          <button
            type="submit"
            disabled={!canAcceptRealOrders || isSubmitting || hasPendingCartChanges}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-[var(--tenant-primary)] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[var(--tenant-primary-hover)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Enviando pedido...</span>
              </>
            ) : (
              <span>Confirmar pedido</span>
            )}
          </button>
        </aside>
      </form>
    </div>
  );
}
