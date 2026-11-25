import { Link, Navigate } from 'react-router-dom';
import { Building2, LogOut, Store } from 'lucide-react';
import { useAuth } from '@/features/auth/auth-context';

const ROLE_LABELS: Record<string, string> = {
  owner: 'Proprietário',
  manager: 'Administrador',
  staff: 'Operador',
};

export function AdminEntryPage() {
  const { user, profile, memberships, isLoading, signOut } = useAuth();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0c0c0e] px-4 text-sm text-[#a1a1aa]">
        <div className="flex items-center gap-3">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#dc2626] border-t-transparent" />
          <span>Carregando seu painel...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login?redirect=%2Fadmin" replace />;
  }

  if (memberships.length === 1 && memberships[0]) {
    return <Navigate to={`/admin/${memberships[0].tenantSlug}`} replace />;
  }

  if (memberships.length === 0 && profile?.isSuperadmin) {
    return <Navigate to="/superadmin" replace />;
  }

  if (memberships.length === 0) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#0c0c0e] px-4 text-[#f8f5f0]">
        <section className="mx-auto w-full max-w-md rounded-xl border border-[#2a2a32] bg-[#16161a] p-6 text-center">
          <Store className="mx-auto h-8 w-8 text-[#dc2626]" />
          <h1 className="mt-3 text-lg font-bold text-white">
            Nenhum estabelecimento vinculado
          </h1>
          <p className="mt-2 text-sm text-[#a1a1aa]">
            Sua conta ainda não possui vínculo ativo com nenhum estabelecimento.
            Solicite um convite ao proprietário da loja.
          </p>
          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            <Link
              to="/"
              className="inline-flex min-h-[40px] items-center justify-center rounded-lg bg-[#dc2626] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#b91c1c]"
            >
              Voltar à página inicial
            </Link>
            <button
              type="button"
              onClick={() => void signOut()}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-[#2a2a32] bg-[#202026] px-4 py-2 text-xs font-semibold text-white transition hover:border-[#dc2626]"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sair da conta
            </button>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#0c0c0e] px-4 py-12 text-[#f8f5f0]">
      <section className="w-full max-w-lg rounded-xl border border-[#2a2a32] bg-[#16161a] p-6">
        <div className="flex items-center gap-2.5">
          <Building2 className="h-5 w-5 text-[#dc2626]" />
          <h1 className="text-lg font-bold text-white">
            Selecione o estabelecimento
          </h1>
        </div>
        <p className="mt-1.5 text-sm text-[#a1a1aa]">
          Sua conta possui acesso a mais de um estabelecimento. Escolha qual
          painel deseja abrir:
        </p>

        <div className="mt-5 space-y-2.5">
          {memberships.map((m) => (
            <Link
              key={m.tenantId}
              to={`/admin/${m.tenantSlug}`}
              className="flex items-center justify-between rounded-lg border border-[#2a2a32] bg-[#0c0c0e] px-4 py-3 transition hover:border-[#dc2626]"
            >
              <div>
                <p className="text-sm font-semibold text-white">
                  {m.tenantName || m.tenantSlug}
                </p>
                <p className="text-xs text-[#a1a1aa]">/{m.tenantSlug}</p>
              </div>
              <span className="rounded-full border border-[#2a2a32] bg-[#16161a] px-2.5 py-0.5 text-xs text-[#f8f5f0]">
                {ROLE_LABELS[m.role] ?? m.role}
              </span>
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}
