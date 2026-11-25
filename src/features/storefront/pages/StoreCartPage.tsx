import { useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { formatCurrencyFromCents } from '@/lib/format';
import { revalidateCartAgainstCatalog } from '@/lib/cart-revalidation';
import { useTenantContext } from '@/features/tenant/tenant-context';
import { getCartSubtotalCents, useCartStore } from '@/stores/cart-store';

export function StoreCartPage() {
  const { slug, storefront } = useTenantContext();
  const items = useCartStore((state) => state.getTenantItems(slug));
  const updateQuantity = useCartStore((state) => state.updateQuantity);
  const removeItem = useCartStore((state) => state.removeItem);
  const clearTenantCart = useCartStore((state) => state.clearTenantCart);
  const syncRevalidatedItems = useCartStore(
    (state) => state.syncRevalidatedItems,
  );

  const revalidation = useMemo(() => {
    if (!storefront || items.length === 0) {
      return { validItems: items, removedItems: [], priceChanges: [] };
    }
    return revalidateCartAgainstCatalog(items, storefront);
  }, [items, storefront]);

  useEffect(() => {
    if (
      revalidation.removedItems.length > 0 ||
      revalidation.priceChanges.length > 0
    ) {
      syncRevalidatedItems(slug, revalidation.validItems);
    }
  }, [revalidation, slug, syncRevalidatedItems]);

  const subtotalCents = getCartSubtotalCents(items);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--tenant-border)] pb-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--tenant-text)]">
            Carrinho de Compras
          </h1>
          <p className="text-sm text-[var(--tenant-text-muted)]">
            {storefront?.tenant.name ?? slug}
          </p>
        </div>

        <Link
          to={`/loja/${slug}/cardapio`}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--tenant-primary)] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Voltar ao cardápio</span>
        </Link>
      </div>

      {revalidation.removedItems.length > 0 ||
      revalidation.priceChanges.length > 0 ? (
        <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="space-y-1">
            {revalidation.removedItems.length > 0 ? (
              <p>
                Alguns itens ficaram indisponíveis e foram removidos do
                carrinho.
              </p>
            ) : null}
            {revalidation.priceChanges.length > 0 ? (
              <p>
                Os preços de alguns itens foram atualizados conforme o cardápio
                atual.
              </p>
            ) : null}
          </div>
        </div>
      ) : null}

      {items.length === 0 ? (
        <div className="rounded-lg border border-[var(--tenant-border)] bg-[var(--tenant-surface)] p-10 text-center">
          <ShoppingBag className="mx-auto h-10 w-10 text-[var(--tenant-text-muted)]" />
          <h2 className="mt-3 text-lg font-bold text-[var(--tenant-text)]">
            Seu carrinho está vazio
          </h2>
          <p className="mt-1 text-sm text-[var(--tenant-text-muted)]">
            Escolha uma pizza, combo ou bebida para iniciar seu pedido.
          </p>
          <Link
            to={`/loja/${slug}/cardapio`}
            className="mt-5 inline-flex min-h-[44px] items-center rounded-lg bg-[var(--tenant-primary)] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[var(--tenant-primary-hover)]"
          >
            Explorar cardápio
          </Link>
        </div>
      ) : (
        <>
          <ul className="space-y-3">
            {items.map((item) => (
              <li
                key={item.id}
                className="flex flex-col justify-between gap-4 rounded-lg border border-[var(--tenant-border)] bg-[var(--tenant-surface)] p-4 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-bold text-[var(--tenant-text)]">
                      {item.name}
                    </h2>
                    {item.priceSource === 'demo_estimated' ? (
                      <span className="rounded border border-[var(--tenant-border)] bg-[var(--tenant-surface-elevated)] px-1.5 py-0.5 text-[10px] text-[var(--tenant-text-muted)]">
                        Ilustrativo
                      </span>
                    ) : null}
                  </div>
                  {item.customization?.sizeName ? (
                    <p className="text-xs text-[var(--tenant-text-muted)]">
                      {item.customization.sizeName}
                    </p>
                  ) : null}
                  {item.customization?.crustName ? (
                    <p className="text-xs text-[var(--tenant-text-muted)]">
                      {item.customization.crustName}
                    </p>
                  ) : null}
                  {item.customization?.extras &&
                  item.customization.extras.length > 0 ? (
                    <p className="text-xs text-[var(--tenant-text-muted)]">
                      Adicionais: {item.customization.extras.join(', ')}
                    </p>
                  ) : null}
                  {item.notes ? (
                    <p className="text-xs italic text-[var(--tenant-text-muted)]">
                      Obs.: {item.notes}
                    </p>
                  ) : null}
                </div>

                <div className="flex items-center justify-between gap-4 sm:justify-end">
                  <div className="flex items-center gap-1.5 rounded-lg border border-[var(--tenant-border)] bg-[var(--tenant-bg)] p-1">
                    <button
                      type="button"
                      onClick={() =>
                        updateQuantity(slug, item.id, item.quantity - 1)
                      }
                      aria-label="Diminuir quantidade"
                      className="flex h-8 w-8 items-center justify-center rounded hover:bg-[var(--tenant-surface-elevated)]"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-6 text-center text-sm font-bold tabular-nums">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateQuantity(slug, item.id, item.quantity + 1)
                      }
                      aria-label="Aumentar quantidade"
                      className="flex h-8 w-8 items-center justify-center rounded hover:bg-[var(--tenant-surface-elevated)]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <span className="min-w-[84px] text-right text-sm font-extrabold text-[var(--tenant-cream)] tabular-nums">
                    {formatCurrencyFromCents(
                      item.previewUnitPriceCents * item.quantity,
                    )}
                  </span>

                  <button
                    type="button"
                    onClick={() => removeItem(slug, item.id)}
                    aria-label={`Remover ${item.name}`}
                    className="rounded-lg p-2 text-[var(--tenant-text-muted)] transition hover:bg-[var(--tenant-surface-elevated)] hover:text-[var(--tenant-primary)]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>

          <div className="space-y-4 rounded-lg border border-[var(--tenant-border)] bg-[var(--tenant-surface)] p-5">
            <div className="flex items-center justify-between">
              <span className="text-sm text-[var(--tenant-text-muted)]">
                Subtotal
              </span>
              <span className="text-xl font-extrabold text-[var(--tenant-cream)] tabular-nums">
                {formatCurrencyFromCents(subtotalCents)}
              </span>
            </div>

            <p className="text-xs text-[var(--tenant-text-muted)]">
              A taxa de entrega é calculada na etapa seguinte conforme o bairro
              selecionado.
            </p>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => clearTenantCart(slug)}
                className="text-xs font-medium text-[var(--tenant-text-muted)] underline hover:text-[var(--tenant-primary)]"
              >
                Limpar carrinho
              </button>

              <Link
                to={`/loja/${slug}/checkout`}
                className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-[var(--tenant-primary)] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[var(--tenant-primary-hover)]"
              >
                Continuar para o checkout
              </Link>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
