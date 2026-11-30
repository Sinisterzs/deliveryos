import { useState, type FormEvent } from 'react';
import { getSupabaseClient } from '@/lib/supabase';
import { formatDateTimeBR } from '@/lib/format';
import { useAuth, type MfaFactorSummary } from '@/features/auth/auth-context';
import {
  MFA_DEFAULT_NAME_PATTERN,
  MFA_NAMES_KEY,
  MFA_NAME_MAX_LENGTH,
  readFactorNames,
} from '@/features/auth/mfa-factors';

/** Renomeia autenticadores sem alterar os fatores: o nome fica no perfil do Auth. */
export function MfaFactorNames({
  inputClass,
  mutedClass,
}: {
  inputClass: string;
  mutedClass: string;
}) {
  const { user, mfaFactors } = useAuth();
  const factors = mfaFactors.filter((f) => f.status === 'verified');
  const names = readFactorNames(user?.user_metadata);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);

  if (factors.length === 0) return null;

  const save = async (factor: MfaFactorSummary, typed: string) => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    const name = typed.trim();
    if (MFA_DEFAULT_NAME_PATTERN.test(name)) {
      setMessage({ ok: false, text: 'Escolha um nome diferente de "Autenticador N".' });
      return;
    }
    const lower = name.toLocaleLowerCase('pt-BR');
    if (
      name &&
      factors.some(
        (f) => f.id !== factor.id && f.label.toLocaleLowerCase('pt-BR') === lower,
      )
    ) {
      setMessage({ ok: false, text: 'Já existe um autenticador com esse nome.' });
      return;
    }
    const next = { ...names };
    if (name) next[factor.id] = name;
    else delete next[factor.id];

    setBusy(true);
    setMessage(null);
    try {
      const { error } = await supabase.auth.updateUser({
        data: { [MFA_NAMES_KEY]: next },
      });
      setMessage(
        error
          ? { ok: false, text: 'Não foi possível salvar o nome. Tente novamente.' }
          : { ok: true, text: 'Nome salvo.' },
      );
    } catch {
      setMessage({ ok: false, text: 'Não foi possível salvar o nome. Tente novamente.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-5 space-y-3">
      {factors.map((factor) => (
        <form
          key={factor.id}
          onSubmit={(e: FormEvent<HTMLFormElement>) => {
            e.preventDefault();
            const typed = new FormData(e.currentTarget).get('name');
            void save(factor, String(typed ?? ''));
          }}
          className="flex flex-wrap items-end gap-3"
        >
          <label className="text-xs font-medium">
            Nome de {factor.label}
            <input
              name="name"
              type="text"
              maxLength={MFA_NAME_MAX_LENGTH}
              defaultValue={names[factor.id] ?? ''}
              placeholder={factor.label}
              className={`mt-1 block w-60 rounded-lg border px-3 py-2 text-sm ${inputClass}`}
            />
          </label>
          <button
            type="submit"
            disabled={busy}
            aria-label={`Salvar nome de ${factor.label}`}
            className="rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            Salvar nome
          </button>
          {factor.createdAt ? (
            <span className={`pb-2 text-xs ${mutedClass}`}>
              Adicionado em {formatDateTimeBR(factor.createdAt)}
            </span>
          ) : null}
        </form>
      ))}
      {message ? (
        <p
          role={message.ok ? 'status' : 'alert'}
          className={`text-xs ${message.ok ? 'text-emerald-500' : 'text-rose-500'}`}
        >
          {message.text}
        </p>
      ) : null}
    </div>
  );
}
