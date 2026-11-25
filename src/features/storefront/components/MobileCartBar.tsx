import { Link } from 'react-router-dom';
import { ShoppingBag } from 'lucide-react';
import { formatCurrencyFromCents } from '@/lib/format';
import {
  getCartItemCount,
  getCartSubtotalCents,
  useCartStore,
} from '@/stores/cart-store';

interface MobileCartBarProps {
  tenantSlug: string;
}

export function MobileCartBar({ tenantSlug }: MobileCartBarProps) {
  const items = useCartStore((state) => state.getTenantItems(tenantSlug));
  const itemCount = getCartItemCount(items);
  const subtotalCents = getCartSubtotalCents(items);

  if (itemCount === 0) {
    return null;
  }

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--tenant-border)] bg-[var(--tenant-surface)] p-3 md:hidden">
      <Link
        to={`/loja/${tenantSlug}/carrinho`}
        className="flex min-h-[48px] w-full items-center justify-between rounded-lg bg-[var(--tenant-primary)] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[var(--tenant-primary-hover)]"
      >
        <span className="flex items-center gap-2">
          <ShoppingBag className="h-4 w-4" />
          <span>
            Ver carrinho ({itemCount} {itemCount === 1 ? 'item' : 'itens'})
          </span>
        </span>
        <span className="font-extrabold tabular-nums">
          {formatCurrencyFromCents(subtotalCents)}
        </span>
      </Link>
    </div>
  );
}
