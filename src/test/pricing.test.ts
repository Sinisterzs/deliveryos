import { describe, expect, it } from 'vitest';
import { calculatePizzaPreviewCents } from '@/lib/pricing';

describe('calculatePizzaPreviewCents', () => {
  it('retorna 0 quando nenhum sabor é informado', () => {
    expect(calculatePizzaPreviewCents([], 'highest_flavor')).toBe(0);
  });

  it('calcula pelo maior valor entre os sabores', () => {
    expect(
      calculatePizzaPreviewCents([4500, 5990, 5200], 'highest_flavor'),
    ).toBe(5990);
  });

  it('calcula pela média arredondada dos sabores', () => {
    expect(
      calculatePizzaPreviewCents([4000, 5000], 'average_flavor'),
    ).toBe(4500);
    expect(
      calculatePizzaPreviewCents([4000, 4001], 'average_flavor'),
    ).toBe(4001);
  });
});
