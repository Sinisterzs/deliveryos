import { describe, expect, it } from 'vitest';
import {
  buildOrdersCsv,
  computeDashboardMetrics,
  type AdminOrderRow,
} from '@/features/admin/lib/analytics';

const SAMPLE_ORDERS: AdminOrderRow[] = [
  {
    id: 'o1',
    tenant_id: 't1',
    order_number: 1,
    tracking_token: 'tok1',
    customer_name: 'Ana',
    customer_phone: '47999990001',
    fulfillment_type: 'delivery',
    delivery_cep: null,
    delivery_street: 'Rua A',
    delivery_number: '10',
    delivery_neighborhood: 'Centro',
    delivery_complement: null,
    delivery_reference: null,
    payment_method: 'pix_on_delivery',
    change_for_cents: null,
    notes: null,
    subtotal_cents: 6000,
    discount_cents: 0,
    delivery_fee_cents: 700,
    total_cents: 6700,
    status: 'delivered',
    estimated_delivery_minutes: 45,
    cancellation_reason: null,
    viewed_at: null,
    version: 5,
    created_at: '2026-11-25T15:00:00.000Z',
    order_items: [
      {
        id: 'i1',
        item_name: 'Pizza Média',
        item_description: '',
        quantity: 1,
        unit_price_cents: 6000,
        total_price_cents: 6000,
        customization_snapshot: {},
        notes: null,
      },
    ],
  },
  {
    id: 'o2',
    tenant_id: 't1',
    order_number: 2,
    tracking_token: 'tok2',
    customer_name: 'Bruno',
    customer_phone: '47999990002',
    fulfillment_type: 'pickup',
    delivery_cep: null,
    delivery_street: null,
    delivery_number: null,
    delivery_neighborhood: null,
    delivery_complement: null,
    delivery_reference: null,
    payment_method: 'cash',
    change_for_cents: null,
    notes: null,
    subtotal_cents: 5000,
    discount_cents: 0,
    delivery_fee_cents: 0,
    total_cents: 5000,
    status: 'cancelled',
    estimated_delivery_minutes: null,
    cancellation_reason: 'Cliente desistiu',
    viewed_at: null,
    version: 2,
    created_at: '2026-11-25T16:00:00.000Z',
    order_items: [],
  },
];

describe('admin analytics', () => {
  it('calcula faturamento registrado, concluído, ticket médio e cancelados', () => {
    const m = computeDashboardMetrics(SAMPLE_ORDERS);
    expect(m.registeredRevenueCents).toBe(6700);
    expect(m.receivedRevenueCents).toBe(6700);
    expect(m.totalOrders).toBe(2);
    expect(m.cancelledCount).toBe(1);
    expect(m.averageTicketCents).toBe(6700);
    expect(m.topProducts[0]?.name).toBe('Pizza Média');
  });

  it('gera CSV com ou sem PII conforme permissão', () => {
    const withPii = buildOrdersCsv(SAMPLE_ORDERS, true);
    expect(withPii).toContain('Cliente;Telefone');
    expect(withPii).toContain('47999990001');

    const withoutPii = buildOrdersCsv(SAMPLE_ORDERS, false);
    expect(withoutPii).not.toContain('47999990001');
  });
});
