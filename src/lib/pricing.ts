import type { PizzaPricingRule } from '@/types/domain';

/**
 * Calcula apenas a pré-visualização do preço base de uma pizza no frontend.
 * A validação e o cálculo definitivos ocorrem obrigatoriamente no backend
 * durante a criação atômica do pedido (Fase 3/4).
 */
export function calculatePizzaPreviewCents(
  flavorPricesCents: number[],
  rule: PizzaPricingRule,
): number {
  if (flavorPricesCents.length === 0) {
    return 0;
  }

  if (rule === 'highest_flavor') {
    return Math.max(...flavorPricesCents);
  }

  const total = flavorPricesCents.reduce((sum, price) => sum + price, 0);
  return Math.round(total / flavorPricesCents.length);
}
