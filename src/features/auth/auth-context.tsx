import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { getSupabaseClient } from '@/lib/supabase';
import type { TenantRole } from '@/types/domain';

export interface UserProfile {
  id: string;
  fullName: string;
  isSuperadmin: boolean;
}

export interface TenantMembership {
  tenantId: string;
  tenantSlug: string;
  role: TenantRole;
}

export interface MfaFactorSummary {
  id: string;
  status: string;
  friendly_name?: string;
}

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  profile: UserProfile | null;
  memberships: TenantMembership[];
  aal: 'aal1' | 'aal2' | null;
  mfaFactors: MfaFactorSummary[];
  refreshMfaState: () => Promise<void>;
  isLoading: boolean;
  isConfigured: boolean;
  signInWithPassword: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  hasTenantAccess: (slug: string, allowedRoles?: TenantRole[]) => boolean;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  session: null,
  profile: null,
  memberships: [],
  aal: null,
  mfaFactors: [],
  refreshMfaState: async () => {},
  isLoading: false,
  isConfigured: false,
  signInWithPassword: async () => {},
  signOut: async () => {},
  hasTenantAccess: () => false,
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const supabase = getSupabaseClient();
  const isConfigured = Boolean(supabase);

  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [memberships, setMemberships] = useState<TenantMembership[]>([]);
  const [aal, setAal] = useState<'aal1' | 'aal2' | null>(null);
  const [mfaFactors, setMfaFactors] = useState<MfaFactorSummary[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(isConfigured);

  const refreshMfaState = useCallback(async () => {
    if (!supabase) return;
    try {
      const [aalRes, factorsRes] = await Promise.all([
        supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
        supabase.auth.mfa.listFactors(),
      ]);
      if (aalRes.data) {
        setAal((aalRes.data.currentLevel as 'aal1' | 'aal2' | null) ?? null);
      }
      const totp = factorsRes.data?.totp ?? [];
      setMfaFactors(
        totp.map((f) => ({
          id: f.id,
          status: f.status,
          friendly_name: f.friendly_name ?? undefined,
        })),
      );
    } catch {
      setAal(null);
      setMfaFactors([]);
    }
  }, [supabase]);

  const loadUserDetails = useCallback(
    async (userId: string) => {
      if (!supabase) return;

      const [profileRes, membershipsRes] = await Promise.all([
        supabase
          .from('profiles')
          .select('id, full_name, is_superadmin')
          .eq('id', userId)
          .maybeSingle(),
        supabase
          .from('tenant_members')
          .select('tenant_id, role, tenants!inner(slug)')
          .eq('user_id', userId)
          .eq('is_active', true),
      ]);

      if (profileRes.data) {
        setProfile({
          id: profileRes.data.id,
          fullName: profileRes.data.full_name,
          isSuperadmin: profileRes.data.is_superadmin,
        });
      } else {
        setProfile(null);
      }

      const mappedMemberships: TenantMembership[] = (
        membershipsRes.data ?? []
      ).map((row) => {
        const tenantData = row.tenants as unknown as { slug: string };
        return {
          tenantId: row.tenant_id,
          tenantSlug: tenantData.slug,
          role: row.role,
        };
      });
      setMemberships(mappedMemberships);
      await refreshMfaState();
    },
    [supabase, refreshMfaState],
  );

  useEffect(() => {
    if (!supabase) {
      setIsLoading(false);
      return;
    }

    let mounted = true;

    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      if (data.session?.user) {
        await loadUserDetails(data.session.user.id);
      }
      if (mounted) {
        setIsLoading(false);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      if (nextSession?.user) {
        await loadUserDetails(nextSession.user.id);
      } else {
        setProfile(null);
        setMemberships([]);
      }
      setIsLoading(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [supabase, loadUserDetails]);

  const signInWithPassword = useCallback(
    async (email: string, password: string) => {
      if (!supabase) {
        throw new Error('Supabase não configurado neste ambiente.');
      }
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (error) {
        throw new Error('E-mail ou senha inválidos.');
      }
    },
    [supabase],
  );

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
  }, [supabase]);

  const hasTenantAccess = useCallback(
    (slug: string, allowedRoles?: TenantRole[]) => {
      if (profile?.isSuperadmin) {
        return true;
      }
      return memberships.some(
        (m) =>
          m.tenantSlug === slug &&
          (!allowedRoles || allowedRoles.includes(m.role)),
      );
    },
    [profile, memberships],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user: session?.user ?? null,
      session,
      profile,
      memberships,
      aal,
      mfaFactors,
      refreshMfaState,
      isLoading,
      isConfigured,
      signInWithPassword,
      signOut,
      hasTenantAccess,
    }),
    [
      session,
      profile,
      memberships,
      aal,
      mfaFactors,
      refreshMfaState,
      isLoading,
      isConfigured,
      signInWithPassword,
      signOut,
      hasTenantAccess,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  return useContext(AuthContext);
}
