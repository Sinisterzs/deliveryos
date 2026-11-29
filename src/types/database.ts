export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type SubscriptionStatusDb =
  | 'trial'
  | 'active'
  | 'pending'
  | 'past_due'
  | 'suspended'
  | 'cancelled';

export type TenantRoleDb = 'owner' | 'manager' | 'staff';
export type PizzaPricingRuleDb = 'highest_flavor' | 'average_flavor';
export type ProductKindDb = 'standard' | 'pizza_size' | 'pizza_flavor' | 'combo';
export type PriceSourceDb = 'delivery_confirmed' | 'demo_estimated';
export type FlavorTypeDb = 'savory' | 'sweet';
export type DiscountTypeDb = 'percentage' | 'fixed_cents';
export type FulfillmentTypeDb = 'delivery' | 'pickup';
export type PaymentMethodDb = 'cash' | 'card_on_delivery' | 'pix_on_delivery';
export type OrderStatusDb =
  | 'pending_confirmation'
  | 'confirmed'
  | 'preparing'
  | 'ready_for_pickup'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled';

export interface Database {
  public: {
    Tables: {
      tenants: {
        Row: {
          id: string;
          slug: string;
          name: string;
          short_monogram: string;
          logo_url: string | null;
          banner_url: string | null;
          theme_config: Json;
          address_street: string;
          address_number: string;
          address_neighborhood: string;
          address_city: string;
          address_state: string;
          address_full: string;
          contact_phone: string;
          whatsapp_number: string;
          social_links: Json;
          business_info: string;
          hours_display: string;
          pizza_pricing_rule: PizzaPricingRuleDb;
          is_manually_open: boolean;
          accepting_orders: boolean;
          pickup_enabled: boolean;
          estimated_pickup_min: number;
          estimated_pickup_max: number;
          accepted_payment_methods: PaymentMethodDb[];
          exceptional_closures: Json;
          estimated_delivery_min: number;
          estimated_delivery_max: number;
          is_active: boolean;
          business_type: string;
          contact_email: string;
          is_demo: boolean;
          archived_at: string | null;
          suspension_reason: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database['public']['Tables']['tenants']['Row']> & {
          slug: string;
          name: string;
        };
        Update: Partial<Database['public']['Tables']['tenants']['Row']>;
        Relationships: [];
      };
      profiles: {
        Row: {
          id: string;
          full_name: string;
          phone: string | null;
          is_superadmin: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database['public']['Tables']['profiles']['Row']> & {
          id: string;
        };
        Update: Partial<Database['public']['Tables']['profiles']['Row']>;
        Relationships: [];
      };
      tenant_members: {
        Row: {
          id: string;
          tenant_id: string;
          user_id: string;
          role: TenantRoleDb;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<
          Database['public']['Tables']['tenant_members']['Row']
        > & {
          tenant_id: string;
          user_id: string;
        };
        Update: Partial<Database['public']['Tables']['tenant_members']['Row']>;
        Relationships: [];
      };
      subscriptions: {
        Row: {
          id: string;
          tenant_id: string;
          plan_id: string | null;
          plan_name: string;
          status: SubscriptionStatusDb;
          monthly_price_cents: number;
          setup_fee_cents: number;
          discount_cents: number;
          current_period_start: string;
          current_period_end: string;
          trial_ends_at: string | null;
          cancelled_at: string | null;
          suspended_at: string | null;
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<
          Database['public']['Tables']['subscriptions']['Row']
        > & {
          tenant_id: string;
        };
        Update: Partial<Database['public']['Tables']['subscriptions']['Row']>;
        Relationships: [];
      };
      categories: {
        Row: {
          id: string;
          tenant_id: string;
          slug: string;
          name: string;
          description: string | null;
          sort_order: number;
          is_available: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database['public']['Tables']['categories']['Row']> & {
          tenant_id: string;
          slug: string;
          name: string;
        };
        Update: Partial<Database['public']['Tables']['categories']['Row']>;
        Relationships: [];
      };
      pizza_sizes: {
        Row: {
          id: string;
          tenant_id: string;
          slug: string;
          name: string;
          diameter_cm: number;
          slices: number;
          max_flavors: number;
          starting_price_cents: number;
          price_source: PriceSourceDb;
          sort_order: number;
          is_available: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database['public']['Tables']['pizza_sizes']['Row']> & {
          tenant_id: string;
          slug: string;
          name: string;
          diameter_cm: number;
          slices: number;
          max_flavors: number;
          starting_price_cents: number;
        };
        Update: Partial<Database['public']['Tables']['pizza_sizes']['Row']>;
        Relationships: [];
      };
      pizza_flavors: {
        Row: {
          id: string;
          tenant_id: string;
          slug: string;
          name: string;
          description: string;
          flavor_type: FlavorTypeDb;
          category_label: string;
          image_url: string;
          price_source: PriceSourceDb;
          sort_order: number;
          is_available: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<
          Database['public']['Tables']['pizza_flavors']['Row']
        > & {
          tenant_id: string;
          slug: string;
          name: string;
        };
        Update: Partial<Database['public']['Tables']['pizza_flavors']['Row']>;
        Relationships: [];
      };
      flavor_prices: {
        Row: {
          id: string;
          tenant_id: string;
          flavor_id: string;
          size_id: string;
          price_cents: number;
          is_available: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<
          Database['public']['Tables']['flavor_prices']['Row']
        > & {
          tenant_id: string;
          flavor_id: string;
          size_id: string;
          price_cents: number;
        };
        Update: Partial<Database['public']['Tables']['flavor_prices']['Row']>;
        Relationships: [];
      };
      products: {
        Row: {
          id: string;
          tenant_id: string;
          category_id: string;
          slug: string;
          kind: ProductKindDb;
          name: string;
          description: string;
          starting_price_cents: number;
          price_source: PriceSourceDb;
          image_url: string;
          size_id: string | null;
          flavor_id: string | null;
          badge: string | null;
          sort_order: number;
          is_available: boolean;
          is_sold_out: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database['public']['Tables']['products']['Row']> & {
          tenant_id: string;
          category_id: string;
          slug: string;
          name: string;
          starting_price_cents: number;
        };
        Update: Partial<Database['public']['Tables']['products']['Row']>;
        Relationships: [];
      };
      crusts: {
        Row: {
          id: string;
          tenant_id: string;
          name: string;
          price_cents: number;
          price_source: PriceSourceDb;
          sort_order: number;
          is_available: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database['public']['Tables']['crusts']['Row']> & {
          tenant_id: string;
          name: string;
          price_cents: number;
        };
        Update: Partial<Database['public']['Tables']['crusts']['Row']>;
        Relationships: [];
      };
      extras: {
        Row: {
          id: string;
          tenant_id: string;
          name: string;
          price_cents: number;
          price_source: PriceSourceDb;
          sort_order: number;
          is_available: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database['public']['Tables']['extras']['Row']> & {
          tenant_id: string;
          name: string;
          price_cents: number;
        };
        Update: Partial<Database['public']['Tables']['extras']['Row']>;
        Relationships: [];
      };
      promotions: {
        Row: {
          id: string;
          tenant_id: string;
          title: string;
          subtitle: string;
          badge: string;
          starting_price_cents: number;
          price_source: PriceSourceDb;
          image_url: string;
          cta_label: string;
          action_type: 'open_customizer' | 'add_combo';
          target_product_id: string | null;
          sort_order: number;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database['public']['Tables']['promotions']['Row']> & {
          tenant_id: string;
          title: string;
          starting_price_cents: number;
        };
        Update: Partial<Database['public']['Tables']['promotions']['Row']>;
        Relationships: [];
      };
      coupons: {
        Row: {
          id: string;
          tenant_id: string;
          code: string;
          discount_type: DiscountTypeDb;
          discount_value: number;
          min_order_cents: number;
          max_uses: number | null;
          used_count: number;
          starts_at: string | null;
          expires_at: string | null;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database['public']['Tables']['coupons']['Row']> & {
          tenant_id: string;
          code: string;
          discount_type: DiscountTypeDb;
          discount_value: number;
        };
        Update: Partial<Database['public']['Tables']['coupons']['Row']>;
        Relationships: [];
      };
      delivery_zones: {
        Row: {
          id: string;
          tenant_id: string;
          neighborhood: string;
          fee_cents: number;
          min_order_cents: number;
          estimated_min: number;
          estimated_max: number;
          price_source: PriceSourceDb;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<
          Database['public']['Tables']['delivery_zones']['Row']
        > & {
          tenant_id: string;
          neighborhood: string;
          fee_cents: number;
        };
        Update: Partial<Database['public']['Tables']['delivery_zones']['Row']>;
        Relationships: [];
      };
      business_hours: {
        Row: {
          id: string;
          tenant_id: string;
          day_of_week: number;
          opens_at: string;
          closes_at: string;
          is_closed: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<
          Database['public']['Tables']['business_hours']['Row']
        > & {
          tenant_id: string;
          day_of_week: number;
          opens_at: string;
          closes_at: string;
        };
        Update: Partial<Database['public']['Tables']['business_hours']['Row']>;
        Relationships: [];
      };
      orders: {
        Row: {
          id: string;
          tenant_id: string;
          order_number: number;
          tracking_token: string;
          idempotency_key: string;
          customer_name: string;
          customer_phone: string;
          fulfillment_type: FulfillmentTypeDb;
          delivery_cep: string | null;
          delivery_street: string | null;
          delivery_number: string | null;
          delivery_neighborhood: string | null;
          delivery_complement: string | null;
          delivery_reference: string | null;
          delivery_zone_id: string | null;
          payment_method: PaymentMethodDb;
          change_for_cents: number | null;
          notes: string | null;
          coupon_id: string | null;
          subtotal_cents: number;
          discount_cents: number;
          delivery_fee_cents: number;
          total_cents: number;
          status: OrderStatusDb;
          estimated_delivery_minutes: number | null;
          cancellation_reason: string | null;
          viewed_at: string | null;
          version: number;
          payment_confirmed_at: string | null;
          payment_confirmed_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database['public']['Tables']['orders']['Row']> & {
          tenant_id: string;
          idempotency_key: string;
          customer_name: string;
          customer_phone: string;
          fulfillment_type: FulfillmentTypeDb;
          payment_method: PaymentMethodDb;
          subtotal_cents: number;
          total_cents: number;
        };
        Update: Partial<Database['public']['Tables']['orders']['Row']>;
        Relationships: [];
      };
      order_items: {
        Row: {
          id: string;
          tenant_id: string;
          order_id: string;
          product_id: string | null;
          item_name: string;
          item_description: string;
          quantity: number;
          unit_price_cents: number;
          total_price_cents: number;
          pricing_rule_snapshot: PizzaPricingRuleDb | null;
          customization_snapshot: Json;
          notes: string | null;
          created_at: string;
        };
        Insert: Partial<Database['public']['Tables']['order_items']['Row']> & {
          tenant_id: string;
          order_id: string;
          item_name: string;
          quantity: number;
          unit_price_cents: number;
          total_price_cents: number;
        };
        Update: Partial<Database['public']['Tables']['order_items']['Row']>;
        Relationships: [];
      };
      order_status_history: {
        Row: {
          id: string;
          tenant_id: string;
          order_id: string;
          from_status: OrderStatusDb | null;
          to_status: OrderStatusDb;
          changed_by: string | null;
          note: string | null;
          created_at: string;
        };
        Insert: Partial<
          Database['public']['Tables']['order_status_history']['Row']
        > & {
          tenant_id: string;
          order_id: string;
          to_status: OrderStatusDb;
        };
        Update: Partial<
          Database['public']['Tables']['order_status_history']['Row']
        >;
        Relationships: [];
      };
      audit_logs: {
        Row: {
          id: string;
          tenant_id: string | null;
          actor_id: string | null;
          action: string;
          entity_type: string;
          entity_id: string | null;
          metadata: Json;
          created_at: string;
        };
        Insert: Partial<Database['public']['Tables']['audit_logs']['Row']> & {
          action: string;
          entity_type: string;
        };
        Update: Partial<Database['public']['Tables']['audit_logs']['Row']>;
        Relationships: [];
      };
      tenant_invites: {
        Row: {
          id: string;
          tenant_id: string;
          email: string;
          role: TenantRoleDb;
          invite_token: string | null;
          invite_token_hash: string | null;
          status: 'pending' | 'accepted' | 'revoked' | 'expired';
          invited_by: string | null;
          accepted_at: string | null;
          accepted_by: string | null;
          revoked_at: string | null;
          revoked_by: string | null;
          expires_at: string;
          created_at: string;
        };
        Insert: Partial<
          Database['public']['Tables']['tenant_invites']['Row']
        > & {
          tenant_id: string;
          email: string;
        };
        Update: Partial<Database['public']['Tables']['tenant_invites']['Row']>;
        Relationships: [];
      };
      plans: {
        Row: {
          id: string;
          slug: string;
          name: string;
          description: string;
          monthly_price_cents: number;
          setup_fee_cents: number;
          features: Json;
          is_active: boolean;
          sort_order: number;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database['public']['Tables']['plans']['Row']> & {
          slug: string;
          name: string;
          monthly_price_cents: number;
        };
        Update: Partial<Database['public']['Tables']['plans']['Row']>;
        Relationships: [];
      };
      subscription_payments: {
        Row: {
          id: string;
          subscription_id: string;
          tenant_id: string;
          payment_kind: 'monthly' | 'setup_fee' | 'adjustment';
          amount_cents: number;
          discount_cents: number;
          status: 'pending' | 'paid' | 'overdue' | 'cancelled';
          due_date: string;
          paid_at: string | null;
          payment_method: string | null;
          reference_month: string | null;
          notes: string | null;
          recorded_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<
          Database['public']['Tables']['subscription_payments']['Row']
        > & {
          subscription_id: string;
          tenant_id: string;
          amount_cents: number;
          due_date: string;
        };
        Update: Partial<
          Database['public']['Tables']['subscription_payments']['Row']
        >;
        Relationships: [];
      };
      billing_events: {
        Row: {
          id: string;
          tenant_id: string | null;
          subscription_id: string | null;
          event_type: string;
          amount_cents: number;
          actor_id: string | null;
          metadata: Json;
          created_at: string;
        };
        Insert: Partial<
          Database['public']['Tables']['billing_events']['Row']
        > & {
          event_type: string;
        };
        Update: Partial<Database['public']['Tables']['billing_events']['Row']>;
        Relationships: [];
      };
      menu_templates: {
        Row: {
          id: string;
          slug: string;
          name: string;
          business_type: string;
          description: string;
          payload: Json;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<
          Database['public']['Tables']['menu_templates']['Row']
        > & {
          slug: string;
          name: string;
          business_type: string;
        };
        Update: Partial<Database['public']['Tables']['menu_templates']['Row']>;
        Relationships: [];
      };
      platform_settings: {
        Row: {
          key: string;
          value: Json;
          updated_by: string | null;
          updated_at: string;
        };
        Insert: Partial<
          Database['public']['Tables']['platform_settings']['Row']
        > & {
          key: string;
        };
        Update: Partial<
          Database['public']['Tables']['platform_settings']['Row']
        >;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      is_superadmin: {
        Args: Record<string, never>;
        Returns: boolean;
      };
      is_tenant_member: {
        Args: {
          p_tenant_id: string;
          p_roles?: TenantRoleDb[];
        };
        Returns: boolean;
      };
      can_tenant_accept_orders: {
        Args: {
          p_tenant_id: string;
        };
        Returns: boolean;
      };
      get_order_by_token: {
        Args: {
          p_slug: string;
          p_token: string;
        };
        Returns: Json;
      };
      get_public_store_status: {
        Args: {
          p_slug: string;
        };
        Returns: Json;
      };
      validate_coupon: {
        Args: {
          p_slug: string;
          p_code: string;
          p_subtotal_cents: number;
        };
        Returns: Json;
      };
      transition_order_status: {
        Args: {
          p_order_id: string;
          p_to_status: OrderStatusDb;
          p_expected_version?: number;
          p_note?: string;
          p_estimated_minutes?: number;
        };
        Returns: Json;
      };
      confirm_order_payment: {
        Args: {
          p_order_id: string;
          p_expected_version?: number;
        };
        Returns: Json;
      };
      admin_list_team_members: {
        Args: {
          p_tenant_id: string;
        };
        Returns: Json;
      };
      admin_list_tenant_invites: {
        Args: {
          p_tenant_id: string;
        };
        Returns: Json;
      };
      admin_create_tenant_invite: {
        Args: {
          p_tenant_id: string;
          p_email: string;
          p_role: TenantRoleDb;
          p_expires_in_hours?: number;
          p_replace_existing?: boolean;
        };
        Returns: Json;
      };
      admin_revoke_tenant_invite: {
        Args: {
          p_invite_id: string;
        };
        Returns: Json;
      };
      admin_update_team_member: {
        Args: {
          p_tenant_id: string;
          p_user_id: string;
          p_action: string;
          p_role?: TenantRoleDb;
        };
        Returns: Json;
      };
      anonymize_order_pii: {
        Args: {
          p_order_id: string;
        };
        Returns: Json;
      };
      create_order: {
        Args: {
          p_payload: Json;
        };
        Returns: Json;
      };
      superadmin_onboard_tenant: {
        Args: {
          p_payload: Json;
        };
        Returns: Json;
      };
      superadmin_set_tenant_status: {
        Args: {
          p_tenant_id: string;
          p_action: string;
          p_reason?: string;
        };
        Returns: Json;
      };
      superadmin_update_subscription: {
        Args: {
          p_tenant_id: string;
          p_payload: Json;
        };
        Returns: Json;
      };
      superadmin_record_payment: {
        Args: {
          p_payload: Json;
        };
        Returns: Json;
      };
      superadmin_confirm_payment: {
        Args: {
          p_payment_id: string;
          p_payment_method?: string;
          p_notes?: string;
        };
        Returns: Json;
      };
      superadmin_platform_metrics: {
        Args: Record<string, never>;
        Returns: Json;
      };
      superadmin_list_users: {
        Args: Record<string, never>;
        Returns: Json;
      };
      superadmin_manage_member: {
        Args: {
          p_action: string;
          p_tenant_id: string;
          p_user_id: string;
          p_role?: TenantRoleDb;
        };
        Returns: Json;
      };
      get_invite_preview: {
        Args: {
          p_invite_token: string;
        };
        Returns: Json;
      };
      accept_tenant_invite: {
        Args: {
          p_invite_token: string;
        };
        Returns: Json;
      };
    };
    Enums: Record<string, never>;
  };
}
