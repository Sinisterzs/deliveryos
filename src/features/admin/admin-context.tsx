import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useParams } from 'react-router-dom';
import { env } from '@/config/env';
import { useAuth } from '@/features/auth/auth-context';
import { getSupabaseClient } from '@/lib/supabase';
import type { Database } from '@/types/database';
import type { SubscriptionStatus, TenantRole } from '@/types/domain';

type TenantRow = Database['public']['Tables']['tenants']['Row'];
const THEME_KEY = 'deliveryos_admin_theme';

interface AdminContextValue {
  slug: string;
  tenant: TenantRow | null;
  subscriptionStatus: SubscriptionStatus | null;
  role: TenantRole | 'superadmin' | null;
  isLoading: boolean;
  error: string | null;
  canManageCatalog: boolean;
  canManageSettings: boolean;
  canManageTeam: boolean;
  canManageStaff: boolean;
  canExportPii: boolean;
  isLightTheme: boolean;
  surfaceClass: string;
  mutedClass: string;
  inputClass: string;
  toggleTheme: () => void;
  refetchTenant: () => Promise<void>;
}

const AdminContext = createContext<AdminContextValue>({
  slug: env.VITE_DEFAULT_TENANT_SLUG,
  tenant: null,
  subscriptionStatus: null,
  role: null,
  isLoading: true,
  error: null,
  canManageCatalog: false,
  canManageSettings: false,
  canManageTeam: false,
  canManageStaff: false,
  canExportPii: false,
  isLightTheme: false,
  surfaceClass: 'border-[#2a2a32] bg-[#16161a]',
  mutedClass: 'text-[#a1a1aa]',
  inputClass: 'border-[#2a2a32] bg-[#0c0c0e] text-[#f8f5f0]',
  toggleTheme: () => {},
  refetchTenant: async () => {},
});

export function AdminProvider({ children }: { children: ReactNode }) {
  const { slug = env.VITE_DEFAULT_TENANT_SLUG } = useParams<{ slug: string }>();
  const { profile, memberships, aal } = useAuth();
  const supabase = getSupabaseClient();

  const [tenant, setTenant] = useState<TenantRow | null>(null);
  const [subscriptionStatus, setSubscriptionStatus] =
    useState<SubscriptionStatus | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isLightTheme, setIsLightTheme] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(THEME_KEY) === 'light';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(THEME_KEY, isLightTheme ? 'light' : 'dark');
    } catch {
      // ignore storage errors
    }
  }, [isLightTheme]);

  const effectiveRole = useMemo<TenantRole | 'superadmin' | null>(() => {
    if (profile?.isSuperadmin && aal === 'aal2') return 'superadmin';
    const membership = memberships.find((m) => m.tenantSlug === slug);
    return membership?.role ?? null;
  }, [profile, memberships, aal, slug]);

  const loadTenant = useCallback(async () => {
    if (!supabase) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const { data: tenantRow, error: tenantErr } = await supabase
        .from('tenants')
        .select('*')
        .eq('slug', slug)
        .maybeSingle();

      if (tenantErr) {
        throw new Error(tenantErr.message);
      }

      setTenant(tenantRow ?? null);

      if (tenantRow) {
        const { data: subRow } = await supabase
          .from('subscriptions')
          .select('status')
          .eq('tenant_id', tenantRow.id)
          .maybeSingle();
        setSubscriptionStatus(subRow?.status ?? null);
      } else {
        setError('Estabelecimento não encontrado.');
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível carregar os dados do estabelecimento.',
      );
    } finally {
      setIsLoading(false);
    }
  }, [supabase, slug]);

  useEffect(() => {
    void loadTenant();
  }, [loadTenant]);

  const canManageCatalog =
    effectiveRole === 'superadmin' ||
    effectiveRole === 'owner' ||
    effectiveRole === 'manager';

  const canManageSettings =
    effectiveRole === 'superadmin' || effectiveRole === 'owner';

  const canManageTeam =
    effectiveRole === 'superadmin' || effectiveRole === 'owner';

  const canManageStaff =
    effectiveRole === 'superadmin' ||
    effectiveRole === 'owner' ||
    effectiveRole === 'manager';

  const canExportPii =
    effectiveRole === 'superadmin' ||
    effectiveRole === 'owner' ||
    effectiveRole === 'manager';

  const value = useMemo<AdminContextValue>(
    () => ({
      slug,
      tenant,
      subscriptionStatus,
      role: effectiveRole,
      isLoading,
      error,
      canManageCatalog,
      canManageSettings,
      canManageTeam,
      canManageStaff,
      canExportPii,
      isLightTheme,
      surfaceClass: isLightTheme
        ? 'border-zinc-200 bg-white text-zinc-900'
        : 'border-[#2a2a32] bg-[#16161a] text-[#f8f5f0]',
      mutedClass: isLightTheme ? 'text-zinc-500' : 'text-[#a1a1aa]',
      inputClass: isLightTheme
        ? 'border-zinc-300 bg-white text-zinc-900'
        : 'border-[#2a2a32] bg-[#0c0c0e] text-[#f8f5f0]',
      toggleTheme: () => setIsLightTheme((prev) => !prev),
      refetchTenant: loadTenant,
    }),
    [
      slug,
      tenant,
      subscriptionStatus,
      effectiveRole,
      isLoading,
      error,
      canManageCatalog,
      canManageSettings,
      canManageTeam,
      canManageStaff,
      canExportPii,
      isLightTheme,
      loadTenant,
    ],
  );

  return (
    <AdminContext.Provider value={value}>{children}</AdminContext.Provider>
  );
}

export function useAdminContext(): AdminContextValue {
  return useContext(AdminContext);
}
