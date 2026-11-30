import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Lock, ShieldCheck } from 'lucide-react';
import { APP_NAME } from '@/config/constants';

export const authInputClass =
  'mt-1 min-h-[42px] w-full rounded-lg border border-[#2C2C2C] bg-[#121212] px-3 text-sm text-white focus:border-[#E52535] focus:outline-none';

export const authButtonClass =
  'min-h-[44px] w-full rounded-lg bg-[#E52535] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#C81E2D] disabled:cursor-not-allowed disabled:opacity-50';

export const authLinkButtonClass = `${authButtonClass} inline-flex items-center justify-center`;

/** Moldura das telas de acesso, com o mesmo visual da tela de login. */
export function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#121212] px-4 text-white">
      <div className="w-full max-w-md rounded-xl border border-[#2C2C2C] bg-[#1C1C1C] p-6 sm:p-8">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#E52535] text-white">
            <Lock className="h-4 w-4" />
          </span>
          <div>
            <h1 className="text-lg font-bold tracking-tight">{title}</h1>
            <p className="text-xs text-[#A3A3A3]">{APP_NAME}</p>
          </div>
        </div>

        {children}

        <div className="mt-6 flex items-center justify-between border-t border-[#2C2C2C] pt-4 text-xs text-[#A3A3A3]">
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="h-3.5 w-3.5 text-[#E52535]" />
            Acesso seguro
          </span>
          <Link to="/login" className="hover:text-white">
            Voltar ao login
          </Link>
        </div>
      </div>
    </main>
  );
}
