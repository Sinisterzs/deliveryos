import { describe, expect, it } from 'vitest';
import { CAMPOS_PIZZA_DATA } from '@/data/tenants/campos-pizza';
import { revalidateCartAgainstCatalog } from '@/lib/cart-revalidation';
import type { CartItem } from '@/stores/cart-store';

describe('cart-revalidation', () => {
  it('atualiza preço quando o catálogo muda e remove itens de outro tenant ou indisponíveis', () => {
    const items: CartItem[] = [
      {
        id: 'c1',
        productId: 'prod-combo-super-brotinho',
        kind: 'combo',
        tenantId: CAMPOS_PIZZA_DATA.tenant.id,
        name: 'Combo Super Gigante + Brotinho Doce',
        quantity: 1,
        previewUnitPriceCents: 9900, // preço desatualizado
      },
      {
        id: 'c2',
        productId: 'prod-inexistente',
        kind: 'standard',
        tenantId: CAMPOS_PIZZA_DATA.tenant.id,
        name: 'Produto Removido',
        quantity: 1,
        previewUnitPriceCents: 2000,
      },
      {
        id: 'c3',
        productId: 'prod-beb-coca-2l',
        kind: 'standard',
        tenantId: 'outro-tenant-id',
        name: 'Item de Outro Tenant',
        quantity: 1,
        previewUnitPriceCents: 1400,
      },
    ];

    const result = revalidateCartAgainstCatalog(items, CAMPOS_PIZZA_DATA);

    expect(result.validItems).toHaveLength(1);
    expect(result.validItems[0]?.previewUnitPriceCents).toBe(11000);
    expect(result.priceChanges).toHaveLength(1);
    expect(result.removedItems).toHaveLength(2);
  });

  it('remove produto esgotado e pizza com sabor ou combinação indisponível', () => {
    const modifiedCatalog = {
      ...CAMPOS_PIZZA_DATA,
      products: CAMPOS_PIZZA_DATA.products.filter(
        (p) => p.id !== 'prod-beb-coca-2l',
      ),
      pizzaFlavors: CAMPOS_PIZZA_DATA.pizzaFlavors.slice(0, 1),
    };

    const items: CartItem[] = [
      {
        id: 'sold-out-1',
        productId: 'prod-beb-coca-2l',
        kind: 'standard',
        tenantId: CAMPOS_PIZZA_DATA.tenant.id,
        name: 'Coca 2L',
        quantity: 1,
        previewUnitPriceCents: 1400,
      },
      {
        id: 'paused-flavor-pizza',
        productId: 'pizza-custom',
        kind: 'pizza',
        tenantId: CAMPOS_PIZZA_DATA.tenant.id,
        name: 'Pizza Média',
        sizeId: CAMPOS_PIZZA_DATA.pizzaSizes[0]?.id,
        flavorIds: ['sabor-removido'],
        quantity: 1,
        previewUnitPriceCents: 5500,
      },
    ];

    const result = revalidateCartAgainstCatalog(items, modifiedCatalog);
    expect(result.validItems).toHaveLength(0);
    expect(result.removedItems).toHaveLength(2);
  });
});
