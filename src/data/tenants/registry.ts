import { CAMPOS_PIZZA_DATA } from '@/data/tenants/campos-pizza';
import type { TenantStorefrontData } from '@/types/domain';

export const TENANT_REGISTRY: Record<string, TenantStorefrontData> = {
  'campos-pizza': CAMPOS_PIZZA_DATA,
};

export function getTenantStorefrontBySlug(
  slug: string,
): TenantStorefrontData | null {
  return TENANT_REGISTRY[slug] ?? null;
}
