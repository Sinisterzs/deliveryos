import type { MfaFactorSummary } from '@/features/auth/auth-context';
import { formatDateTimeBR } from '@/lib/format';

/** Permite usar um fator reserva; some quando há um único autenticador. */
export function MfaFactorSelect({
  factors,
  value,
  onChange,
  className,
}: {
  factors: MfaFactorSummary[];
  value: string;
  onChange: (factorId: string) => void;
  className: string;
}) {
  if (factors.length < 2) return null;
  return (
    <label className="mt-4 block text-xs font-medium text-slate-300">
      Autenticador
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={className}
      >
        {factors.map((factor) => (
          <option key={factor.id} value={factor.id}>
            {factor.label}
            {factor.createdAt
              ? ` (adicionado em ${formatDateTimeBR(factor.createdAt)})`
              : ''}
          </option>
        ))}
      </select>
    </label>
  );
}
