import { useState, type FormEvent } from 'react';
import { getSupabaseClient } from '@/lib/supabase';
import { mapAuthError } from '@/features/auth/auth-errors';
import {
  AuthCard,
  authButtonClass,
  authInputClass,
} from '@/features/auth/components/AuthCard';

export function ForgotPasswordPage() {
  const supabase = getSupabaseClient();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setError(null);
    setSubmitting(true);
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(
        email.trim(),
        { redirectTo: `${window.location.origin}/redefinir-senha` },
      );
      if (resetError) {
        setError(mapAuthError(resetError));
        return;
      }
      setSent(true);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthCard title="Recuperar senha">
      {!supabase ? (
        <div className="mt-5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-200">
          Conexão com o banco de dados ainda não configurada neste ambiente.
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="mt-5 rounded-lg border border-[#E52535]/40 bg-[#E52535]/10 p-3 text-xs text-red-200"
        >
          {error}
        </div>
      ) : null}

      {sent ? (
        // Mensagem neutra: não revela se o e-mail tem conta.
        <p role="status" className="mt-6 text-sm text-[#E5E5E5]">
          Se existir uma conta para <strong>{email.trim()}</strong>, enviaremos um
          link para criar uma nova senha. Confira também a caixa de spam.
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <label className="block text-xs font-medium text-[#A3A3A3]">
            E-mail
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={authInputClass}
            />
          </label>
          <button
            type="submit"
            disabled={submitting || !supabase}
            className={authButtonClass}
          >
            {submitting ? 'Enviando...' : 'Enviar link de recuperação'}
          </button>
        </form>
      )}
    </AuthCard>
  );
}
