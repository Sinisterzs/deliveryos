import { useState, type FormEvent } from 'react';
import { ShieldCheck } from 'lucide-react';
import { getSupabaseClient } from '@/lib/supabase';
import { useAuth } from '@/features/auth/auth-context';
import { MfaFactorNames } from '@/features/auth/components/MfaFactorNames';
import { useSuperAdminContext } from '@/features/superadmin/superadmin-context';

export function SuperAdminSettingsPage() {
  const supabase = getSupabaseClient();
  const { aal, mfaFactors, refreshMfaState } = useAuth();
  const { surfaceClass, mutedClass, inputClass } = useSuperAdminContext();

  const [enrollData, setEnrollData] = useState<{
    factorId: string;
    qrCode: string;
    secret: string;
  } | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleEnrollMfa = async () => {
    if (!supabase) return;
    setError(null);
    setBusy(true);
    try {
      const { data, error: enrollErr } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: `DeliveryOS-${Date.now()}`,
      });
      if (enrollErr || !data) {
        throw new Error(enrollErr?.message ?? 'Falha ao iniciar MFA');
      }
      setEnrollData({
        factorId: data.id,
        qrCode: data.totp.qr_code,
        secret: data.totp.secret,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao configurar MFA');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyEnroll = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase || !enrollData) return;
    setError(null);
    setBusy(true);
    try {
      const { error: verifyErr } = await supabase.auth.mfa.challengeAndVerify({
        factorId: enrollData.factorId,
        code: code.trim(),
      });
      if (verifyErr) {
        throw new Error(verifyErr.message);
      }
      setEnrollData(null);
      setCode('');
      setSuccess('MFA TOTP ativado e sessão elevada para AAL2.');
      await refreshMfaState();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Código inválido');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight">
          Configurações da Plataforma e MFA
        </h1>
        <p className={`text-xs ${mutedClass}`}>
          Autenticação multifator (TOTP) obrigatória no backend para operações
          privilegiadas.
        </p>
      </div>

      {error ? (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
          {error}
        </div>
      ) : null}

      {success ? (
        <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-200">
          {success}
        </div>
      ) : null}

      <div className={`rounded-xl border p-5 ${surfaceClass}`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-indigo-400" />
            <div>
              <h2 className="text-sm font-bold">
                Autenticação Multifator (TOTP)
              </h2>
              <p className={`text-xs ${mutedClass}`}>
                Nível atual da sessão: <strong>{aal ?? 'aal1'}</strong> ·
                Fatores verificados:{' '}
                {mfaFactors.filter((f) => f.status === 'verified').length}
              </p>
            </div>
          </div>

          {!enrollData ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleEnrollMfa()}
              className="rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
            >
              Ativar novo fator MFA
            </button>
          ) : null}
        </div>

        {enrollData ? (
          <form onSubmit={handleVerifyEnroll} className="mt-5 space-y-4">
            <p className={`text-xs ${mutedClass}`}>
              Escaneie o QR Code no seu aplicativo autenticador ou informe o
              segredo manual abaixo:
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <img
                src={enrollData.qrCode}
                alt="QR Code MFA"
                className="h-36 w-36 rounded-lg bg-white p-2"
              />
              <code className="rounded border border-inherit px-3 py-2 text-xs">
                {enrollData.secret}
              </code>
            </div>
            <div className="flex items-end gap-3">
              <label className="text-xs font-medium">
                Código de 6 dígitos
                <input
                  type="text"
                  maxLength={6}
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                  className={`mt-1 block w-40 rounded-lg border px-3 py-2 font-mono text-sm ${inputClass}`}
                />
              </label>
              <button
                type="submit"
                disabled={busy || code.length < 6}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white"
              >
                Confirmar e ativar
              </button>
            </div>
          </form>
        ) : null}

        <MfaFactorNames inputClass={inputClass} mutedClass={mutedClass} />
      </div>
    </div>
  );
}
