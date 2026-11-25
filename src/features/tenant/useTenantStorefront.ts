import { useQuery } from '@tanstack/react-query';
import { env, isSupabaseConfigured } from '@/config/env';
import { getTenantStorefrontBySlug } from '@/data/tenants/registry';
import { fetchTenantStorefrontFromSupabase } from '@/features/tenant/supabase-storefront';
import type { TenantStorefrontData } from '@/types/domain';

export function useTenantStorefront(slug: string) {
  const supabaseReady =
    isSupabaseConfigured(env) && import.meta.env.MODE !== 'test';

  return useQuery<TenantStorefrontData | null>({
    queryKey: ['tenant-storefront', slug, supabaseReady],
    queryFn: async () => {
      if (supabaseReady) {
        return fetchTenantStorefrontFromSupabase(slug);
      }
      return getTenantStorefrontBySlug(slug);
    },
    initialData: () => (supabaseReady ? undefined : getTenantStorefrontBySlug(slug)),
    staleTime: 30_000,
  });
}
