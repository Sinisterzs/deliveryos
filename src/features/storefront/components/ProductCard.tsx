import { Plus, SlidersHorizontal } from 'lucide-react';
import { formatCurrencyFromCents } from '@/lib/format';
import type { Product } from '@/types/domain';

interface ProductCardProps {
  product: Product;
  onSelect: (product: Product) => void;
}

export function ProductCard({ product, onSelect }: ProductCardProps) {
  const isCustomizable =
    product.kind === 'pizza_size' || product.kind === 'pizza_flavor';

  return (
    <article className="group flex overflow-hidden rounded-lg border border-[var(--tenant-border)] bg-[var(--tenant-surface)] transition hover:border-[var(--tenant-primary)]/60">
      <div className="flex min-w-0 flex-1 flex-col justify-between p-3.5 sm:p-4">
        <div>
          <div className="flex flex-wrap items-center gap-1.5">
            <h3 className="text-base font-bold tracking-tight text-[var(--tenant-text)]">
              {product.name}
            </h3>
            {product.badge ? (
              <span className="rounded bg-[var(--tenant-primary)]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--tenant-primary)]">
                {product.badge}
              </span>
            ) : null}
            {product.priceSource === 'demo_estimated' ? (
              <span
                title="Valor ilustrativo aguardando confirmação de preço"
                className="rounded border border-[var(--tenant-border)] bg-[var(--tenant-surface-elevated)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--tenant-text-muted)]"
              >
                Ilustrativo
              </span>
            ) : null}
          </div>

          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--tenant-text-muted)] sm:text-sm">
            {product.description}
          </p>
        </div>

        <div className="mt-3.5 flex items-end justify-between gap-3">
          <div>
            {isCustomizable ? (
              <span className="block text-[11px] font-medium text-[var(--tenant-text-muted)]">
                A partir de
              </span>
            ) : null}
            <span className="text-lg font-extrabold tracking-tight text-[var(--tenant-cream)] tabular-nums">
              {formatCurrencyFromCents(product.startingPriceCents)}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onSelect(product)}
            className={
              isCustomizable
                ? 'inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-lg bg-[var(--tenant-primary)] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[var(--tenant-primary-hover)]'
                : 'inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-lg border border-[var(--tenant-primary)]/60 bg-[var(--tenant-primary)]/15 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[var(--tenant-primary)]'
            }
          >
            {isCustomizable ? (
              <>
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>Montar</span>
              </>
            ) : (
              <>
                <Plus className="h-3.5 w-3.5" />
                <span>Adicionar</span>
              </>
            )}
          </button>
        </div>
      </div>

      <div className="relative w-24 shrink-0 overflow-hidden bg-[var(--tenant-surface-elevated)] sm:w-32">
        <img
          src={product.imageUrl}
          alt={product.name}
          loading="lazy"
          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
        />
      </div>
    </article>
  );
}
