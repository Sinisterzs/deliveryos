import { describe, expect, it } from 'vitest';
import {
  buildFinanceCsv,
  buildSubscriptionsCsv,
  computeContractedMrrCents,
  computeProjectedArrCents,
  computeReceivedTotalCents,
} from '@/features/superadmin/lib/superadmin-analytics';

describe('superadmin-analytics', () => {
  it('computes contracted MRR excluding trial, suspended, and cancelled', () => {
    const mrr = computeContractedMrrCents([
      { status: 'active', monthly_price_cents: 19700, discount_cents: 2000 },
      { status: 'past_due', monthly_price_cents: 19700, discount_cents: 0 },
      { status: 'trial', monthly_price_cents: 19700, discount_cents: 0 },
      { status: 'suspended', monthly_price_cents: 19700, discount_cents: 0 },
      { status: 'cancelled', monthly_price_cents: 19700, discount_cents: 0 },
    ]);
    expect(mrr).toBe(37400);
    expect(computeProjectedArrCents(mrr)).toBe(448800);
  });

  it('computes received total only from paid payments', () => {
    const total = computeReceivedTotalCents([
      { status: 'paid', amount_cents: 19700 },
      { status: 'paid', amount_cents: 49700 },
      { status: 'pending', amount_cents: 19700 },
      { status: 'overdue', amount_cents: 19700 },
    ]);
    expect(total).toBe(69400);
  });

  it('builds finance and subscriptions CSV with semicolon delimiter', () => {
    const finCsv = buildFinanceCsv([
      {
        tenantName: 'Campos Pizza',
        paymentKind: 'monthly',
        status: 'paid',
        amountCents: 19700,
        dueDate: '2026-11-25',
        paidAt: '2026-11-25T12:00:00Z',
        paymentMethod: 'pix',
        referenceMonth: '2026-11',
      },
    ]);
    expect(finCsv).toContain('Estabelecimento;Tipo;Status');
    expect(finCsv).toContain('Campos Pizza;monthly;paid;197,00');

    const subCsv = buildSubscriptionsCsv([
      {
        tenantName: 'Campos Pizza',
        tenantSlug: 'campos-pizza',
        planName: 'Profissional',
        status: 'active',
        monthlyPriceCents: 19700,
        discountCents: 0,
        currentPeriodEnd: '2026-12-25T00:00:00Z',
      },
    ]);
    expect(subCsv).toContain('Campos Pizza;campos-pizza;Profissional;active;197,00');
  });
});
