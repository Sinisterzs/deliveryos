import type { ReactNode } from 'react';
import { Link, Navigate, useLocation, useParams } from 'react-router-dom';
import { useAuth } from '@/features/auth/auth-context';
import { RequireSuperAdmin } from '@/features/auth/components/RequireSuperAdmin';
import type { TenantRole } from '@/types/domain';

interface RequireTenantRoleProps {
  allowedRoles?: TenantRole[];
  children: ReactNode;
}

export function RequireTenantRole({
  allowedRoles,
  children,
}: RequireTenantRoleProps) {
  const { slug = '' } = useParams<{ slug: string }>();
  const location = useLocation();
  const { user, profile, isLoading, hasTenantAccess } = useAuth();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0c0c0e] px-4 text-sm text-[#a1a1aa]">
        <div className="flex items-center gap-3">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#dc2626] border-t-transparent" />
          <span>Verificando permissões...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    const redirect = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?redirect=${redirect}`} replace />;
  }

  if (!hasTenantAccess(slug, allowedRoles)) {
    // SuperAdmin ainda sem MFA: eleva a sessão antes de abrir o estabelecimento.
    if (profile?.isSuperadmin) {
      return <RequireSuperAdmin>{children}</RequireSuperAdmin>;
    }

    return (
      <main className="flex min-h-screen items-center justify-center bg-[#0c0c0e] px-4">
        <section className="mx-auto max-w-md rounded-xl border border-[#2C2C2C] bg-[#1C1C1C] p-6 text-center">
          <h1 className="text-lg font-bold text-white">Acesso negado</h1>
          <p className="mt-2 text-sm text-[#A3A3A3]">
            Sua conta não possui permissão para administrar este estabelecimento.
          </p>
          <Link
            to="/login"
            className="mt-4 inline-block rounded-lg bg-[#dc2626] px-4 py-2 text-xs font-semibold text-white"
          >
            Entrar com outra conta
          </Link>
        </section>
      </main>
    );
  }

  return <>{children}</>;
}
