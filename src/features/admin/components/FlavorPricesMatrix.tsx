import { useEffect, useState } from 'react';
import { AlertTriangle, Check, Save } from 'lucide-react';
import {
  formatCentsToReaisInput,
  parseReaisToCents,
  validateFlavorPriceCell,
} from '@/lib/menu-validation';
import { getSupabaseClient } from '@/lib/supabase';
import type { Database } from '@/types/database';

type FlavorRow = Database['public']['Tables']['pizza_flavors']['Row'];
type SizeRow = Database['public']['Tables']['pizza_sizes']['Row'];
type FlavorPriceRow = Database['public']['Tables']['flavor_prices']['Row'];

interface CellState {
  priceText: string;
  isAvailable: boolean;
}

interface FlavorPricesMatrixProps {
  tenantId: string;
  flavors: FlavorRow[];
  sizes: SizeRow[];
  flavorPrices: FlavorPriceRow[];
  canManageCatalog: boolean;
  surfaceClass: string;
  mutedClass: string;
  inputClass: string;
  onSaved: () => Promise<void>;
}

function cellKey(flavorId: string, sizeId: string) {
  return `${flavorId}::${sizeId}`;
}

export function FlavorPricesMatrix({
  tenantId,
  flavors,
  sizes,
  flavorPrices,
  canManageCatalog,
  surfaceClass,
  mutedClass,
  inputClass,
  onSaved,
}: FlavorPricesMatrixProps) {
  const supabase = getSupabaseClient();
  const [cells, setCells] = useState<Record<string, CellState>>({});
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    const initial: Record<string, CellState> = {};
    const existingMap = new Map(
      flavorPrices.map((fp) => [cellKey(fp.flavor_id, fp.size_id), fp]),
    );
    for (const f of flavors) {
      for (const s of sizes) {
        const key = cellKey(f.id, s.id);
        const found = existingMap.get(key);
        initial[key] = {
          priceText: formatCentsToReaisInput(
            found ? found.price_cents : s.starting_price_cents,
          ),
          isAvailable: found ? found.is_available : true,
        };
      }
    }
    setCells(initial);
    setDirty(false);
  }, [flavors, sizes, flavorPrices]);

  const updateCell = (
    flavorId: string,
    sizeId: string,
    patch: Partial<CellState>,
  ) => {
    const key = cellKey(flavorId, sizeId);
    setCells((prev) => ({
      ...prev,
      [key]: {
        priceText: prev[key]?.priceText ?? '0,00',
        isAvailable: prev[key]?.isAvailable ?? true,
        ...patch,
      },
    }));
    setDirty(true);
    setSuccessMsg(null);
    setErrorMsg(null);
  };

  const handleSaveAll = async () => {
    if (!supabase || !canManageCatalog || saving) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    const entries: Array<{
      flavor_id: string;
      size_id: string;
      price_cents: number;
      is_available: boolean;
    }> = [];

    for (const f of flavors) {
      for (const s of sizes) {
        const key = cellKey(f.id, s.id);
        const cell = cells[key];
        const cents = parseReaisToCents(cell?.priceText ?? '');
        const err = validateFlavorPriceCell({
          priceCents: cents,
          isAvailable: cell?.isAvailable ?? true,
        });
        if (err || cents === null) {
          setErrorMsg(`${f.name} (${s.name}): ${err ?? 'Preço inválido.'}`);
          return;
        }
        entries.push({
          flavor_id: f.id,
          size_id: s.id,
          price_cents: cents,
          is_available: cell?.isAvailable ?? true,
        });
      }
    }

    setSaving(true);
    try {
      const rpcRes = await supabase.rpc('admin_upsert_flavor_prices' as never, {
        p_tenant_id: tenantId,
        p_entries: entries,
      } as never);

      if (rpcRes.error) {
        throw new Error(rpcRes.error.message);
      }

      setDirty(false);
      setSuccessMsg('Matriz de preços salva com sucesso.');
      await onSaved();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erro ao salvar matriz de preços.',
      );
    } finally {
      setSaving(false);
    }
  };

  if (flavors.length === 0 || sizes.length === 0) {
    return (
      <div className={`rounded-xl border p-6 text-xs ${surfaceClass}`}>
        <p className={mutedClass}>
          Cadastre pelo menos 1 sabor e 1 tamanho para configurar a matriz de
          preços.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold">Matriz de Preços (Sabor × Tamanho)</h2>
          <p className={`text-xs ${mutedClass}`}>
            Informe os valores em reais (ex: 55,00) e pause combinações
            indisponíveis.
          </p>
        </div>

        {canManageCatalog ? (
          <div className="flex items-center gap-3">
            {dirty ? (
              <span className="inline-flex items-center gap-1 text-xs text-amber-300">
                <AlertTriangle className="h-3.5 w-3.5" />
                Alterações não salvas
              </span>
            ) : null}
            <button
              type="button"
              disabled={saving || !dirty}
              onClick={() => void handleSaveAll()}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#dc2626] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#b91c1c] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{saving ? 'Salvando...' : 'Salvar matriz'}</span>
            </button>
          </div>
        ) : null}
      </div>

      {errorMsg ? (
        <div
          role="alert"
          className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200"
        >
          {errorMsg}
        </div>
      ) : null}

      {successMsg ? (
        <div className="inline-flex w-full items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-300">
          <Check className="h-4 w-4" />
          <span>{successMsg}</span>
        </div>
      ) : null}

      <div className={`overflow-x-auto rounded-xl border ${surfaceClass}`}>
        <table className="w-full min-w-[640px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-inherit">
              <th className="p-3 font-bold">Sabor</th>
              {sizes.map((s) => (
                <th key={s.id} className="p-3 font-bold">
                  <div>{s.name}</div>
                  <div className={`font-normal ${mutedClass}`}>
                    {s.diameter_cm} cm • {s.slices} fatias
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {flavors.map((f) => (
              <tr key={f.id} className="border-b border-inherit last:border-b-0">
                <td className="p-3 align-top">
                  <div className="font-bold">{f.name}</div>
                  <div className={mutedClass}>
                    {f.flavor_type === 'sweet' ? 'Doce' : 'Salgada'}
                    {!f.is_available ? ' • Sabor pausado' : ''}
                  </div>
                </td>
                {sizes.map((s) => {
                  const key = cellKey(f.id, s.id);
                  const cell = cells[key] ?? {
                    priceText: '0,00',
                    isAvailable: true,
                  };
                  return (
                    <td key={s.id} className="p-2.5 align-top">
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-1">
                          <span className={mutedClass}>R$</span>
                          <input
                            type="text"
                            aria-label={`Preço ${f.name} ${s.name}`}
                            disabled={!canManageCatalog}
                            value={cell.priceText}
                            onChange={(e) =>
                              updateCell(f.id, s.id, {
                                priceText: e.target.value,
                              })
                            }
                            className={`w-20 rounded border px-2 py-1 text-xs tabular-nums ${inputClass} disabled:opacity-60`}
                          />
                        </div>
                        <button
                          type="button"
                          disabled={!canManageCatalog}
                          onClick={() =>
                            updateCell(f.id, s.id, {
                              isAvailable: !cell.isAvailable,
                            })
                          }
                          className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                            cell.isAvailable
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-zinc-700 text-zinc-300'
                          } disabled:opacity-60`}
                        >
                          {cell.isAvailable ? 'Disponível' : 'Indisponível'}
                        </button>
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
