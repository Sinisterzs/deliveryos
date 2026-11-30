import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { getSupabaseClient } from '@/lib/supabase';
import { useAuth } from '@/features/auth/auth-context';
import { mapAuthError, NEW_PASSWORD_MIN_LENGTH } from '@/features/auth/auth-errors';
import { resolvePostLoginPath } from '@/features/auth/post-login';
import {
  AuthCard,
  authButtonClass,
  authInputClass,
  authLinkButtonClass,
} from '@/features/auth/components/AuthCard';
import { MfaFactorSelect } from '@/features/auth/components/MfaFactorSelect';

export function ResetPasswordPage() {
  const supabase = getSupabaseClient();
  const {
    user,
    profile,
    memberships,
    mfaFactors,
    isLoading,
    isPasswordRecovery,
    clearPasswordRecovery,
  } = useAuth();

  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [needsMfa, setNeedsMfa] = useState(false);
  const [mfaCode, setMfaCode] = useState('');
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [factorId, setFactorId] = useState('');
  const verifiedFactors = mfaFactors.filter((f) => f.status === 'verified');
  const totpFactor =
    verifiedFactors.find((f) => f.id === factorId) ?? verifiedFactors[0];

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setError(null);
    if (password !== confirmation) {
      setError('As senhas não conferem.');
      return;
    }
    setSubmitting(true);
    try {
      if (needsMfa && totpFactor) {
        const { error: mfaError } = await supabase.auth.mfa.challengeAndVerify({
          factorId: totpFactor.id,
          code: mfaCode.trim(),
        });
        if (mfaError) {
          setError(mapAuthError(mfaError));
          return;
        }
      }

      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        // Conta com verificação em duas etapas precisa subir para AAL2 antes.
        if (updateError.code === 'insufficient_aal' && totpFactor) {
          setNeedsMfa(true);
          setError('Informe o código do aplicativo autenticador para concluir.');
          return;
        }
        setError(mapAuthError(updateError));
        return;
      }

      // Encerra as demais sessões abertas com a senha antiga.
      await supabase.auth.signOut({ scope: 'others' });
      setDone(true);
      clearPasswordRecovery();
    } finally {
      setSubmitting(false);
    }
  };

  if (done) {
    return (
      <AuthCard title="Senha atualizada">
        <p role="status" className="mt-6 text-sm text-[#E5E5E5]">
          Sua nova senha já está valendo.
        </p>
        <Link
          to={resolvePostLoginPath({ redirectParam: null, profile, memberships })}
          className={`mt-4 ${authLinkButtonClass}`}
        >
          Ir para o painel
        </Link>
      </AuthCard>
    );
  }

  if (isLoading) {
    return (
      <AuthCard title="Redefinir senha">
        <p className="mt-6 text-sm text-[#A3A3A3]">Verificando link...</p>
      </AuthCard>
    );
  }

  if (!isPasswordRecovery) {
    return (
      <AuthCard title="Link inválido ou expirado">
        <p className="mt-6 text-sm text-[#A3A3A3]">
          Para redefinir a senha, abra o link mais recente enviado por e-mail ou
          solicite um novo.
        </p>
        <Link to="/recuperar-senha" className={`mt-4 ${authLinkButtonClass}`}>
          Solicitar novo link
        </Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Redefinir senha">
      <p className="mt-5 text-xs text-[#A3A3A3]">
        Conta: <strong className="text-white">{user?.email}</strong>
      </p>

      {error ? (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-[#E52535]/40 bg-[#E52535]/10 p-3 text-xs text-red-200"
        >
          {error}
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        <label className="block text-xs font-medium text-[#A3A3A3]">
          Nova senha (mínimo {NEW_PASSWORD_MIN_LENGTH} caracteres)
          <input
            type="password"
            required
            minLength={NEW_PASSWORD_MIN_LENGTH}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={authInputClass}
          />
        </label>
        <label className="block text-xs font-medium text-[#A3A3A3]">
          Repita a nova senha
          <input
            type="password"
            required
            minLength={NEW_PASSWORD_MIN_LENGTH}
            autoComplete="new-password"
            value={confirmation}
            onChange={(e) => setConfirmation(e.target.value)}
            className={authInputClass}
          />
        </label>
        {needsMfa && totpFactor ? (
          <MfaFactorSelect
            factors={verifiedFactors}
            value={totpFactor.id}
            onChange={setFactorId}
            className={authInputClass}
          />
        ) : null}
        {needsMfa ? (
          <label className="block text-xs font-medium text-[#A3A3A3]">
            Código de verificação (6 dígitos)
            <input
              type="text"
              required
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              value={mfaCode}
              onChange={(e) => setMfaCode(e.target.value)}
              className={authInputClass}
            />
          </label>
        ) : null}
        <button type="submit" disabled={submitting} className={authButtonClass}>
          {submitting ? 'Salvando...' : 'Salvar nova senha'}
        </button>
      </form>
    </AuthCard>
  );
}
