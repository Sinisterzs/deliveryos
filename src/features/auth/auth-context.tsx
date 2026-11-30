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
import { mapAuthError } from '@/features/auth/auth-errors';
import { labelFactors } from '@/features/auth/mfa-factors';
import type { TenantRole } from '@/types/domain';

const RECOVERY_STORAGE_KEY = 'deliveryos:password-recovery';

export interface UserProfile {
  id: string;
  fullName: string;
  isSuperadmin: boolean;
}

export interface TenantMembership {
  tenantId: string;
  tenantSlug: string;
  tenantName?: string;
  role: TenantRole;
}

export interface MfaFactorSummary {
  id: string;
  status: string;
  friendly_name?: string;
  createdAt?: string;
  /** Nome escolhido ou "Autenticador N", pela ordem de criação. */
  label: string;
}

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  profile: UserProfile | null;
  memberships: TenantMembership[];
  aal: 'aal1' | 'aal2' | null;
  mfaFactors: MfaFactorSummary[];
  refreshMfaState: () => Promise<void>;
  refreshUserDetails: () => Promise<void>;
  /** Verdadeiro somente na sessão aberta por um link de recuperação de senha. */
  isPasswordRecovery: boolean;
  clearPasswordRecovery: () => void;
  isLoading: boolean;
  isConfigured: boolean;
  signInWithPassword: (
    email: string,
    password: string,
  ) => Promise<{
    profile: UserProfile | null;
    memberships: TenantMembership[];
  }>;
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
  refreshUserDetails: async () => {},
  isPasswordRecovery: false,
  clearPasswordRecovery: () => {},
  isLoading: false,
  isConfigured: false,
  signInWithPassword: async () => ({ profile: null, memberships: [] }),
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
  const [totpFactors, setTotpFactors] = useState<
    Omit<MfaFactorSummary, 'label'>[]
  >([]);
  const mfaFactors = useMemo(
    () => labelFactors(totpFactors, session?.user.user_metadata),
    [totpFactors, session],
  );
  const [isLoading, setIsLoading] = useState<boolean>(isConfigured);
  // Persistido na aba para o formulário sobreviver a um recarregamento.
  const [recoveryUserId, setRecoveryUserId] = useState<string | null>(() =>
    window.sessionStorage.getItem(RECOVERY_STORAGE_KEY),
  );

  const clearPasswordRecovery = useCallback(() => {
    window.sessionStorage.removeItem(RECOVERY_STORAGE_KEY);
    setRecoveryUserId(null);
  }, []);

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
      setTotpFactors(
        totp.map((f) => ({
          id: f.id,
          status: f.status,
          friendly_name: f.friendly_name ?? undefined,
          createdAt: f.created_at,
        })),
      );
    } catch {
      setAal(null);
      setTotpFactors([]);
    }
  }, [supabase]);

  const loadUserDetails = useCallback(
    async (
      userId: string,
    ): Promise<{
      profile: UserProfile | null;
      memberships: TenantMembership[];
    }> => {
      if (!supabase) return { profile: null, memberships: [] };

      const [profileRes, membershipsRes] = await Promise.all([
        supabase
          .from('profiles')
          .select('id, full_name, is_superadmin')
          .eq('id', userId)
          .maybeSingle(),
        supabase
          .from('tenant_members')
          .select('tenant_id, role, tenants!inner(slug, name)')
          .eq('user_id', userId)
          .eq('is_active', true),
      ]);

      const nextProfile: UserProfile | null = profileRes.data
        ? {
            id: profileRes.data.id,
            fullName: profileRes.data.full_name,
            isSuperadmin: profileRes.data.is_superadmin,
          }
        : null;
      setProfile(nextProfile);

      const mappedMemberships: TenantMembership[] = (
        membershipsRes.data ?? []
      ).map((row) => {
        const tenantData = row.tenants as unknown as {
          slug: string;
          name?: string;
        };
        return {
          tenantId: row.tenant_id,
          tenantSlug: tenantData.slug,
          tenantName: tenantData.name,
          role: row.role,
        };
      });
      setMemberships(mappedMemberships);
      await refreshMfaState();
      return { profile: nextProfile, memberships: mappedMemberships };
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
    } = supabase.auth.onAuthStateChange(async (event, nextSession) => {
      if (!mounted) return;
      if (event === 'PASSWORD_RECOVERY' && nextSession?.user) {
        window.sessionStorage.setItem(RECOVERY_STORAGE_KEY, nextSession.user.id);
        setRecoveryUserId(nextSession.user.id);
      } else if (event === 'SIGNED_OUT') {
        clearPasswordRecovery();
      }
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
  }, [supabase, loadUserDetails, clearPasswordRecovery]);

  const signInWithPassword = useCallback(
    async (email: string, password: string) => {
      if (!supabase) {
        throw new Error('Supabase não configurado neste ambiente.');
      }
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (error || !data.user) {
        throw new Error(
          error
            ? mapAuthError(error, 'E-mail ou senha inválidos.')
            : 'E-mail ou senha inválidos.',
        );
      }
      const details = await loadUserDetails(data.user.id);
      setSession(data.session);
      return details;
    },
    [supabase, loadUserDetails],
  );

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
    setMemberships([]);
    setAal(null);
    setTotpFactors([]);
  }, [supabase]);

  const hasTenantAccess = useCallback(
    (slug: string, allowedRoles?: TenantRole[]) => {
      // Sem AAL2 o banco ignora o privilégio de SuperAdmin; valem só os vínculos.
      if (profile?.isSuperadmin && aal === 'aal2') {
        return true;
      }
      return memberships.some(
        (m) =>
          m.tenantSlug === slug &&
          (!allowedRoles || allowedRoles.includes(m.role)),
      );
    },
    [profile, memberships, aal],
  );

  // Lê a sessão no cliente: quem chama logo após signIn/signUp ainda tem o estado antigo.
  const refreshUserDetails = useCallback(async () => {
    if (!supabase) return;
    const { data } = await supabase.auth.getSession();
    if (data.session?.user) {
      await loadUserDetails(data.session.user.id);
    }
  }, [supabase, loadUserDetails]);

  const isPasswordRecovery = Boolean(
    session?.user && session.user.id === recoveryUserId,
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
      refreshUserDetails,
      isPasswordRecovery,
      clearPasswordRecovery,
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
      refreshUserDetails,
      isPasswordRecovery,
      clearPasswordRecovery,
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
