import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Download, Plus } from 'lucide-react';
import { getSupabaseClient } from '@/lib/supabase';
import { useSuperAdminContext } from '@/features/superadmin/superadmin-context';
import {
  buildFinanceCsv,
  computeReceivedTotalCents,
} from '@/features/superadmin/lib/superadmin-analytics';
import type { Database } from '@/types/database';

type PaymentRow = Database['public']['Tables']['subscription_payments']['Row'];

export function SuperAdminFinancePage() {
  const supabase = getSupabaseClient();
  const queryClient = useQueryClient();
  const { surfaceClass, mutedClass, inputClass } = useSuperAdminContext();

  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'paid' | 'overdue'>('all');
  const [newOpen, setNewOpen] = useState(false);
  const [tenantId, setTenantId] = useState('');
  const [paymentKind, setPaymentKind] = useState<'monthly' | 'setup_fee'>('monthly');
  const [amountReais, setAmountReais] = useState('197.00');
  const [dueDate, setDueDate] = useState(new Date().toISOString().slice(0, 10));
  const [confirming, setConfirming] = useState<PaymentRow | null>(null);
  const [paymentMethod, setPaymentMethod] = useState('pix');

  const dataQuery = useQuery({
    queryKey: ['superadmin-finance'],
    enabled: Boolean(supabase),
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase não configurado');
      const [paymentsRes, tenantsRes] = await Promise.all([
        supabase
          .from('subscription_payments')
          .select('*')
          .order('due_date', { ascending: false }),
        supabase.from('tenants').select('id, name, slug'),
      ]);
      if (paymentsRes.error) throw new Error(paymentsRes.error.message);
      const tMap = new Map((tenantsRes.data ?? []).map((t) => [t.id, t]));
      return {
        payments: paymentsRes.data ?? [],
        tenants: tenantsRes.data ?? [],
        tenantMap: tMap,
      };
    },
  });

  const recordMutation = useMutation({
    mutationFn: async () => {
      if (!supabase) return;
      const { error } = await supabase.rpc('superadmin_record_payment', {
        p_payload: {
          tenant_id: tenantId,
          payment_kind: paymentKind,
          amount_cents: Math.round(Number(amountReais || 0) * 100),
          due_date: dueDate,
        },
      });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      setNewOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['superadmin-finance'] });
      void queryClient.invalidateQueries({ queryKey: ['superadmin-metrics'] });
    },
  });

  const confirmMutation = useMutation({
    mutationFn: async () => {
      if (!supabase || !confirming) return;
      const { error } = await supabase.rpc('superadmin_confirm_payment', {
        p_payment_id: confirming.id,
        p_payment_method: paymentMethod,
      });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      setConfirming(null);
      void queryClient.invalidateQueries({ queryKey: ['superadmin-finance'] });
      void queryClient.invalidateQueries({ queryKey: ['superadmin-metrics'] });
    },
  });

  const filtered = useMemo(() => {
    const list = dataQuery.data?.payments ?? [];
    if (statusFilter === 'all') return list;
    return list.filter((p) => p.status === statusFilter);
  }, [dataQuery.data, statusFilter]);

  const receivedTotal = computeReceivedTotalCents(dataQuery.data?.payments ?? []);

  const handleExportCsv = () => {
    const tMap = dataQuery.data?.tenantMap;
    const csv = buildFinanceCsv(
      filtered.map((p) => ({
        tenantName: tMap?.get(p.tenant_id)?.name ?? p.tenant_id,
        paymentKind: p.payment_kind,
        status: p.status,
        amountCents: p.amount_cents,
        dueDate: p.due_date,
        paidAt: p.paid_at,
        paymentMethod: p.payment_method,
        referenceMonth: p.reference_month,
      })),
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'financeiro-deliveryos.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Financeiro</h1>
          <p className={`text-xs ${mutedClass}`}>
            Total efetivamente recebido: R$ {(receivedTotal / 100).toFixed(2)}.
            Pagamentos exigem confirmação administrativa explícita.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-inherit px-3.5 py-2 text-xs font-semibold"
          >
            <Download className="h-4 w-4" />
            <span>Exportar CSV</span>
          </button>
          <button
            type="button"
            onClick={() => setNewOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
          >
            <Plus className="h-4 w-4" />
            <span>Registrar cobrança</span>
          </button>
        </div>
      </div>

      <div className="flex gap-1.5 text-xs">
        {(
          [
            ['all', 'Todos'],
            ['pending', 'Pendentes'],
            ['paid', 'Pagos'],
            ['overdue', 'Vencidos'],
          ] as const
        ).map(([k, l]) => (
          <button
            key={k}
            type="button"
            onClick={() => setStatusFilter(k)}
            className={`rounded-lg border px-3 py-1.5 font-medium ${
              statusFilter === k
                ? 'border-indigo-500 bg-indigo-600 text-white'
                : 'border-inherit'
            }`}
          >
            {l}
          </button>
        ))}
      </div>

      <div className="space-y-2.5">
        {filtered.length === 0 ? (
          <div className={`rounded-xl border p-8 text-center text-sm ${surfaceClass}`}>
            Nenhum lançamento financeiro encontrado.
          </div>
        ) : (
          filtered.map((p) => {
            const tenantName =
              dataQuery.data?.tenantMap.get(p.tenant_id)?.name ?? p.tenant_id;
            return (
              <div
                key={p.id}
                className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 ${surfaceClass}`}
              >
                <div>
                  <p className="text-sm font-bold">
                    {tenantName} — R$ {(p.amount_cents / 100).toFixed(2)}
                  </p>
                  <p className={`text-xs ${mutedClass}`}>
                    Tipo: {p.payment_kind} · Vencimento:{' '}
                    {new Date(p.due_date).toLocaleDateString('pt-BR')}
                    {p.paid_at
                      ? ` · Pago em ${new Date(p.paid_at).toLocaleDateString('pt-BR')}`
                      : ''}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      p.status === 'paid'
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : 'bg-amber-500/15 text-amber-300'
                    }`}
                  >
                    {p.status}
                  </span>
                  {p.status !== 'paid' ? (
                    <button
                      type="button"
                      onClick={() => setConfirming(p)}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Confirmar pagamento</span>
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })
        )}
      </div>

      {newOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className={`w-full max-w-md rounded-xl border p-5 ${surfaceClass}`}>
            <h2 className="text-base font-bold">Registrar cobrança (pendente)</h2>
            <div className="mt-4 space-y-3 text-xs">
              <label className="block font-medium">
                Estabelecimento
                <select
                  value={tenantId}
                  onChange={(e) => setTenantId(e.target.value)}
                  className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm ${inputClass}`}
                >
                  <option value="">Selecione...</option>
                  {(dataQuery.data?.tenants ?? []).map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block font-medium">
                Tipo
                <select
                  value={paymentKind}
                  onChange={(e) =>
                    setPaymentKind(e.target.value as 'monthly' | 'setup_fee')
                  }
                  className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm ${inputClass}`}
                >
                  <option value="monthly">Mensalidade</option>
                  <option value="setup_fee">Taxa de implantação</option>
                </select>
              </label>
              <label className="block font-medium">
                Valor (R$)
                <input
                  type="number"
                  step="0.01"
                  value={amountReais}
                  onChange={(e) => setAmountReais(e.target.value)}
                  className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm ${inputClass}`}
                />
              </label>
              <label className="block font-medium">
                Vencimento
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm ${inputClass}`}
                />
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={() => setNewOpen(false)}
                className="rounded-lg border border-inherit px-3.5 py-2 font-semibold"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!tenantId || recordMutation.isPending}
                onClick={() => void recordMutation.mutateAsync()}
                className="rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white disabled:opacity-50"
              >
                Registrar
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {confirming ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className={`w-full max-w-sm rounded-xl border p-5 ${surfaceClass}`}>
            <h2 className="text-base font-bold">Confirmar pagamento recebido</h2>
            <p className={`mt-1 text-xs ${mutedClass}`}>
              Valor: R$ {(confirming.amount_cents / 100).toFixed(2)}
            </p>
            <label className="mt-4 block text-xs font-medium">
              Forma de pagamento
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm ${inputClass}`}
              >
                <option value="pix">PIX</option>
                <option value="boleto">Boleto</option>
                <option value="transferencia">Transferência</option>
              </select>
            </label>
            <div className="mt-5 flex justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={() => setConfirming(null)}
                className="rounded-lg border border-inherit px-3.5 py-2 font-semibold"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={confirmMutation.isPending}
                onClick={() => void confirmMutation.mutateAsync()}
                className="rounded-lg bg-emerald-600 px-4 py-2 font-semibold text-white"
              >
                Confirmar recebimento
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
