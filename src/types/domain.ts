export type SubscriptionStatus =
  | 'trial'
  | 'active'
  | 'pending'
  | 'past_due'
  | 'suspended'
  | 'cancelled';

export type TenantRole = 'owner' | 'manager' | 'staff';

export type OrderStatus =
  | 'pending_confirmation'
  | 'confirmed'
  | 'preparing'
  | 'ready_for_pickup'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled';

export type PaymentMethod =
  | 'cash'
  | 'card_on_delivery'
  | 'pix_on_delivery';

export type FulfillmentType = 'delivery' | 'pickup';

export type PizzaPricingRule = 'highest_flavor' | 'average_flavor';

export type PriceSource = 'delivery_confirmed' | 'demo_estimated';

export interface TenantTheme {
  bg: string;
  surface: string;
  surfaceElevated: string;
  primary: string;
  primaryHover: string;
  text: string;
  cream: string;
  textMuted: string;
  border: string;
}

export interface TenantAddress {
  street: string;
  number: string;
  neighborhood: string;
  city: string;
  state: string;
  fullFormatted: string;
}

export interface TenantBusinessHoursInfo {
  displayLabel: string;
  opensAt: string;
  closesAt: string;
  timezone: string;
}

export interface TenantContactInfo {
  phoneDisplay: string;
  whatsappHref?: string;
}

export interface Tenant {
  id: string;
  slug: string;
  name: string;
  shortMonogram: string;
  logoUrl: string | null;
  theme: TenantTheme;
  pizzaPricingRule: PizzaPricingRule;
  isManuallyOpen: boolean;
  acceptingOrders: boolean;
  estimatedDeliveryMinutesMin: number;
  estimatedDeliveryMinutesMax: number;
  subscriptionStatus: SubscriptionStatus;
  dataSource?: 'supabase' | 'demo_local';
}

export interface PromotionItem {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  startingPriceCents: number;
  priceSource: PriceSource;
  imageUrl: string;
  ctaLabel: string;
  actionType: 'open_customizer' | 'add_combo';
  targetProductId?: string;
}

export interface Category {
  id: string;
  slug: string;
  name: string;
  description?: string;
}

export interface Product {
  id: string;
  categoryId: string;
  kind: 'standard' | 'pizza_size' | 'pizza_flavor' | 'combo';
  name: string;
  description: string;
  startingPriceCents: number;
  priceSource: PriceSource;
  imageUrl: string;
  sizeId?: string;
  flavorId?: string;
  badge?: string;
}

export interface PizzaSize {
  id: string;
  name: string;
  diameterCm: number;
  slices: number;
  maxFlavors: number;
  startingPriceCents: number;
  priceSource: PriceSource;
}

export interface PizzaFlavor {
  id: string;
  name: string;
  description: string;
  flavorType: 'savory' | 'sweet';
  categoryLabel: string;
  imageUrl: string;
  pricesBySizeCents: Record<string, number>;
  priceSource: PriceSource;
}

export interface Crust {
  id: string;
  name: string;
  priceCents: number;
  priceSource: PriceSource;
}

export interface Extra {
  id: string;
  name: string;
  priceCents: number;
  priceSource: PriceSource;
}

export interface DeliveryZone {
  id: string;
  neighborhood: string;
  feeCents: number;
  estimatedMinutesMin: number;
  estimatedMinutesMax: number;
  priceSource: PriceSource;
}

export interface TenantStorefrontData {
  tenant: Tenant;
  address: TenantAddress;
  hours: TenantBusinessHoursInfo;
  contact: TenantContactInfo;
  promotions: PromotionItem[];
  categories: Category[];
  products: Product[];
  pizzaSizes: PizzaSize[];
  pizzaFlavors: PizzaFlavor[];
  crusts: Crust[];
  extras: Extra[];
  deliveryZones: DeliveryZone[];
}

export interface DemoOrderTimelineEntry {
  status: OrderStatus;
  timestampIso: string;
  note: string;
}

export interface DemoOrderItem {
  id: string;
  name: string;
  quantity: number;
  unitPriceCents: number;
  details?: string;
}

export interface DemoOrder {
  token: string;
  tenantSlug: string;
  customerName: string;
  customerPhone: string;
  fulfillmentType: FulfillmentType;
  addressSummary?: string;
  paymentMethod: PaymentMethod;
  changeForCents?: number;
  notes?: string;
  items: DemoOrderItem[];
  subtotalCents: number;
  deliveryFeeCents: number;
  totalCents: number;
  status: OrderStatus;
  timeline: DemoOrderTimelineEntry[];
  createdAtIso: string;
}

export interface RealOrderTrackingItem {
  id: string;
  item_name: string;
  item_description: string;
  quantity: number;
  unit_price_cents: number;
  total_price_cents: number;
}

export interface RealOrderTrackingTimelineEntry {
  to_status: OrderStatus;
  note: string | null;
  created_at: string;
}

export interface RealOrderTrackingDTO {
  tracking_token: string;
  order_number: number;
  status: OrderStatus;
  fulfillment_type: FulfillmentType;
  payment_method: PaymentMethod;
  subtotal_cents: number;
  discount_cents: number;
  delivery_fee_cents: number;
  total_cents: number;
  created_at: string;
  estimated_delivery_min: number;
  estimated_delivery_max: number;
  tenant_name: string;
  items: RealOrderTrackingItem[];
  timeline: RealOrderTrackingTimelineEntry[];
}
