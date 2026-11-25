import { ArrowRight, Clock, Info } from 'lucide-react';
import { formatCurrencyFromCents } from '@/lib/format';
import type { PromotionItem, TenantStorefrontData } from '@/types/domain';

interface PromoHeroBannerProps {
  storefront: TenantStorefrontData;
  onAction: (promo: PromotionItem) => void;
}

export function PromoHeroBanner({ storefront, onAction }: PromoHeroBannerProps) {
  const { tenant, hours, promotions } = storefront;
  const primaryPromo = promotions[0];
  const secondaryPromo = promotions[1];

  if (!primaryPromo) {
    return null;
  }

  return (
    <section aria-label="Destaques e promoções" className="space-y-2.5">
      <div className="grid gap-3 lg:grid-cols-12">
        <article className="overflow-hidden rounded-lg border border-[var(--tenant-border)] bg-[var(--tenant-surface)] lg:col-span-7">
          <div className="grid h-full sm:grid-cols-12">
            <div className="relative h-28 sm:col-span-5 sm:h-full sm:max-h-[210px]">
              <img
                src={primaryPromo.imageUrl}
                alt={primaryPromo.title}
                className="h-full w-full object-cover"
              />
            </div>

            <div className="flex flex-col justify-between gap-2.5 p-3.5 sm:col-span-7 sm:p-4">
              <div>
                <span className="inline-flex items-center rounded border border-[var(--tenant-primary)]/40 bg-[var(--tenant-primary)]/15 px-2 py-0.5 text-[11px] font-semibold text-[var(--tenant-primary)]">
                  {primaryPromo.badge}
                </span>
                <h1 className="mt-2 text-lg font-extrabold tracking-tight text-[var(--tenant-text)] sm:text-xl">
                  {primaryPromo.title}
                </h1>
                <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--tenant-text-muted)] sm:text-sm">
                  {primaryPromo.subtitle}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--tenant-border)] pt-2.5">
                <div>
                  <span className="block text-[11px] font-medium text-[var(--tenant-text-muted)]">
                    A partir de
                  </span>
                  <span className="text-xl font-extrabold tracking-tight text-[var(--tenant-cream)] tabular-nums">
                    {formatCurrencyFromCents(primaryPromo.startingPriceCents)}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => onAction(primaryPromo)}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[var(--tenant-primary)] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[var(--tenant-primary-hover)]"
                >
                  <span>{primaryPromo.ctaLabel}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </article>

        {secondaryPromo ? (
          <article className="overflow-hidden rounded-lg border border-[var(--tenant-border)] bg-[var(--tenant-surface)] lg:col-span-5">
            <div className="grid h-full grid-cols-12">
              <div className="relative col-span-4 h-full min-h-[104px] sm:col-span-5 sm:max-h-[210px]">
                <img
                  src={secondaryPromo.imageUrl}
                  alt={secondaryPromo.title}
                  className="h-full w-full object-cover"
                />
              </div>

              <div className="col-span-8 flex flex-col justify-between gap-2 p-3.5 sm:col-span-7 sm:p-4">
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--tenant-primary)]">
                    {secondaryPromo.badge}
                  </span>
                  <h2 className="mt-1 text-base font-bold tracking-tight text-[var(--tenant-text)] sm:text-lg">
                    {secondaryPromo.title}
                  </h2>
                  <p className="mt-1 line-clamp-2 text-xs text-[var(--tenant-text-muted)]">
                    {secondaryPromo.subtitle}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--tenant-border)] pt-2.5">
                  <div>
                    <span className="block text-[10px] font-medium text-[var(--tenant-text-muted)]">
                      A partir de
                    </span>
                    <span className="text-sm font-extrabold text-[var(--tenant-cream)] tabular-nums sm:text-base">
                      {formatCurrencyFromCents(secondaryPromo.startingPriceCents)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onAction(secondaryPromo)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--tenant-primary)]/60 bg-[var(--tenant-primary)]/15 px-3 py-2 text-xs font-semibold text-white transition hover:bg-[var(--tenant-primary)]"
                  >
                    {secondaryPromo.ctaLabel}
                  </button>
                </div>
              </div>
            </div>
          </article>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--tenant-border)] bg-[var(--tenant-surface)] px-3.5 py-2 text-xs text-[var(--tenant-text-muted)]">
        <div className="flex items-center gap-2">
          <Clock className="h-3.5 w-3.5 shrink-0 text-[var(--tenant-primary)]" />
          <span>
            Funcionamento:{' '}
            <strong className="text-[var(--tenant-cream)]">
              {hours.displayLabel}
            </strong>{' '}
            • Entrega estimada:{' '}
            <strong className="text-[var(--tenant-cream)]">
              {tenant.estimatedDeliveryMinutesMin}–
              {tenant.estimatedDeliveryMinutesMax} min
            </strong>
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <Info className="h-3.5 w-3.5 shrink-0 text-[var(--tenant-text-muted)]" />
          <span>
            Ambiente demonstrativo • Itens marcados como{' '}
            <strong>Ilustrativo</strong> aguardam confirmação de preço.
          </span>
        </div>
      </div>
    </section>
  );
}
