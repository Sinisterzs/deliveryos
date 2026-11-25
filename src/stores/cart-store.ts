import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { PriceSource } from '@/types/domain';

export interface CartItemCustomization {
  sizeName?: string;
  flavors?: string[];
  crustName?: string;
  extras?: string[];
  pricingRuleLabel?: string;
}

export interface CartItem {
  id: string;
  productId: string;
  kind?: 'standard' | 'combo' | 'pizza';
  tenantId?: string;
  sizeId?: string;
  flavorIds?: string[];
  crustId?: string;
  extraIds?: string[];
  name: string;
  quantity: number;
  /**
   * Apenas pré-visualização em centavos. O backend recalcula e valida
   * todos os valores na criação atômica do pedido.
   */
  previewUnitPriceCents: number;
  priceSource?: PriceSource;
  imageUrl?: string;
  notes?: string;
  customization?: CartItemCustomization;
}

interface CartState {
  cartsByTenant: Record<string, CartItem[]>;
  addItem: (tenantSlug: string, item: CartItem) => void;
  updateQuantity: (
    tenantSlug: string,
    itemId: string,
    quantity: number,
  ) => void;
  removeItem: (tenantSlug: string, itemId: string) => void;
  clearTenantCart: (tenantSlug: string) => void;
  syncRevalidatedItems: (tenantSlug: string, items: CartItem[]) => void;
  getTenantItems: (tenantSlug: string) => CartItem[];
}

export const EMPTY_CART_ITEMS: CartItem[] = [];

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      cartsByTenant: {},

      addItem: (tenantSlug, item) =>
        set((state) => {
          const current = state.cartsByTenant[tenantSlug] ?? [];
          // Impede mistura de produtos de tenants diferentes no mesmo carrinho
          if (
            item.tenantId &&
            current.some((c) => c.tenantId && c.tenantId !== item.tenantId)
          ) {
            return state;
          }
          return {
            cartsByTenant: {
              ...state.cartsByTenant,
              [tenantSlug]: [...current, item],
            },
          };
        }),

      updateQuantity: (tenantSlug, itemId, quantity) =>
        set((state) => {
          const current = state.cartsByTenant[tenantSlug] ?? [];
          const updated =
            quantity <= 0
              ? current.filter((item) => item.id !== itemId)
              : current.map((item) =>
                  item.id === itemId ? { ...item, quantity } : item,
                );
          return {
            cartsByTenant: {
              ...state.cartsByTenant,
              [tenantSlug]: updated,
            },
          };
        }),

      removeItem: (tenantSlug, itemId) =>
        set((state) => {
          const current = state.cartsByTenant[tenantSlug] ?? [];
          return {
            cartsByTenant: {
              ...state.cartsByTenant,
              [tenantSlug]: current.filter((item) => item.id !== itemId),
            },
          };
        }),

      clearTenantCart: (tenantSlug) =>
        set((state) => ({
          cartsByTenant: {
            ...state.cartsByTenant,
            [tenantSlug]: [],
          },
        })),

      syncRevalidatedItems: (tenantSlug, items) =>
        set((state) => ({
          cartsByTenant: {
            ...state.cartsByTenant,
            [tenantSlug]: items,
          },
        })),

      getTenantItems: (tenantSlug) =>
        get().cartsByTenant[tenantSlug] ?? EMPTY_CART_ITEMS,
    }),
    {
      name: 'deliveryos-cart-v1',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ cartsByTenant: state.cartsByTenant }),
    },
  ),
);

export function getCartSubtotalCents(items: CartItem[]): number {
  return items.reduce(
    (sum, item) => sum + item.previewUnitPriceCents * item.quantity,
    0,
  );
}

export function getCartItemCount(items: CartItem[]): number {
  return items.reduce((sum, item) => sum + item.quantity, 0);
}
