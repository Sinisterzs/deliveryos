import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Edit3 } from 'lucide-react';
import { getSupabaseClient } from '@/lib/supabase';
import { useSuperAdminContext } from '@/features/superadmin/superadmin-context';
import { buildSubscriptionsCsv } from '@/features/superadmin/lib/superadmin-analytics';
import type { Database, SubscriptionStatusDb } from '@/types/database';

type SubRow = Database['public']['Tables']['subscriptions']['Row'];
type TenantRow = Database['public']['Tables']['tenants']['Row'];

interface SubWithTenant extends SubRow {
  tenant: Pick<TenantRow, 'id' | 'name' | 'slug'> | null;
}

export function SuperAdminSubscriptionsPage() {
  const supabase = getSupabaseClient();
  const queryClient = useQueryClient();
  const { surfaceClass, mutedClass, inputClass } = useSuperAdminContext();

  const [statusFilter, setStatusFilter] = useState<'all' | SubscriptionStatusDb>('all');
  const [editing, setEditing] = useState<SubWithTenant | null>(null);
  const [nextStatus, setNextStatus] = useState<SubscriptionStatusDb>('active');
  const [nextMonthly, setNextMonthly] = useState('197.00');
  const [nextDiscount, setNextDiscount] = useState('0.00');
  const [nextPeriodEnd, setNextPeriodEnd] = useState('');

  const subsQuery = useQuery({
    queryKey: ['superadmin-subscriptions'],
    enabled: Boolean(supabase),
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase não configurado');
      const [subsRes, tenantsRes] = await Promise.all([
        supabase
          .from('subscriptions')
          .select('*')
          .order('current_period_end', { ascending: true }),
        supabase.from('tenants').select('id, name, slug'),
      ]);
      if (subsRes.error) throw new Error(subsRes.error.message);
      const tMap = new Map((tenantsRes.data ?? []).map((t) => [t.id, t]));
      return (subsRes.data ?? []).map((s) => ({
        ...s,
        tenant: tMap.get(s.tenant_id) ?? null,
      })) as SubWithTenant[];
    },
  });

  const updateMutation = useMutation({
    mutationFn: async () => {
      if (!supabase || !editing) return;
      const { error } = await supabase.rpc('superadmin_update_subscription', {
        p_tenant_id: editing.tenant_id,
        p_payload: {
          status: nextStatus,
          monthly_price_cents: Math.round(Number(nextMonthly || 0) * 100),
          discount_cents: Math.round(Number(nextDiscount || 0) * 100),
          current_period_end: nextPeriodEnd
            ? new Date(`${nextPeriodEnd}T23:59:59Z`).toISOString()
            : undefined,
        },
      });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      setEditing(null);
      void queryClient.invalidateQueries({ queryKey: ['superadmin-subscriptions'] });
      void queryClient.invalidateQueries({ queryKey: ['superadmin-metrics'] });
    },
  });

  const filtered = useMemo(() => {
    const list = subsQuery.data ?? [];
    if (statusFilter === 'all') return list;
    return list.filter((s) => s.status === statusFilter);
  }, [subsQuery.data, statusFilter]);

  const handleExportCsv = () => {
    const csv = buildSubscriptionsCsv(
      filtered.map((s) => ({
        tenantName: s.tenant?.name ?? s.tenant_id,
        tenantSlug: s.tenant?.slug ?? '',
        planName: s.plan_name,
        status: s.status,
        monthlyPriceCents: s.monthly_price_cents,
        discountCents: s.discount_cents,
        currentPeriodEnd: s.current_period_end,
      })),
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'assinaturas-deliveryos.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Assinaturas</h1>
          <p className={`text-xs ${mutedClass}`}>
            Controle manual de contratos, vencimentos, descontos e renovações.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-1.5 rounded-lg border border-inherit px-3.5 py-2 text-xs font-semibold hover:border-indigo-500"
        >
          <Download className="h-4 w-4" />
          <span>Exportar CSV</span>
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5 text-xs">
        {(
          [
            ['all', 'Todas'],
            ['trial', 'Em demonstração'],
            ['active', 'Ativas'],
            ['pending', 'Pendentes'],
            ['past_due', 'Vencidas'],
            ['suspended', 'Suspensas'],
            ['cancelled', 'Canceladas'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setStatusFilter(key)}
            className={`rounded-lg border px-3 py-1.5 font-medium ${
              statusFilter === key
                ? 'border-indigo-500 bg-indigo-600 text-white'
                : 'border-inherit'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {filtered.map((s) => (
          <div
            key={s.id}
            className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 ${surfaceClass}`}
          >
            <div>
              <p className="text-sm font-bold">
                {s.tenant?.name ?? s.tenant_id}{' '}
                <span className={`font-mono text-xs font-normal ${mutedClass}`}>
                  /{s.tenant?.slug}
                </span>
              </p>
              <p className={`mt-1 text-xs ${mutedClass}`}>
                Plano: {s.plan_name} · Mensalidade: R${' '}
                {(s.monthly_price_cents / 100).toFixed(2)} · Desconto: R${' '}
                {(s.discount_cents / 100).toFixed(2)} · Vencimento:{' '}
                {new Date(s.current_period_end).toLocaleDateString('pt-BR')}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <span className="rounded-full bg-indigo-500/15 px-2.5 py-1 text-xs font-semibold text-indigo-300">
                {s.status}
              </span>
              <button
                type="button"
                onClick={() => {
                  setEditing(s);
                  setNextStatus(s.status);
                  setNextMonthly((s.monthly_price_cents / 100).toFixed(2));
                  setNextDiscount((s.discount_cents / 100).toFixed(2));
                  setNextPeriodEnd(s.current_period_end.slice(0, 10));
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-inherit px-3 py-1.5 text-xs font-semibold hover:border-indigo-500"
              >
                <Edit3 className="h-3.5 w-3.5" />
                <span>Gerenciar</span>
              </button>
            </div>
          </div>
        ))}
      </div>

      {editing ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className={`w-full max-w-md rounded-xl border p-5 ${surfaceClass}`}>
            <h2 className="text-base font-bold">
              Gerenciar Assinatura — {editing.tenant?.name}
            </h2>
            {updateMutation.isError ? (
              <p className="mt-2 text-xs text-rose-400">
                {updateMutation.error instanceof Error
                  ? updateMutation.error.message
                  : 'Erro'}
              </p>
            ) : null}
            <div className="mt-4 space-y-3 text-xs">
              <label className="block font-medium">
                Status
                <select
                  value={nextStatus}
                  onChange={(e) =>
                    setNextStatus(e.target.value as SubscriptionStatusDb)
                  }
                  className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm ${inputClass}`}
                >
                  <option value="trial">Em demonstração</option>
                  <option value="active">Ativa</option>
                  <option value="pending">Pendente</option>
                  <option value="past_due">Vencida</option>
                  <option value="suspended">Suspensa</option>
                  <option value="cancelled">Cancelada</option>
                </select>
              </label>
              <label className="block font-medium">
                Valor mensal negociado (R$)
                <input
                  type="number"
                  step="0.01"
                  value={nextMonthly}
                  onChange={(e) => setNextMonthly(e.target.value)}
                  className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm ${inputClass}`}
                />
              </label>
              <label className="block font-medium">
                Desconto (R$)
                <input
                  type="number"
                  step="0.01"
                  value={nextDiscount}
                  onChange={(e) => setNextDiscount(e.target.value)}
                  className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm ${inputClass}`}
                />
              </label>
              <label className="block font-medium">
                Vencimento
                <input
                  type="date"
                  value={nextPeriodEnd}
                  onChange={(e) => setNextPeriodEnd(e.target.value)}
                  className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm ${inputClass}`}
                />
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
                disabled={updateMutation.isPending}
                onClick={() => void updateMutation.mutateAsync()}
                className="rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white"
              >
                Salvar alterações
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
