import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Edit3, Plus, Save } from 'lucide-react';
import { formatCurrencyFromCents } from '@/lib/format';
import { getSupabaseClient } from '@/lib/supabase';
import { useAdminContext } from '@/features/admin/admin-context';
import type { Database } from '@/types/database';

type ZoneRow = Database['public']['Tables']['delivery_zones']['Row'];
const DAY_NAMES = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export function AdminDeliveryPage() {
  const { tenant, canManageCatalog, refetchTenant, surfaceClass, mutedClass, inputClass } =
    useAdminContext();
  const supabase = getSupabaseClient();
  const queryClient = useQueryClient();

  const [neighborhood, setNeighborhood] = useState('');
  const [feeReais, setFeeReais] = useState('8,00');
  const [minOrderReais, setMinOrderReais] = useState('0,00');
  const [etaMin, setEtaMin] = useState('35');
  const [etaMax, setEtaMax] = useState('50');
  const [editingZone, setEditingZone] = useState<ZoneRow | null>(null);

  const [delMin, setDelMin] = useState(40);
  const [delMax, setDelMax] = useState(55);
  const [pickMin, setPickMin] = useState(20);
  const [pickMax, setPickMax] = useState(35);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (tenant) {
      setDelMin(tenant.estimated_delivery_min);
      setDelMax(tenant.estimated_delivery_max);
      setPickMin(tenant.estimated_pickup_min);
      setPickMax(tenant.estimated_pickup_max);
    }
  }, [tenant]);

  const { data: zones = [], isPending } = useQuery({
    queryKey: ['admin-delivery-zones', tenant?.id],
    enabled: Boolean(supabase && tenant?.id),
    queryFn: async () => {
      if (!supabase || !tenant) return [];
      const { data } = await supabase
        .from('delivery_zones')
        .select('*')
        .eq('tenant_id', tenant.id)
        .order('neighborhood');
      return data ?? [];
    },
  });

  const { data: hours = [] } = useQuery({
    queryKey: ['admin-business-hours', tenant?.id],
    enabled: Boolean(supabase && tenant?.id),
    queryFn: async () => {
      if (!supabase || !tenant) return [];
      const { data } = await supabase
        .from('business_hours')
        .select('*')
        .eq('tenant_id', tenant.id)
        .order('day_of_week');
      return data ?? [];
    },
  });

  const parseReais = (raw: string) =>
    Math.max(0, Math.round((Number.parseFloat(raw.replace(',', '.')) || 0) * 100));

  const handleSaveZone = async () => {
    if (!supabase || !tenant || !canManageCatalog || !neighborhood.trim()) return;
    const payload = {
      tenant_id: tenant.id,
      neighborhood: neighborhood.trim(),
      fee_cents: parseReais(feeReais),
      min_order_cents: parseReais(minOrderReais),
      estimated_min: Math.max(5, Number(etaMin) || 35),
      estimated_max: Math.max(10, Number(etaMax) || 50),
    };
    if (editingZone) {
      await supabase.from('delivery_zones').update(payload).eq('id', editingZone.id);
      setFeedback('Bairro atualizado com sucesso.');
    } else {
      await supabase.from('delivery_zones').insert(payload);
      setFeedback('Bairro adicionado com sucesso.');
    }
    setEditingZone(null);
    setNeighborhood('');
    setFeeReais('8,00');
    setMinOrderReais('0,00');
    await queryClient.invalidateQueries({
      queryKey: ['admin-delivery-zones', tenant.id],
    });
  };

  const handleToggleZone = async (z: ZoneRow) => {
    if (!supabase || !tenant || !canManageCatalog) return;
    await supabase
      .from('delivery_zones')
      .update({ is_active: !z.is_active })
      .eq('id', z.id);
    await queryClient.invalidateQueries({
      queryKey: ['admin-delivery-zones', tenant.id],
    });
  };

  const handleTogglePickup = async () => {
    if (!supabase || !tenant || !canManageCatalog) return;
    await supabase
      .from('tenants')
      .update({ pickup_enabled: !tenant.pickup_enabled })
      .eq('id', tenant.id);
    setFeedback('Configuração de retirada atualizada.');
    await refetchTenant();
  };

  const handleSaveEstimates = async () => {
    if (!supabase || !tenant || !canManageCatalog) return;
    await supabase
      .from('tenants')
      .update({
        estimated_delivery_min: delMin,
        estimated_delivery_max: Math.max(delMin, delMax),
        estimated_pickup_min: pickMin,
        estimated_pickup_max: Math.max(pickMin, pickMax),
      })
      .eq('id', tenant.id);
    setFeedback('Estimativas de tempo atualizadas.');
    await refetchTenant();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">
            Configurações de Entrega
          </h1>
          <p className={`text-xs ${mutedClass}`}>
            Bairros atendidos, taxas, retirada no balcão e horários.
          </p>
        </div>

        {tenant && canManageCatalog ? (
          <button
            type="button"
            onClick={() => void handleTogglePickup()}
            className={`rounded-lg border px-3 py-2 text-xs font-semibold ${
              tenant.pickup_enabled
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                : `${surfaceClass} ${mutedClass}`
            }`}
          >
            Retirada no local: {tenant.pickup_enabled ? 'Ativa' : 'Desativada'}
          </button>
        ) : null}
      </div>

      {feedback ? (
        <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-300">
          {feedback}
        </div>
      ) : null}

      {/* Seção 1: Estimativas Gerais */}
      {canManageCatalog ? (
        <section className={`rounded-xl border p-4 text-xs ${surfaceClass}`}>
          <h2 className="text-sm font-bold">Estimativas de Entrega e Retirada</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-4">
            <label className="font-medium">
              Entrega mín. (min)
              <input
                type="number"
                value={delMin}
                onChange={(e) => setDelMin(Number(e.target.value))}
                className={`mt-1 w-full rounded-lg border px-3 py-2 ${inputClass}`}
              />
            </label>
            <label className="font-medium">
              Entrega máx. (min)
              <input
                type="number"
                value={delMax}
                onChange={(e) => setDelMax(Number(e.target.value))}
                className={`mt-1 w-full rounded-lg border px-3 py-2 ${inputClass}`}
              />
            </label>
            <label className="font-medium">
              Retirada mín. (min)
              <input
                type="number"
                value={pickMin}
                onChange={(e) => setPickMin(Number(e.target.value))}
                className={`mt-1 w-full rounded-lg border px-3 py-2 ${inputClass}`}
              />
            </label>
            <label className="font-medium">
              Retirada máx. (min)
              <input
                type="number"
                value={pickMax}
                onChange={(e) => setPickMax(Number(e.target.value))}
                className={`mt-1 w-full rounded-lg border px-3 py-2 ${inputClass}`}
              />
            </label>
          </div>
          <button
            type="button"
            onClick={() => void handleSaveEstimates()}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-[#dc2626] px-4 py-2 font-semibold text-white"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Salvar estimativas</span>
          </button>
        </section>
      ) : null}

      {/* Seção 2: Bairros e Taxas */}
      <section className="space-y-3">
        <h2 className="text-sm font-bold">Bairros e Taxas de Entrega</h2>
        {canManageCatalog ? (
          <div className={`flex flex-wrap items-end gap-2 rounded-xl border p-4 text-xs ${surfaceClass}`}>
            <label className="min-w-[160px] flex-1 font-medium">
              Bairro
              <input
                type="text"
                value={neighborhood}
                onChange={(e) => setNeighborhood(e.target.value)}
                placeholder="Ex: Centro"
                className={`mt-1 w-full rounded-lg border px-3 py-2 ${inputClass}`}
              />
            </label>
            <label className="w-28 font-medium">
              Taxa (R$)
              <input
                type="text"
                value={feeReais}
                onChange={(e) => setFeeReais(e.target.value)}
                className={`mt-1 w-full rounded-lg border px-3 py-2 ${inputClass}`}
              />
            </label>
            <label className="w-32 font-medium">
              Pedido mín. (R$)
              <input
                type="text"
                value={minOrderReais}
                onChange={(e) => setMinOrderReais(e.target.value)}
                className={`mt-1 w-full rounded-lg border px-3 py-2 ${inputClass}`}
              />
            </label>
            <button
              type="button"
              onClick={() => void handleSaveZone()}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-[#dc2626] px-4 py-2 font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{editingZone ? 'Salvar bairro' : 'Adicionar bairro'}</span>
            </button>
          </div>
        ) : null}

        {isPending ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className={`h-20 animate-pulse rounded-xl border ${surfaceClass}`}
              />
            ))}
          </div>
        ) : zones.length === 0 ? (
          <div className={`rounded-xl border p-6 text-center text-xs ${surfaceClass}`}>
            Nenhum bairro cadastrado ainda.
          </div>
        ) : (
          <div className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-3">
            {zones.map((z) => (
              <div
                key={z.id}
                className={`flex flex-col justify-between gap-3 rounded-xl border p-4 ${surfaceClass}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold">{z.neighborhood}</p>
                    <p className={mutedClass}>
                      {z.estimated_min}–{z.estimated_max} min
                      {z.min_order_cents > 0
                        ? ` • Mín. ${formatCurrencyFromCents(z.min_order_cents)}`
                        : ''}
                    </p>
                  </div>
                  <span className="font-bold tabular-nums">
                    {formatCurrencyFromCents(z.fee_cents)}
                  </span>
                </div>

                {canManageCatalog ? (
                  <div className="flex items-center justify-between border-t border-inherit pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingZone(z);
                        setNeighborhood(z.neighborhood);
                        setFeeReais((z.fee_cents / 100).toFixed(2).replace('.', ','));
                        setMinOrderReais(
                          (z.min_order_cents / 100).toFixed(2).replace('.', ','),
                        );
                        setEtaMin(String(z.estimated_min));
                        setEtaMax(String(z.estimated_max));
                      }}
                      className="inline-flex items-center gap-1 font-semibold hover:text-[#dc2626]"
                    >
                      <Edit3 className="h-3 w-3" />
                      <span>Editar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleZone(z)}
                      className={`rounded px-2 py-0.5 font-semibold ${
                        z.is_active
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-zinc-700 text-zinc-300'
                      }`}
                    >
                      {z.is_active ? 'Ativo' : 'Inativo'}
                    </button>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Seção 3: Horários de Funcionamento */}
      <section className={`rounded-xl border p-4 text-xs ${surfaceClass}`}>
        <h2 className="text-sm font-bold">Horários de Funcionamento</h2>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {hours.map((h) => (
            <div
              key={h.id}
              className="flex items-center justify-between rounded-lg border border-inherit px-3 py-2"
            >
              <span className="font-bold">{DAY_NAMES[h.day_of_week] ?? h.day_of_week}</span>
              <span className={mutedClass}>
                {h.is_closed ? 'Fechado' : `${h.opens_at} – ${h.closes_at}`}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
