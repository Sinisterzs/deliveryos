export const APP_NAME = 'DeliveryOS';
export const APP_TIMEZONE = 'America/Sao_Paulo';
export const APP_LOCALE = 'pt-BR';
export const APP_CURRENCY = 'BRL';

export const ORDER_STATUS_LABELS = {
  pending_confirmation: 'Aguardando confirmação',
  confirmed: 'Confirmado',
  preparing: 'Em preparação',
  ready_for_pickup: 'Pronto para retirada',
  out_for_delivery: 'Saiu para entrega',
  delivered: 'Entregue',
  cancelled: 'Cancelado',
} as const;

export const PAYMENT_METHOD_LABELS = {
  cash: 'Dinheiro na entrega',
  card_on_delivery: 'Cartão na entrega',
  pix_on_delivery: 'Pix na entrega',
} as const;

export const PIZZA_PRICING_RULE_LABELS = {
  highest_flavor: 'Maior valor entre os sabores',
  average_flavor: 'Média dos valores dos sabores',
} as const;

export const PIZZA_PRICING_RULE_CONSUMER_LABELS = {
  highest_flavor: 'Cobrança pelo sabor de maior valor',
  average_flavor: 'Cobrança pela média dos sabores',
} as const;
