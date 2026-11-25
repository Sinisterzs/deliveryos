import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { formatCurrencyFromCents } from '@/lib/format';
import { getSupabaseClient } from '@/lib/supabase';
import { useAdminContext } from '@/features/admin/admin-context';

export function AdminPromotionsPage() {
  const { tenant, canManageCatalog } = useAdminContext();
  const supabase = getSupabaseClient();
  const queryClient = useQueryClient();

  const [couponCode, setCouponCode] = useState('');
  const [discountPercent, setDiscountPercent] = useState('10');

  const { data } = useQuery({
    queryKey: ['admin-promos-coupons', tenant?.id],
    enabled: Boolean(supabase && tenant?.id),
    queryFn: async () => {
      if (!supabase || !tenant) return { promotions: [], coupons: [] };
      const [promos, coupons] = await Promise.all([
        supabase.from('promotions').select('*').eq('tenant_id', tenant.id).order('sort_order'),
        supabase.from('coupons').select('*').eq('tenant_id', tenant.id).order('created_at', { ascending: false }),
      ]);
      return { promotions: promos.data ?? [], coupons: coupons.data ?? [] };
    },
  });

  const handleCreateCoupon = async () => {
    if (!supabase || !tenant || !canManageCatalog || !couponCode.trim()) return;
    await supabase.from('coupons').insert({
      tenant_id: tenant.id,
      code: couponCode.trim().toUpperCase(),
      discount_type: 'percentage',
      discount_value: Math.max(1, Math.min(100, Number(discountPercent) || 10)),
      min_order_cents: 0,
      is_active: true,
    });
    setCouponCode('');
    await queryClient.invalidateQueries({
      queryKey: ['admin-promos-coupons', tenant.id],
    });
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold tracking-tight">
        Promoções e Cupons
      </h1>

      <section className="space-y-3">
        <h2 className="text-sm font-bold">Cupons de desconto</h2>
        {canManageCatalog ? (
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={couponCode}
              onChange={(e) => setCouponCode(e.target.value)}
              placeholder="Código (ex: PIZZA10)"
              className="rounded-lg border border-[#2a2a32] bg-[#16161a] px-3 py-2 text-xs uppercase"
            />
            <input
              type="number"
              min={1}
              max={100}
              value={discountPercent}
              onChange={(e) => setDiscountPercent(e.target.value)}
              className="w-24 rounded-lg border border-[#2a2a32] bg-[#16161a] px-3 py-2 text-xs"
            />
            <button
              type="button"
              onClick={() => void handleCreateCoupon()}
              className="inline-flex items-center gap-1 rounded-lg bg-[#dc2626] px-3 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Criar cupom (%)</span>
            </button>
          </div>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2 text-xs">
          {(data?.coupons ?? []).map((c) => (
            <div
              key={c.id}
              className="flex justify-between rounded-xl border border-[#2a2a32] bg-[#16161a] p-4"
            >
              <div>
                <p className="font-mono text-sm font-bold">{c.code}</p>
                <p className="text-[#a1a1aa]">Usos: {c.used_count}</p>
              </div>
              <span className="font-bold">
                {c.discount_type === 'percentage'
                  ? `${c.discount_value}%`
                  : formatCurrencyFromCents(c.discount_value)}
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-bold">Promoções em destaque</h2>
        <div className="grid gap-3 sm:grid-cols-2 text-xs">
          {(data?.promotions ?? []).map((p) => (
            <div
              key={p.id}
              className="rounded-xl border border-[#2a2a32] bg-[#16161a] p-4"
            >
              <p className="text-sm font-bold">{p.title}</p>
              <p className="mt-1 text-[#a1a1aa]">{p.subtitle}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
