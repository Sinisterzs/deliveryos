import { create } from 'zustand';
import type { DemoOrder, OrderStatus } from '@/types/domain';
import { ORDER_STATUS_LABELS } from '@/config/constants';

interface DemoOrderState {
  ordersByToken: Record<string, DemoOrder>;
  createDemoOrder: (order: DemoOrder) => void;
  getDemoOrder: (token: string) => DemoOrder | null;
  advanceDemoOrderStatus: (token: string, nextStatus: OrderStatus) => void;
}

export const useDemoOrderStore = create<DemoOrderState>((set, get) => ({
  ordersByToken: {},

  createDemoOrder: (order) =>
    set((state) => ({
      ordersByToken: {
        ...state.ordersByToken,
        [order.token]: order,
      },
    })),

  getDemoOrder: (token) => get().ordersByToken[token] ?? null,

  advanceDemoOrderStatus: (token, nextStatus) =>
    set((state) => {
      const existing = state.ordersByToken[token];
      if (!existing) return state;

      return {
        ordersByToken: {
          ...state.ordersByToken,
          [token]: {
            ...existing,
            status: nextStatus,
            timeline: [
              ...existing.timeline,
              {
                status: nextStatus,
                timestampIso: new Date().toISOString(),
                note: `Atualização demonstrativa: ${ORDER_STATUS_LABELS[nextStatus]}`,
              },
            ],
          },
        },
      };
    }),
}));
