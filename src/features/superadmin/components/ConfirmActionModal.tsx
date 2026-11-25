import { useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { useSuperAdminContext } from '@/features/superadmin/superadmin-context';

interface ConfirmActionModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
  requireReason?: boolean;
  reasonPlaceholder?: string;
  isSubmitting?: boolean;
  onCancel: () => void;
  onConfirm: (reason: string) => void | Promise<void>;
}

export function ConfirmActionModal({
  open,
  title,
  description,
  confirmLabel,
  danger = false,
  requireReason = false,
  reasonPlaceholder = 'Informe o motivo desta operação...',
  isSubmitting = false,
  onCancel,
  onConfirm,
}: ConfirmActionModalProps) {
  const { surfaceClass, mutedClass, inputClass } = useSuperAdminContext();
  const [reason, setReason] = useState('');

  if (!open) return null;

  const disabled =
    isSubmitting || (requireReason && reason.trim().length < 3);

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <div className={`w-full max-w-md rounded-xl border p-5 shadow-2xl ${surfaceClass}`}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                danger
                  ? 'bg-rose-500/15 text-rose-500'
                  : 'bg-indigo-500/15 text-indigo-400'
              }`}
            >
              <AlertTriangle className="h-5 w-5" />
            </span>
            <h2 className="text-base font-bold">{title}</h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Fechar confirmação"
            className="rounded p-1 hover:bg-black/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className={`mt-3 text-sm ${mutedClass}`}>{description}</p>

        {requireReason ? (
          <label className="mt-4 block text-xs font-medium">
            Motivo / Observação
            <textarea
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={reasonPlaceholder}
              className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm ${inputClass}`}
            />
          </label>
        ) : null}

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-inherit px-3.5 py-2 text-xs font-semibold hover:bg-black/10"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => void onConfirm(reason.trim())}
            className={`rounded-lg px-4 py-2 text-xs font-semibold text-white transition disabled:opacity-50 ${
              danger
                ? 'bg-rose-600 hover:bg-rose-500'
                : 'bg-indigo-600 hover:bg-indigo-500'
            }`}
          >
            {isSubmitting ? 'Processando...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
