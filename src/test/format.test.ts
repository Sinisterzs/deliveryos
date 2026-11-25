import { describe, expect, it } from 'vitest';
import {
  formatCepBR,
  formatCurrencyFromCents,
  formatDateTimeBR,
  formatPhoneBR,
} from '@/lib/format';

describe('format utilities', () => {
  it('formata centavos inteiros para moeda brasileira (BRL)', () => {
    expect(formatCurrencyFromCents(0).replace(/\u00a0/g, ' ')).toBe('R$ 0,00');
    expect(formatCurrencyFromCents(4990).replace(/\u00a0/g, ' ')).toBe(
      'R$ 49,90',
    );
    expect(formatCurrencyFromCents(12500).replace(/\u00a0/g, ' ')).toBe(
      'R$ 125,00',
    );
  });

  it('formata data/hora no fuso America/Sao_Paulo', () => {
    const formatted = formatDateTimeBR('2026-11-25T15:30:00.000Z');
    expect(formatted).toContain('25/11/2026');
    expect(formatted).toContain('12:30');
  });

  it('formata telefone e CEP brasileiros', () => {
    expect(formatPhoneBR('47999998888')).toBe('(47) 99999-8888');
    expect(formatPhoneBR('4733651122')).toBe('(47) 3365-1122');
    expect(formatCepBR('88340000')).toBe('88340-000');
  });
});
