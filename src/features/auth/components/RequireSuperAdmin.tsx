import { useState, type FormEvent, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert, ShieldCheck } from 'lucide-react';
import { getSupabaseClient } from '@/lib/supabase';
import { useAuth } from '@/features/auth/auth-context';
import { MfaFactorSelect } from '@/features/auth/components/MfaFactorSelect';

const MFA_SETUP_PATH = '/superadmin/configuracoes';

export function RequireSuperAdmin({ children }: { children: ReactNode }) {
  const location = useLocation();
  const { user, profile, aal, mfaFactors, refreshMfaState, isLoading } =
    useAuth();
  const [code, setCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [mfaError, setMfaError] = useState<string | null>(null);
  const [factorId, setFactorId] = useState('');

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B1120] py-12 text-sm text-slate-400">
        Verificando permissões...
      </div>
    );
  }

  if (!user) {
    const redirect = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?redirect=${redirect}`} replace />;
  }

  if (!profile?.isSuperadmin) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#0B1120] px-4">
        <section className="mx-auto max-w-md rounded-xl border border-slate-800 bg-[#111827] p-6 text-center text-slate-100">
          <ShieldAlert className="mx-auto h-8 w-8 text-rose-500" />
          <h1 className="mt-3 text-lg font-bold">Acesso restrito</h1>
          <p className="mt-2 text-sm text-slate-400">
            Esta área é exclusiva para administradores da plataforma DeliveryOS.
          </p>
        </section>
      </main>
    );
  }

  const verifiedFactors = mfaFactors.filter((f) => f.status === 'verified');
  const verifiedFactor =
    verifiedFactors.find((f) => f.id === factorId) ?? verifiedFactors[0];

  if (verifiedFactor && aal !== 'aal2') {
    const handleVerifyMfa = async (e: FormEvent) => {
      e.preventDefault();
      setMfaError(null);
      const supabase = getSupabaseClient();
      if (!supabase) return;
      setVerifying(true);
      try {
        const { error } = await supabase.auth.mfa.challengeAndVerify({
          factorId: verifiedFactor.id,
          code: code.trim(),
        });
        if (error) {
          setMfaError('Código MFA inválido ou expirado. Tente novamente.');
        } else {
          setCode('');
          await refreshMfaState();
        }
      } finally {
        setVerifying(false);
      }
    };

    return (
      <main className="flex min-h-screen items-center justify-center bg-[#0B1120] px-4 text-slate-100">
        <form
          onSubmit={handleVerifyMfa}
          className="w-full max-w-sm rounded-xl border border-slate-800 bg-[#111827] p-6 shadow-xl"
        >
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-base font-bold">Verificação MFA (AAL2)</h1>
              <p className="text-xs text-slate-400">
                Informe o código de 6 dígitos do seu autenticador.
              </p>
            </div>
          </div>

          {mfaError ? (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-200"
            >
              {mfaError}
            </div>
          ) : null}

          <MfaFactorSelect
            factors={verifiedFactors}
            value={verifiedFactor.id}
            onChange={setFactorId}
            className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#0B1120] px-3 py-2.5 text-sm text-white focus:border-indigo-500 focus:outline-none"
          />

          <label className="mt-4 block text-xs font-medium text-slate-300">
            Código TOTP
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              placeholder="000000"
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#0B1120] px-3 py-2.5 text-center font-mono text-lg tracking-widest text-white focus:border-indigo-500 focus:outline-none"
              required
            />
          </label>

          <button
            type="submit"
            disabled={verifying || code.length < 6}
            className="mt-4 w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50"
          >
            {verifying ? 'Verificando...' : 'Confirmar acesso'}
          </button>
        </form>
      </main>
    );
  }

  // Sem fator cadastrado, a única tela útil é a que ativa o MFA.
  if (aal !== 'aal2' && location.pathname !== MFA_SETUP_PATH) {
    return <Navigate to={MFA_SETUP_PATH} replace />;
  }

  return <>{children}</>;
}
