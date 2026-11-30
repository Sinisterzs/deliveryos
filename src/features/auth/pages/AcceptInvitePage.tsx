import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CheckCircle2, KeyRound, ShieldCheck } from 'lucide-react';
import { getSupabaseClient } from '@/lib/supabase';
import { useAuth } from '@/features/auth/auth-context';
import { APP_NAME } from '@/config/constants';
import { formatDateTimeBR } from '@/lib/format';
import {
  buildInviteUrl,
  mapTeamRpcError,
  TEAM_ROLE_LABELS,
} from '@/features/admin/lib/team-helpers';
import { mapAuthError, NEW_PASSWORD_MIN_LENGTH } from '@/features/auth/auth-errors';
import type { TenantRole } from '@/types/domain';

interface InvitePreview {
  valid: boolean;
  reason?: string;
  tenant_name?: string;
  tenant_slug?: string;
  role?: string;
  masked_email?: string;
  expires_at?: string;
}

export function AcceptInvitePage() {
  const { token = '' } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const { user, signInWithPassword, signOut, refreshUserDetails } = useAuth();
  const supabase = getSupabaseClient();

  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<'signup' | 'login'>('signup');
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmationSentTo, setConfirmationSentTo] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!supabase || !token) {
        setLoading(false);
        return;
      }
      const { data } = await supabase.rpc('get_invite_preview', {
        p_invite_token: token,
      });
      if (active) {
        setPreview((data as unknown as InvitePreview) ?? { valid: false });
        setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [supabase, token]);

  const handleAcceptAuthenticated = async () => {
    if (!supabase) return;
    setError(null);
    setSubmitting(true);
    try {
      const { data, error: rpcErr } = await supabase.rpc(
        'accept_tenant_invite',
        { p_invite_token: token },
      );
      if (rpcErr) {
        throw new Error(rpcErr.message);
      }
      const res = data as unknown as { tenant_slug?: string };
      await refreshUserDetails();
      navigate(`/admin/${res.tenant_slug ?? preview?.tenant_slug ?? ''}`, {
        replace: true,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? mapTeamRpcError(err.message)
          : 'Não foi possível aceitar o convite.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitCredentials = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'signup') {
        const { data: signUpData, error: signUpErr } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { full_name: fullName.trim() },
            // O link de confirmação precisa voltar para este mesmo convite.
            emailRedirectTo: buildInviteUrl(window.location.origin, token),
          },
        });
        if (signUpErr) {
          throw new Error(mapAuthError(signUpErr, signUpErr.message));
        }
        // Sem sessão: o e-mail ainda precisa ser confirmado antes do aceite.
        if (!signUpData.session) {
          setConfirmationSentTo(email.trim());
          setMode('login');
          setPassword('');
          return;
        }
      } else {
        await signInWithPassword(email.trim(), password);
      }

      const { data, error: rpcErr } = await supabase.rpc(
        'accept_tenant_invite',
        { p_invite_token: token },
      );
      if (rpcErr) {
        throw new Error(rpcErr.message);
      }
      const res = data as unknown as { tenant_slug?: string };
      await refreshUserDetails();
      navigate(`/admin/${res.tenant_slug ?? preview?.tenant_slug ?? ''}`, {
        replace: true,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? mapTeamRpcError(err.message)
          : 'Falha ao concluir cadastro.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#0B1120] text-sm text-slate-400">
        Validando convite...
      </main>
    );
  }

  if (!preview?.valid) {
    const reasonText =
      preview?.reason === 'EXPIRED'
        ? 'Este convite expirou. Solicite um novo link ao proprietário do estabelecimento.'
        : preview?.reason === 'REVOKED'
          ? 'Este convite foi revogado pelo estabelecimento.'
          : preview?.reason === 'ACCEPTED'
            ? 'Este convite já foi utilizado anteriormente.'
            : 'Solicite um novo convite ao administrador do estabelecimento.';

    return (
      <main className="flex min-h-screen items-center justify-center bg-[#0B1120] px-4 text-slate-100">
        <div className="w-full max-w-md rounded-xl border border-slate-800 bg-[#111827] p-6 text-center">
          <h1 className="text-lg font-bold">Convite inválido ou expirado</h1>
          <p className="mt-2 text-sm text-slate-400">{reasonText}</p>
          <Link
            to="/login"
            className="mt-5 inline-block rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white"
          >
            Ir para login
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#0B1120] px-4 text-slate-100">
      <div className="w-full max-w-md rounded-xl border border-slate-800 bg-[#111827] p-6 sm:p-8">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <KeyRound className="h-4 w-4" />
          </span>
          <div>
            <h1 className="text-lg font-bold">Convite para {preview.tenant_name}</h1>
            <p className="text-xs text-slate-400">
              {APP_NAME} · Cargo:{' '}
              {TEAM_ROLE_LABELS[(preview.role as TenantRole) ?? 'staff'] ??
                preview.role}{' '}
              ({preview.masked_email})
            </p>
            {preview.expires_at ? (
              <p className="mt-0.5 text-[11px] text-slate-500">
                Válido até {formatDateTimeBR(preview.expires_at)}
              </p>
            ) : null}
          </div>
        </div>

        {error ? (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200"
          >
            {error}
          </div>
        ) : null}

        {confirmationSentTo && !user ? (
          <div
            role="status"
            className="mt-4 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-100"
          >
            Verifique o e-mail <strong>{confirmationSentTo}</strong> e abra o link
            de confirmação: você voltará a este convite para aceitá-lo. Se a
            mensagem não chegar, este e-mail pode já ter conta; use "Já tenho
            conta" ou recupere a senha.
          </div>
        ) : null}

        {user ? (
          <div className="mt-6 space-y-4">
            <p className="text-sm text-slate-300">
              Você está autenticado como <strong>{user.email}</strong>. Clique
              abaixo para confirmar seu vínculo administrativo.
            </p>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleAcceptAuthenticated()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>{submitting ? 'Confirmando...' : 'Aceitar convite'}</span>
            </button>
            <button
              type="button"
              onClick={() => void signOut()}
              className="w-full rounded-lg border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-300 hover:text-white"
            >
              Entrar com outra conta
            </button>
          </div>
        ) : (
          <>
            <div className="mt-5 flex gap-2 rounded-lg bg-[#0B1120] p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setMode('signup')}
                className={`flex-1 rounded-md py-2 ${
                  mode === 'signup' ? 'bg-indigo-600 text-white' : 'text-slate-400'
                }`}
              >
                Criar senha
              </button>
              <button
                type="button"
                onClick={() => setMode('login')}
                className={`flex-1 rounded-md py-2 ${
                  mode === 'login' ? 'bg-indigo-600 text-white' : 'text-slate-400'
                }`}
              >
                Já tenho conta
              </button>
            </div>

            <form onSubmit={handleSubmitCredentials} className="mt-4 space-y-3">
              {mode === 'signup' ? (
                <label className="block text-xs font-medium text-slate-300">
                  Nome completo
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0B1120] px-3 py-2 text-sm text-white"
                  />
                </label>
              ) : null}

              <label className="block text-xs font-medium text-slate-300">
                E-mail do convite
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="seu@email.com"
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0B1120] px-3 py-2 text-sm text-white"
                />
              </label>

              <label className="block text-xs font-medium text-slate-300">
                {mode === 'signup'
                  ? `Senha (mínimo ${NEW_PASSWORD_MIN_LENGTH} caracteres)`
                  : 'Senha'}
                <input
                  type="password"
                  required
                  minLength={mode === 'signup' ? NEW_PASSWORD_MIN_LENGTH : 6}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0B1120] px-3 py-2 text-sm text-white"
                />
              </label>

              {mode === 'login' ? (
                <div className="text-right text-xs">
                  <Link to="/recuperar-senha" className="text-slate-400 hover:text-white">
                    Esqueci minha senha
                  </Link>
                </div>
              ) : null}

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                {submitting
                  ? 'Processando...'
                  : mode === 'signup'
                    ? 'Criar conta e acessar painel'
                    : 'Entrar e aceitar convite'}
              </button>
            </form>
          </>
        )}

        <div className="mt-6 flex items-center justify-between border-t border-slate-800 pt-4 text-xs text-slate-400">
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="h-3.5 w-3.5 text-indigo-400" />
            Convite de uso único
          </span>
          <Link to="/login" className="hover:text-white">
            Ir para login
          </Link>
        </div>
      </div>
    </main>
  );
}
