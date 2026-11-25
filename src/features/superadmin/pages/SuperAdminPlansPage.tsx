import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Layers, Plus } from 'lucide-react';
import { getSupabaseClient } from '@/lib/supabase';
import { useSuperAdminContext } from '@/features/superadmin/superadmin-context';
import type { Database } from '@/types/database';

type PlanRow = Database['public']['Tables']['plans']['Row'];

export function SuperAdminPlansPage() {
  const supabase = getSupabaseClient();
  const queryClient = useQueryClient();
  const { surfaceClass, mutedClass, inputClass } = useSuperAdminContext();

  const [editing, setEditing] = useState<Partial<PlanRow> | null>(null);
  const [monthlyReais, setMonthlyReais] = useState('197.00');
  const [setupReais, setSetupReais] = useState('497.00');

  const plansQuery = useQuery({
    queryKey: ['superadmin-all-plans'],
    enabled: Boolean(supabase),
    queryFn: async () => {
      if (!supabase) return [];
      const { data, error } = await supabase
        .from('plans')
        .select('*')
        .order('sort_order');
      if (error) throw new Error(error.message);
      return data ?? [];
    },
  });

  const templatesQuery = useQuery({
    queryKey: ['superadmin-all-templates'],
    enabled: Boolean(supabase),
    queryFn: async () => {
      if (!supabase) return [];
      const { data, error } = await supabase
        .from('menu_templates')
        .select('*')
        .order('name');
      if (error) throw new Error(error.message);
      return data ?? [];
    },
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!supabase || !editing) return;
      const payload = {
        slug: (editing.slug ?? '').trim().toLowerCase(),
        name: (editing.name ?? '').trim(),
        description: editing.description ?? '',
        monthly_price_cents: Math.round(Number(monthlyReais || 0) * 100),
        setup_fee_cents: Math.round(Number(setupReais || 0) * 100),
        is_active: editing.is_active ?? true,
      };
      if (editing.id) {
        const { error } = await supabase
          .from('plans')
          .update(payload)
          .eq('id', editing.id);
        if (error) throw new Error(error.message);
      } else {
        const { error } = await supabase.from('plans').insert(payload);
        if (error) throw new Error(error.message);
      }
    },
    onSuccess: () => {
      setEditing(null);
      void queryClient.invalidateQueries({ queryKey: ['superadmin-all-plans'] });
      void queryClient.invalidateQueries({ queryKey: ['superadmin-plans'] });
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">
            Planos Comerciais e Modelos
          </h1>
          <p className={`text-xs ${mutedClass}`}>
            Alterações de preço em planos não modificam contratos existentes.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditing({ name: '', slug: '', description: '', is_active: true });
            setMonthlyReais('197.00');
            setSetupReais('497.00');
          }}
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
        >
          <Plus className="h-4 w-4" />
          <span>Novo plano</span>
        </button>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {(plansQuery.data ?? []).map((plan) => (
          <div key={plan.id} className={`rounded-xl border p-5 ${surfaceClass}`}>
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-base font-bold">{plan.name}</h2>
                <p className={`text-xs ${mutedClass}`}>{plan.description}</p>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  plan.is_active
                    ? 'bg-emerald-500/15 text-emerald-300'
                    : 'bg-slate-500/20 text-slate-300'
                }`}
              >
                {plan.is_active ? 'Ativo' : 'Inativo'}
              </span>
            </div>
            <p className="mt-4 text-lg font-bold">
              R$ {(plan.monthly_price_cents / 100).toFixed(2)}/mês
            </p>
            <p className={`text-xs ${mutedClass}`}>
              Implantação: R$ {(plan.setup_fee_cents / 100).toFixed(2)}
            </p>
            <button
              type="button"
              onClick={() => {
                setEditing(plan);
                setMonthlyReais((plan.monthly_price_cents / 100).toFixed(2));
                setSetupReais((plan.setup_fee_cents / 100).toFixed(2));
              }}
              className="mt-4 rounded-lg border border-inherit px-3 py-1.5 text-xs font-semibold hover:border-indigo-500"
            >
              Editar plano
            </button>
          </div>
        ))}
      </div>

      <div className={`rounded-xl border p-5 ${surfaceClass}`}>
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-indigo-400" />
          <h2 className="text-sm font-bold">
            Modelos Reutilizáveis de Cardápio
          </h2>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(templatesQuery.data ?? []).map((tpl) => (
            <div key={tpl.id} className="rounded-lg border border-inherit p-3">
              <p className="text-xs font-bold">{tpl.name}</p>
              <p className={`mt-1 text-[11px] ${mutedClass}`}>
                {tpl.description}
              </p>
            </div>
          ))}
        </div>
      </div>

      {editing ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className={`w-full max-w-md rounded-xl border p-5 ${surfaceClass}`}>
            <h2 className="text-base font-bold">
              {editing.id ? 'Editar plano' : 'Novo plano'}
            </h2>
            <div className="mt-4 space-y-3 text-xs">
              <label className="block font-medium">
                Nome
                <input
                  type="text"
                  value={editing.name ?? ''}
                  onChange={(e) =>
                    setEditing({ ...editing, name: e.target.value })
                  }
                  className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm ${inputClass}`}
                />
              </label>
              <label className="block font-medium">
                Slug
                <input
                  type="text"
                  value={editing.slug ?? ''}
                  onChange={(e) =>
                    setEditing({ ...editing, slug: e.target.value })
                  }
                  className={`mt-1 w-full rounded-lg border px-3 py-2 font-mono text-sm ${inputClass}`}
                />
              </label>
              <label className="block font-medium">
                Descrição
                <input
                  type="text"
                  value={editing.description ?? ''}
                  onChange={(e) =>
                    setEditing({ ...editing, description: e.target.value })
                  }
                  className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm ${inputClass}`}
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block font-medium">
                  Mensalidade (R$)
                  <input
                    type="number"
                    step="0.01"
                    value={monthlyReais}
                    onChange={(e) => setMonthlyReais(e.target.value)}
                    className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm ${inputClass}`}
                  />
                </label>
                <label className="block font-medium">
                  Implantação (R$)
                  <input
                    type="number"
                    step="0.01"
                    value={setupReais}
                    onChange={(e) => setSetupReais(e.target.value)}
                    className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm ${inputClass}`}
                  />
                </label>
              </div>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={editing.is_active ?? true}
                  onChange={(e) =>
                    setEditing({ ...editing, is_active: e.target.checked })
                  }
                />
                <span>Plano ativo</span>
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg border border-inherit px-3.5 py-2 font-semibold"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={saveMutation.isPending}
                onClick={() => void saveMutation.mutateAsync()}
                className="rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white"
              >
                Salvar
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
