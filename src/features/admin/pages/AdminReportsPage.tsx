import { useQuery } from '@tanstack/react-query';
import { formatCurrencyFromCents } from '@/lib/format';
import { getSupabaseClient } from '@/lib/supabase';
import { useAdminContext } from '@/features/admin/admin-context';
import {
  computeDashboardMetrics,
  type AdminOrderRow,
} from '@/features/admin/lib/analytics';

export function AdminReportsPage() {
  const { tenant } = useAdminContext();
  const supabase = getSupabaseClient();

  const { data: orders = [] } = useQuery({
    queryKey: ['admin-reports-orders', tenant?.id],
    enabled: Boolean(supabase && tenant?.id),
    queryFn: async () => {
      if (!supabase || !tenant) return [];
      const { data } = await supabase
        .from('orders')
        .select('*, order_items(*)')
        .eq('tenant_id', tenant.id)
        .order('created_at', { ascending: false })
        .limit(500);
      return (data ?? []) as unknown as AdminOrderRow[];
    },
  });

  const metrics = computeDashboardMetrics(orders);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Relatórios</h1>
        <p className="text-xs text-[#a1a1aa]">
          Consolidado de vendas e cancelamentos com base nos registros reais.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#2a2a32] bg-[#16161a] p-4">
          <p className="text-xs text-[#a1a1aa]">Faturamento registrado</p>
          <p className="mt-1 text-xl font-extrabold tabular-nums">
            {formatCurrencyFromCents(metrics.registeredRevenueCents)}
          </p>
        </div>
        <div className="rounded-xl border border-[#2a2a32] bg-[#16161a] p-4">
          <p className="text-xs text-[#a1a1aa]">Recebido (entregues)</p>
          <p className="mt-1 text-xl font-extrabold text-emerald-400 tabular-nums">
            {formatCurrencyFromCents(metrics.receivedRevenueCents)}
          </p>
        </div>
        <div className="rounded-xl border border-[#2a2a32] bg-[#16161a] p-4">
          <p className="text-xs text-[#a1a1aa]">Ticket médio</p>
          <p className="mt-1 text-xl font-extrabold tabular-nums">
            {formatCurrencyFromCents(metrics.averageTicketCents)}
          </p>
        </div>
        <div className="rounded-xl border border-[#2a2a32] bg-[#16161a] p-4">
          <p className="text-xs text-[#a1a1aa]">Cancelados</p>
          <p className="mt-1 text-xl font-extrabold text-[#dc2626] tabular-nums">
            {metrics.cancelledCount}
          </p>
        </div>
      </div>
    </div>
  );
}
