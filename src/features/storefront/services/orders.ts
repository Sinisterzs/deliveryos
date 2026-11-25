import { getSupabaseClient } from '@/lib/supabase';
import type {
  FulfillmentType,
  OrderStatus,
  PaymentMethod,
  RealOrderTrackingDTO,
} from '@/types/domain';

export interface CreateOrderItemPayload {
  kind: 'standard' | 'combo' | 'pizza';
  product_id?: string;
  size_id?: string;
  flavor_ids?: string[];
  crust_id?: string;
  extra_ids?: string[];
  quantity: number;
  notes?: string;
}

export interface CreateOrderPayload {
  tenant_slug: string;
  idempotency_key: string;
  fulfillment_type: FulfillmentType;
  payment_method: PaymentMethod;
  customer_name: string;
  customer_phone: string;
  delivery_cep?: string;
  delivery_street?: string;
  delivery_number?: string;
  delivery_complement?: string;
  delivery_reference?: string;
  delivery_zone_id?: string;
  coupon_code?: string;
  change_for_cents?: number | null;
  notes?: string;
  items: CreateOrderItemPayload[];
}

export interface CreateOrderResponse {
  order_id: string;
  order_number: number;
  tracking_token: string;
  status: OrderStatus;
  subtotal_cents: number;
  discount_cents: number;
  delivery_fee_cents: number;
  total_cents: number;
  idempotent_replay: boolean;
}

export interface CouponValidationResponse {
  valid: boolean;
  code?: string;
  discount_cents?: number;
  message: string;
}

const BACKEND_ERROR_MESSAGES: Record<string, string> = {
  TENANT_NOT_FOUND: 'Estabelecimento não encontrado.',
  TENANT_SUSPENDED:
    'Este estabelecimento está temporariamente indisponível para novos pedidos.',
  STORE_CLOSED: 'O estabelecimento está fechado no momento.',
  ORDERS_DISABLED:
    'O recebimento de pedidos online está desabilitado para este estabelecimento.',
  RATE_LIMIT_EXCEEDED:
    'Muitas tentativas em sequência. Aguarde alguns instantes e tente novamente.',
  PRODUCT_UNAVAILABLE:
    'Um ou mais itens do carrinho ficaram indisponíveis. Revise seu carrinho.',
  CROSS_TENANT_REFERENCE:
    'Detectamos um item inválido para este estabelecimento. Revise seu carrinho.',
  FLAVOR_LIMIT_EXCEEDED:
    'A quantidade de sabores selecionada excede o limite do tamanho escolhido.',
  INVALID_DELIVERY_ZONE: 'Selecione um bairro de entrega válido.',
  MIN_ORDER_NOT_MET:
    'O valor do pedido não atingiu o mínimo exigido para este bairro.',
  INVALID_COUPON: 'Cupom inválido, expirado ou fora das regras.',
  INVALID_QUANTITY: 'Quantidade inválida para um dos itens.',
};

export function mapOrderErrorMessage(rawMessage: string): string {
  for (const [code, friendly] of Object.entries(BACKEND_ERROR_MESSAGES)) {
    if (rawMessage.includes(code)) {
      return friendly;
    }
  }
  return 'Não foi possível concluir seu pedido. Verifique sua conexão e tente novamente.';
}

export async function submitOrderToSupabase(
  payload: CreateOrderPayload,
): Promise<CreateOrderResponse> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    throw new Error('Conexão com o servidor não configurada.');
  }

  const { data, error } = await supabase.rpc('create_order', {
    p_payload: payload as unknown as Record<string, never>,
  });

  if (error) {
    throw new Error(mapOrderErrorMessage(error.message));
  }

  return data as unknown as CreateOrderResponse;
}

export async function validateCouponOnSupabase(
  slug: string,
  code: string,
  subtotalCents: number,
): Promise<CouponValidationResponse> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return { valid: false, message: 'Validação de cupom indisponível.' };
  }

  const { data, error } = await supabase.rpc('validate_coupon', {
    p_slug: slug,
    p_code: code,
    p_subtotal_cents: subtotalCents,
  });

  if (error || !data) {
    return { valid: false, message: 'Não foi possível validar o cupom.' };
  }

  return data as unknown as CouponValidationResponse;
}

export async function fetchOrderTrackingFromSupabase(
  slug: string,
  token: string,
): Promise<RealOrderTrackingDTO | null> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return null;
  }

  const { data, error } = await supabase.rpc('get_order_by_token', {
    p_slug: slug,
    p_token: token,
  });

  if (error || !data) {
    return null;
  }

  return data as unknown as RealOrderTrackingDTO;
}
