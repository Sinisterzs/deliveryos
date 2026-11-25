import { beforeEach, describe, expect, it } from 'vitest';
import { useCartStore } from '@/stores/cart-store';

describe('cart-store multi-tenant isolation', () => {
  beforeEach(() => {
    useCartStore.setState({ cartsByTenant: {} });
  });

  it('isola itens de carrinho entre estabelecimentos distintos', () => {
    const store = useCartStore.getState();

    store.addItem('campos-pizza', {
      id: 'item-1',
      productId: 'prod-1',
      name: 'Pizza Calabresa',
      quantity: 1,
      previewUnitPriceCents: 5500,
    });

    store.addItem('outra-pizzaria', {
      id: 'item-2',
      productId: 'prod-2',
      name: 'Pizza Margherita',
      quantity: 2,
      previewUnitPriceCents: 4800,
    });

    expect(useCartStore.getState().getTenantItems('campos-pizza')).toHaveLength(
      1,
    );
    expect(
      useCartStore.getState().getTenantItems('outra-pizzaria'),
    ).toHaveLength(1);

    useCartStore.getState().clearTenantCart('campos-pizza');

    expect(useCartStore.getState().getTenantItems('campos-pizza')).toHaveLength(
      0,
    );
    expect(
      useCartStore.getState().getTenantItems('outra-pizzaria'),
    ).toHaveLength(1);
  });
});
