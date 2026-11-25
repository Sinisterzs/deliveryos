import { Link } from 'react-router-dom';
import { APP_NAME } from '@/config/constants';

export function DevEntryPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#0c0c0e] px-6 text-[#f8f5f0]">
      <div className="w-full max-w-lg rounded-xl border border-[#2a2a32] bg-[#16161a] p-6">
        <span className="rounded bg-[#202026] px-2.5 py-1 text-xs font-medium text-[#a1a1aa]">
          Fase 1 • Entrada de Desenvolvimento
        </span>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight">
          {APP_NAME}
        </h1>
        <p className="mt-2 text-sm text-[#a1a1aa]">
          Plataforma SaaS multi-tenant de delivery próprio. Selecione um dos
          ambientes estruturados abaixo:
        </p>

        <nav
          aria-label="Acessos de desenvolvimento"
          className="mt-6 flex flex-col gap-2.5 text-sm"
        >
          <Link
            to="/loja/campos-pizza"
            className="rounded-lg bg-[#dc2626] px-4 py-2.5 font-medium text-white transition hover:bg-[#b91c1c]"
          >
            Loja Demo — Campos Pizza (/loja/campos-pizza)
          </Link>
          <Link
            to="/admin/campos-pizza"
            className="rounded-lg border border-[#2a2a32] bg-[#202026] px-4 py-2.5 font-medium transition hover:border-[#dc2626]"
          >
            Painel Admin (/admin/campos-pizza)
          </Link>
          <Link
            to="/superadmin"
            className="rounded-lg border border-[#2a2a32] bg-[#202026] px-4 py-2.5 font-medium transition hover:border-[#dc2626]"
          >
            Painel SuperAdmin (/superadmin)
          </Link>
        </nav>
      </div>
    </main>
  );
}
