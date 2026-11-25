import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, MapPin, ShoppingBag } from 'lucide-react';
import { formatCurrencyFromCents } from '@/lib/format';
import {
  getCartItemCount,
  getCartSubtotalCents,
  useCartStore,
} from '@/stores/cart-store';
import type { TenantStorefrontData } from '@/types/domain';

interface StorefrontHeaderProps {
  storefront: TenantStorefrontData;
  onOpenCart: () => void;
}

export function StorefrontHeader({
  storefront,
  onOpenCart,
}: StorefrontHeaderProps) {
  const { tenant, address, hours } = storefront;
  const items = useCartStore((state) => state.getTenantItems(tenant.slug));
  const itemCount = getCartItemCount(items);
  const subtotalCents = getCartSubtotalCents(items);
  const [logoLoadFailed, setLogoLoadFailed] = useState(false);

  useEffect(() => {
    setLogoLoadFailed(false);
  }, [tenant.logoUrl]);

  const showOfficialLogo = Boolean(tenant.logoUrl && !logoLoadFailed);

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--tenant-border)] bg-[var(--tenant-bg)]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4">
        <Link
          to={`/loja/${tenant.slug}`}
          className="flex min-w-0 items-center gap-3"
        >
          {showOfficialLogo && tenant.logoUrl ? (
            <div className="flex h-10 max-w-[128px] shrink-0 items-center overflow-hidden rounded-md bg-[var(--tenant-surface)] px-1.5">
              <img
                src={tenant.logoUrl}
                alt={`Logo ${tenant.name}`}
                onError={() => setLogoLoadFailed(true)}
                className="h-8 w-auto max-w-full object-contain"
              />
            </div>
          ) : (
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-[var(--tenant-primary)]/40 bg-[var(--tenant-primary)] text-sm font-extrabold tracking-tight text-white">
              {tenant.shortMonogram}
            </span>
          )}

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="truncate text-base font-bold tracking-tight text-[var(--tenant-text)]">
                {tenant.name}
              </span>
              <span className="hidden items-center gap-1 rounded border border-[var(--tenant-border)] bg-[var(--tenant-surface)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--tenant-cream)] sm:inline-flex">
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 rounded-full ${
                    tenant.isManuallyOpen ? 'bg-emerald-500' : 'bg-zinc-500'
                  }`}
                />
                {tenant.isManuallyOpen ? 'Aberta' : 'Fechada'}
              </span>
            </div>
            <p className="flex items-center gap-1.5 truncate text-xs text-[var(--tenant-text-muted)]">
              <MapPin className="h-3 w-3 shrink-0 text-[var(--tenant-primary)]" />
              <span className="truncate">
                {address.neighborhood}, {address.city}/{address.state}
              </span>
              <span aria-hidden="true" className="hidden sm:inline">
                •
              </span>
              <span className="hidden items-center gap-1 sm:inline-flex">
                <Clock className="h-3 w-3 shrink-0" />
                {hours.displayLabel}
              </span>
            </p>
          </div>
        </Link>

        <div className="flex shrink-0 items-center gap-2">
          <Link
            to={`/loja/${tenant.slug}/cardapio`}
            className="hidden rounded-lg px-3 py-2 text-sm font-medium text-[var(--tenant-text-muted)] transition hover:bg-[var(--tenant-surface)] hover:text-[var(--tenant-text)] md:inline-flex"
          >
            Cardápio
          </Link>

          <button
            type="button"
            onClick={onOpenCart}
            aria-label={`Abrir carrinho (${itemCount} ${itemCount === 1 ? 'item' : 'itens'})`}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[var(--tenant-primary)] px-3 py-2 text-sm font-semibold text-white transition hover:bg-[var(--tenant-primary-hover)]"
          >
            <ShoppingBag className="h-4 w-4 shrink-0" />
            <span className="tabular-nums">
              {itemCount > 0 ? formatCurrencyFromCents(subtotalCents) : 'Carrinho'}
            </span>
            {itemCount > 0 ? (
              <span className="rounded bg-black/25 px-1.5 py-0.5 text-xs font-bold tabular-nums">
                {itemCount}
              </span>
            ) : null}
          </button>
        </div>
      </div>
    </header>
  );
}
