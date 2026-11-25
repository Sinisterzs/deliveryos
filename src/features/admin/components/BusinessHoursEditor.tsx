import { useEffect, useState } from 'react';
import { AlertTriangle, Check, Clock, Save } from 'lucide-react';
import {
  DAY_NAMES_PT,
  formatBusinessHoursSummary,
  isOvernightInterval,
  normalizeTimeHHMM,
  validateBusinessHours,
  type BusinessHourDraft,
} from '@/lib/business-hours';
import { getSupabaseClient } from '@/lib/supabase';
import type { Database } from '@/types/database';

type BusinessHourRow = Database['public']['Tables']['business_hours']['Row'];

interface BusinessHoursEditorProps {
  tenantId: string;
  hours: BusinessHourRow[];
  canManageCatalog: boolean;
  surfaceClass: string;
  mutedClass: string;
  inputClass: string;
  onSaved: () => Promise<void>;
}

function buildDefaultWeek(rows: BusinessHourRow[]): BusinessHourDraft[] {
  const byDay = new Map(rows.map((r) => [r.day_of_week, r]));
  return Array.from({ length: 7 }, (_, day) => {
    const found = byDay.get(day);
    return {
      day_of_week: day,
      opens_at: found ? normalizeTimeHHMM(found.opens_at) : '18:30',
      closes_at: found ? normalizeTimeHHMM(found.closes_at) : '23:30',
      is_closed: found ? found.is_closed : false,
    };
  });
}

export function BusinessHoursEditor({
  tenantId,
  hours,
  canManageCatalog,
  surfaceClass,
  mutedClass,
  inputClass,
  onSaved,
}: BusinessHoursEditorProps) {
  const supabase = getSupabaseClient();
  const [drafts, setDrafts] = useState<BusinessHourDraft[]>(() =>
    buildDefaultWeek(hours),
  );
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    setDrafts(buildDefaultWeek(hours));
    setDirty(false);
  }, [hours]);

  const updateDay = (day: number, patch: Partial<BusinessHourDraft>) => {
    setDrafts((prev) =>
      prev.map((item) =>
        item.day_of_week === day ? { ...item, ...patch } : item,
      ),
    );
    setDirty(true);
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const handleSave = async () => {
    if (!supabase || !canManageCatalog || saving) return;
    const errors = validateBusinessHours(drafts);
    if (errors.length > 0) {
      setErrorMsg(errors[0] ?? 'Horários inválidos.');
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const rpcRes = await supabase.rpc('admin_save_business_hours' as never, {
        p_tenant_id: tenantId,
        p_hours: drafts,
      } as never);

      if (rpcRes.error) {
        throw new Error(rpcRes.error.message);
      }

      await supabase
        .from('tenants')
        .update({ hours_display: formatBusinessHoursSummary(drafts) })
        .eq('id', tenantId);

      setDirty(false);
      setSuccessMsg('Horários de funcionamento salvos com sucesso.');
      await onSaved();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erro ao salvar horários.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className={`rounded-xl border p-4 text-xs ${surfaceClass}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-1.5 text-sm font-bold">
            <Clock className="h-4 w-4 text-[#dc2626]" />
            <span>Horários de Funcionamento (Horário de Brasília)</span>
          </h2>
          <p className={`mt-0.5 ${mutedClass}`}>
            Configure abertura, fechamento (inclusive após a meia-noite) e dias
            fechados.
          </p>
        </div>

        {canManageCatalog ? (
          <div className="flex items-center gap-3">
            {dirty ? (
              <span className="inline-flex items-center gap-1 text-amber-300">
                <AlertTriangle className="h-3.5 w-3.5" />
                Alterações não salvas
              </span>
            ) : null}
            <button
              type="button"
              disabled={saving || !dirty}
              onClick={() => void handleSave()}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#dc2626] px-3.5 py-1.5 font-semibold text-white transition hover:bg-[#b91c1c] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{saving ? 'Salvando...' : 'Salvar horários'}</span>
            </button>
          </div>
        ) : null}
      </div>

      {errorMsg ? (
        <div
          role="alert"
          className="mt-3 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-rose-200"
        >
          {errorMsg}
        </div>
      ) : null}

      {successMsg ? (
        <div className="mt-3 inline-flex w-full items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-emerald-300">
          <Check className="h-4 w-4" />
          <span>{successMsg}</span>
        </div>
      ) : null}

      <div className="mt-4 space-y-2">
        {drafts.map((d) => {
          const overnight =
            !d.is_closed && isOvernightInterval(d.opens_at, d.closes_at);
          return (
            <div
              key={d.day_of_week}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-inherit px-3 py-2.5"
            >
              <div className="flex min-w-[130px] items-center gap-2">
                <span className="font-bold">
                  {DAY_NAMES_PT[d.day_of_week] ?? d.day_of_week}
                </span>
                {overnight ? (
                  <span className="rounded bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-300">
                    Atravessa meia-noite
                  </span>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    disabled={!canManageCatalog}
                    checked={d.is_closed}
                    onChange={(e) =>
                      updateDay(d.day_of_week, { is_closed: e.target.checked })
                    }
                  />
                  <span>Fechado</span>
                </label>

                {!d.is_closed ? (
                  <>
                    <input
                      type="time"
                      aria-label={`Abertura ${DAY_NAMES_PT[d.day_of_week]}`}
                      disabled={!canManageCatalog}
                      value={d.opens_at}
                      onChange={(e) =>
                        updateDay(d.day_of_week, { opens_at: e.target.value })
                      }
                      className={`rounded border px-2 py-1 text-xs ${inputClass} disabled:opacity-60`}
                    />
                    <span className={mutedClass}>às</span>
                    <input
                      type="time"
                      aria-label={`Fechamento ${DAY_NAMES_PT[d.day_of_week]}`}
                      disabled={!canManageCatalog}
                      value={d.closes_at}
                      onChange={(e) =>
                        updateDay(d.day_of_week, { closes_at: e.target.value })
                      }
                      className={`rounded border px-2 py-1 text-xs ${inputClass} disabled:opacity-60`}
                    />
                  </>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
