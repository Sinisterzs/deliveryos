import { beforeEach, describe, expect, it } from 'vitest';
import type { AdminOrderRow } from '@/features/admin/lib/analytics';
import {
  computeClosedPagination,
  dedupeAndSortActiveOrders,
  dedupeAndSortClosedOrders,
  isActiveOrderStatus,
  mapOrderMutationError,
} from '@/features/admin/lib/orders-reliability';
import {
  detectNewUnalertedOrders,
  getSoundPreference,
  markOrderAlerted,
  setSoundPreference,
} from '@/features/admin/lib/sound-alert';

function makeOrder(overrides: Partial<AdminOrderRow> = {}): AdminOrderRow {
  return {
    id: overrides.id ?? 'ord-1',
    tenant_id: 'ten-1',
    order_number: overrides.order_number ?? 1,
    tracking_token: 'tok-1',
    customer_name: overrides.customer_name ?? 'Cliente Teste',
    customer_phone: '47999990000',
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
    subtotal_cents: 5000,
    discount_cents: 0,
    delivery_fee_cents: 500,
    total_cents: 5500,
    status: overrides.status ?? 'pending_confirmation',
    estimated_delivery_minutes: 40,
    cancellation_reason: null,
    viewed_at: null,
    version: overrides.version ?? 1,
    payment_confirmed_at: null,
    created_at: overrides.created_at ?? '2026-11-25T18:00:00Z',
  };
}

describe('Phase 8B — Confiabilidade da Central de Pedidos e Alertas', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('separa ativos de finalizados, deduplica por versão e suporta >100 registros sem corte', () => {
    const activeBatch: AdminOrderRow[] = Array.from({ length: 135 }, (_, i) =>
      makeOrder({
        id: `active-${i}`,
        order_number: i + 1,
        status: i % 2 === 0 ? 'pending_confirmation' : 'preparing',
        created_at: new Date(Date.UTC(2026, 10, 25, 18, 0, i)).toISOString(),
      }),
    );
    // Duplicata com versão mais nova deve vencer
    activeBatch.push(
      makeOrder({
        id: 'active-0',
        order_number: 1,
        status: 'confirmed',
        version: 3,
        created_at: new Date(Date.UTC(2026, 10, 25, 18, 0, 0)).toISOString(),
      }),
    );

    const active = dedupeAndSortActiveOrders(activeBatch);
    expect(active).toHaveLength(135);
    expect(active[0]?.version).toBe(3);
    expect(active[0]?.status).toBe('confirmed');
    expect(isActiveOrderStatus('delivered')).toBe(false);
    expect(isActiveOrderStatus('cancelled')).toBe(false);

    const closed = dedupeAndSortClosedOrders([
      makeOrder({
        id: 'c-1',
        order_number: 201,
        status: 'delivered',
        created_at: '2026-11-25T17:00:00Z',
      }),
      makeOrder({
        id: 'c-2',
        order_number: 202,
        status: 'cancelled',
        created_at: '2026-11-25T19:00:00Z',
      }),
    ]);
    expect(closed.map((o) => o.id)).toEqual(['c-2', 'c-1']);

    const page = computeClosedPagination(142, 3, 15);
    expect(page.totalPages).toBe(10);
    expect(page.safePage).toBe(3);
    expect(page.offset).toBe(30);
  });

  it('persiste preferência de som e evita alertas duplicados ou tempestade pós-reconexão', () => {
    expect(getSoundPreference('u1:t1')).toBe(false);
    setSoundPreference(true, 'u1:t1');
    expect(getSoundPreference('u1:t1')).toBe(true);

    const baseline = new Set(['o-old']);
    markOrderAlerted('o-already');

    const incoming = [
      makeOrder({ id: 'o-old', status: 'pending_confirmation' }),
      makeOrder({ id: 'o-already', status: 'pending_confirmation' }),
      makeOrder({ id: 'o-new-1', order_number: 10, status: 'pending_confirmation' }),
      makeOrder({ id: 'o-new-2', order_number: 11, status: 'pending_confirmation' }),
    ];

    const reconnectRes = detectNewUnalertedOrders(incoming, baseline, true);
    expect(reconnectRes.newOrders.map((o) => o.id)).toEqual([
      'o-new-1',
      'o-new-2',
    ]);
    expect(reconnectRes.coalescedCount).toBe(2);
  });

  it('mapeia conflito de concorrência e revogação de acesso', () => {
    const conflict = mapOrderMutationError('CONCURRENT_MODIFICATION');
    expect(conflict.isConflict).toBe(true);
    expect(conflict.text).toContain('outro operador');

    const unauth = mapOrderMutationError('UNAUTHORIZED');
    expect(unauth.isUnauthorized).toBe(true);
  });
});
