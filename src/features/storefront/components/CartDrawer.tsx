import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { formatCurrencyFromCents } from '@/lib/format';
import { getCartSubtotalCents, useCartStore } from '@/stores/cart-store';

interface CartDrawerProps {
  isOpen: boolean;
  tenantSlug: string;
  onClose: () => void;
}

export function CartDrawer({ isOpen, tenantSlug, onClose }: CartDrawerProps) {
  const items = useCartStore((state) => state.getTenantItems(tenantSlug));
  const updateQuantity = useCartStore((state) => state.updateQuantity);
  const removeItem = useCartStore((state) => state.removeItem);
  const subtotalCents = getCartSubtotalCents(items);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Resumo do carrinho"
      className="fixed inset-0 z-50 flex justify-end bg-black/70"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <aside className="flex h-full w-full max-w-md flex-col border-l border-[var(--tenant-border)] bg-[var(--tenant-bg)]">
        <div className="flex items-center justify-between border-b border-[var(--tenant-border)] bg-[var(--tenant-surface)] px-5 py-4">
          <div className="flex items-center gap-2">
            <ShoppingBag className="h-5 w-5 text-[var(--tenant-primary)]" />
            <h2 className="text-base font-bold text-[var(--tenant-text)]">
              Seu Carrinho
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar carrinho"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--tenant-border)] text-[var(--tenant-text-muted)] transition hover:text-[var(--tenant-text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {items.length === 0 ? (
            <div className="py-12 text-center">
              <ShoppingBag className="mx-auto h-10 w-10 text-[var(--tenant-text-muted)]" />
              <p className="mt-3 text-sm font-medium text-[var(--tenant-text)]">
                Seu carrinho está vazio
              </p>
              <p className="mt-1 text-xs text-[var(--tenant-text-muted)]">
                Adicione pizzas, combos ou bebidas do cardápio.
              </p>
            </div>
          ) : (
            <ul className="space-y-3">
              {items.map((item) => (
                <li
                  key={item.id}
                  className="rounded-lg border border-[var(--tenant-border)] bg-[var(--tenant-surface)] p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[var(--tenant-text)]">
                        {item.name}
                      </p>
                      {item.customization?.sizeName ? (
                        <p className="mt-0.5 text-xs text-[var(--tenant-text-muted)]">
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
                        <p className="mt-1 text-xs italic text-[var(--tenant-text-muted)]">
                          Obs.: {item.notes}
                        </p>
                      ) : null}
                    </div>

                    <button
                      type="button"
                      onClick={() => removeItem(tenantSlug, item.id)}
                      aria-label={`Remover ${item.name}`}
                      className="rounded p-1.5 text-[var(--tenant-text-muted)] transition hover:bg-[var(--tenant-surface-elevated)] hover:text-[var(--tenant-primary)]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="mt-3 flex items-center justify-between">
                    <div className="flex items-center gap-1.5 rounded border border-[var(--tenant-border)] bg-[var(--tenant-bg)] p-0.5">
                      <button
                        type="button"
                        onClick={() =>
                          updateQuantity(tenantSlug, item.id, item.quantity - 1)
                        }
                        aria-label="Diminuir quantidade"
                        className="flex h-7 w-7 items-center justify-center rounded hover:bg-[var(--tenant-surface-elevated)]"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-6 text-center text-xs font-bold tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateQuantity(tenantSlug, item.id, item.quantity + 1)
                        }
                        aria-label="Aumentar quantidade"
                        className="flex h-7 w-7 items-center justify-center rounded hover:bg-[var(--tenant-surface-elevated)]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <span className="text-sm font-bold text-[var(--tenant-cream)] tabular-nums">
                      {formatCurrencyFromCents(
                        item.previewUnitPriceCents * item.quantity,
                      )}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {items.length > 0 ? (
          <div className="space-y-3 border-t border-[var(--tenant-border)] bg-[var(--tenant-surface)] p-5">
            <div className="flex items-center justify-between text-sm">
              <span className="text-[var(--tenant-text-muted)]">Subtotal</span>
              <span className="text-lg font-extrabold text-[var(--tenant-cream)] tabular-nums">
                {formatCurrencyFromCents(subtotalCents)}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <Link
                to={`/loja/${tenantSlug}/carrinho`}
                onClick={onClose}
                className="flex min-h-[44px] items-center justify-center rounded-lg border border-[var(--tenant-border)] bg-[var(--tenant-surface-elevated)] px-3 py-2 text-xs font-semibold text-[var(--tenant-text)] transition hover:border-[var(--tenant-primary)]"
              >
                Ver carrinho
              </Link>
              <Link
                to={`/loja/${tenantSlug}/checkout`}
                onClick={onClose}
                className="flex min-h-[44px] items-center justify-center rounded-lg bg-[var(--tenant-primary)] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[var(--tenant-primary-hover)]"
              >
                Finalizar pedido
              </Link>
            </div>
          </div>
        ) : null}
      </aside>
    </div>
  );
}
