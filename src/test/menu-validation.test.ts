import { describe, expect, it } from 'vitest';
import {
  formatCentsToReaisInput,
  parseReaisToCents,
  slugifyCatalogName,
  validateFlavorPriceCell,
  validatePizzaSizeInput,
} from '@/lib/menu-validation';

describe('menu-validation', () => {
  it('converte reais para centavos inteiros com segurança', () => {
    expect(parseReaisToCents('45,00')).toBe(4500);
    expect(parseReaisToCents('45.5')).toBe(4550);
    expect(parseReaisToCents('0')).toBe(0);
    expect(parseReaisToCents('-10,00')).toBeNull();
    expect(parseReaisToCents('abc')).toBeNull();
    expect(formatCentsToReaisInput(5590)).toBe('55,90');
  });

  it('gera slug limpo sem acentos', () => {
    expect(slugifyCatalogName('Frango com Catupiry!')).toBe(
      'frango-com-catupiry',
    );
  });

  it('valida tamanho de pizza e célula de preço', () => {
    expect(
      validatePizzaSizeInput({
        name: 'Grande',
        diameterCm: 35,
        slices: 9,
        maxFlavors: 3,
        startingPriceCents: 7400,
      }),
    ).toBeNull();

    expect(
      validatePizzaSizeInput({
        name: 'Grande',
        diameterCm: 0,
        slices: 9,
        maxFlavors: 3,
        startingPriceCents: 7400,
      }),
    ).toBeTruthy();

    expect(
      validateFlavorPriceCell({ priceCents: null, isAvailable: true }),
    ).toBeTruthy();
  });
});
