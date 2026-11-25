import { calculatePizzaPreviewCents } from '@/lib/pricing';
import type { CartItem } from '@/stores/cart-store';
import type { TenantStorefrontData } from '@/types/domain';

export interface PriceChangeNotice {
  itemId: string;
  itemName: string;
  oldPriceCents: number;
  newPriceCents: number;
}

export interface CartRevalidationResult {
  validItems: CartItem[];
  removedItems: CartItem[];
  priceChanges: PriceChangeNotice[];
}

export function revalidateCartAgainstCatalog(
  items: CartItem[],
  storefront: TenantStorefrontData,
): CartRevalidationResult {
  const validItems: CartItem[] = [];
  const removedItems: CartItem[] = [];
  const priceChanges: PriceChangeNotice[] = [];

  for (const item of items) {
    if (item.tenantId && item.tenantId !== storefront.tenant.id) {
      removedItems.push(item);
      continue;
    }

    if (item.kind === 'pizza' && item.sizeId && item.flavorIds?.length) {
      const size = storefront.pizzaSizes.find((s) => s.id === item.sizeId);
      if (!size || item.flavorIds.length > size.maxFlavors) {
        removedItems.push(item);
        continue;
      }

      const flavors = item.flavorIds
        .map((fid) => storefront.pizzaFlavors.find((f) => f.id === fid))
        .filter((f): f is NonNullable<typeof f> => Boolean(f));

      if (flavors.length !== item.flavorIds.length) {
        removedItems.push(item);
        continue;
      }

      let crustPrice = 0;
      if (item.crustId) {
        const crust = storefront.crusts.find((c) => c.id === item.crustId);
        if (!crust) {
          removedItems.push(item);
          continue;
        }
        crustPrice = crust.priceCents;
      }

      let extrasPrice = 0;
      if (item.extraIds && item.extraIds.length > 0) {
        let missingExtra = false;
        for (const eid of item.extraIds) {
          const extra = storefront.extras.find((e) => e.id === eid);
          if (!extra) {
            missingExtra = true;
            break;
          }
          extrasPrice += extra.priceCents;
        }
        if (missingExtra) {
          removedItems.push(item);
          continue;
        }
      }

      const flavorPrices = flavors.map((f) => {
        const hasMatrix = Object.keys(f.pricesBySizeCents).length > 0;
        if (hasMatrix && f.pricesBySizeCents[size.id] === undefined) {
          return null;
        }
        return f.pricesBySizeCents[size.id] ?? size.startingPriceCents;
      });

      if (flavorPrices.some((p) => p === null)) {
        removedItems.push(item);
        continue;
      }

      const baseCents = calculatePizzaPreviewCents(
        flavorPrices as number[],
        storefront.tenant.pizzaPricingRule,
      );
      const currentUnitPriceCents = baseCents + crustPrice + extrasPrice;

      if (currentUnitPriceCents !== item.previewUnitPriceCents) {
        priceChanges.push({
          itemId: item.id,
          itemName: item.name,
          oldPriceCents: item.previewUnitPriceCents,
          newPriceCents: currentUnitPriceCents,
        });
      }

      validItems.push({
        ...item,
        previewUnitPriceCents: currentUnitPriceCents,
      });
      continue;
    }

    const product = storefront.products.find((p) => p.id === item.productId);
    if (!product) {
      removedItems.push(item);
      continue;
    }

    if (product.startingPriceCents !== item.previewUnitPriceCents) {
      priceChanges.push({
        itemId: item.id,
        itemName: item.name,
        oldPriceCents: item.previewUnitPriceCents,
        newPriceCents: product.startingPriceCents,
      });
    }

    validItems.push({
      ...item,
      previewUnitPriceCents: product.startingPriceCents,
    });
  }

  return { validItems, removedItems, priceChanges };
}
