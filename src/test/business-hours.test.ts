import { describe, expect, it } from 'vitest';
import {
  isOvernightInterval,
  isStoreOpenAt,
  validateBusinessHours,
  type BusinessHourDraft,
} from '@/lib/business-hours';

describe('business-hours', () => {
  it('identifica intervalos que atravessam a meia-noite e valida intervalos iguais', () => {
    expect(isOvernightInterval('18:30', '01:00')).toBe(true);
    expect(isOvernightInterval('18:30', '23:30')).toBe(false);

    const errors = validateBusinessHours([
      { day_of_week: 0, opens_at: '18:00', closes_at: '18:00', is_closed: false },
      { day_of_week: 1, opens_at: '18:00', closes_at: '18:00', is_closed: true },
    ]);
    expect(errors).toHaveLength(1);
  });

  it('avalia corretamente horário normal e virada de meia-noite em America/Sao_Paulo', () => {
    // Domingo (0) abre 18:30 até 01:00 (madrugada de Segunda)
    const schedule: BusinessHourDraft[] = [
      { day_of_week: 0, opens_at: '18:30', closes_at: '01:00', is_closed: false },
      { day_of_week: 1, opens_at: '18:30', closes_at: '23:30', is_closed: true },
    ];

    // Domingo 20:00 BRT = Domingo 23:00 UTC
    expect(isStoreOpenAt(schedule, new Date('2026-11-22T23:00:00Z'))).toBe(true);
    // Segunda 00:30 BRT = Segunda 03:30 UTC (ainda dentro do turno de Domingo)
    expect(isStoreOpenAt(schedule, new Date('2026-11-23T03:30:00Z'))).toBe(true);
    // Segunda 02:00 BRT = Segunda 05:00 UTC (já fechou)
    expect(isStoreOpenAt(schedule, new Date('2026-11-23T05:00:00Z'))).toBe(false);
  });
});
