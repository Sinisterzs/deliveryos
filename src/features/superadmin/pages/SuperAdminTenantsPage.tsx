import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Archive,
  Check,
  Copy,
  ExternalLink,
  History,
  PauseCircle,
  PlayCircle,
  Plus,
  Search,
} from 'lucide-react';
import { getSupabaseClient } from '@/lib/supabase';
import { useSuperAdminContext } from '@/features/superadmin/superadmin-context';
import { ConfirmActionModal } from '@/features/superadmin/components/ConfirmActionModal';
import type { Database } from '@/types/database';

type TenantRow = Database['public']['Tables']['tenants']['Row'];
type SubscriptionRow = Database['public']['Tables']['subscriptions']['Row'];

interface TenantWithSub extends TenantRow {
  subscription: SubscriptionRow | null;
}

export function SuperAdminTenantsPage() {
  const supabase = getSupabaseClient();
  const queryClient = useQueryClient();
  const { surfaceClass, mutedClass, inputClass } = useSuperAdminContext();

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<
    'all' | 'active' | 'demo' | 'suspended' | 'archived'
  >('all');
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [actionModal, setActionModal] = useState<{
    tenant: TenantWithSub;
    action: 'suspend' | 'reactivate' | 'archive' | 'enable_orders' | 'disable_orders';
  } | null>(null);
  const [historyTenant, setHistoryTenant] = useState<TenantWithSub | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const tenantsQuery = useQuery({
    queryKey: ['superadmin-tenants'],
    enabled: Boolean(supabase),
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase não configurado');
      const [tenantsRes, subsRes] = await Promise.all([
        supabase
          .from('tenants')
          .select('*')
          .order('created_at', { ascending: false }),
        supabase.from('subscriptions').select('*'),
      ]);
      if (tenantsRes.error) throw new Error(tenantsRes.error.message);
      if (subsRes.error) throw new Error(subsRes.error.message);

      const subByTenant = new Map(
        (subsRes.data ?? []).map((s) => [s.tenant_id, s]),
      );
      return (tenantsRes.data ?? []).map((t) => ({
        ...t,
        subscription: subByTenant.get(t.id) ?? null,
      })) as TenantWithSub[];
    },
  });

  const historyQuery = useQuery({
    queryKey: ['superadmin-tenant-history', historyTenant?.id],
    enabled: Boolean(supabase && historyTenant),
    queryFn: async () => {
      if (!supabase || !historyTenant) return [];
      const { data, error } = await supabase
        .from('audit_logs')
        .select('*')
        .eq('tenant_id', historyTenant.id)
        .order('created_at', { ascending: false })
        .limit(30);
      if (error) throw new Error(error.message);
      return data ?? [];
    },
  });

  const statusMutation = useMutation({
    mutationFn: async ({
      tenantId,
      action,
      reason,
    }: {
      tenantId: string;
      action: string;
      reason: string;
    }) => {
      if (!supabase) throw new Error('Supabase não configurado');
      const { error } = await supabase.rpc('superadmin_set_tenant_status', {
        p_tenant_id: tenantId,
        p_action: action,
        p_reason: reason || undefined,
      });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      setActionModal(null);
      setFeedback('Status do estabelecimento atualizado com sucesso.');
      void queryClient.invalidateQueries({ queryKey: ['superadmin-tenants'] });
      void queryClient.invalidateQueries({ queryKey: ['superadmin-metrics'] });
    },
  });

  const filtered = useMemo(() => {
    const list = tenantsQuery.data ?? [];
    return list.filter((t) => {
      const matchesSearch =
        !search.trim() ||
        t.name.toLowerCase().includes(search.toLowerCase()) ||
        t.slug.toLowerCase().includes(search.toLowerCase());
      if (!matchesSearch) return false;

      if (filter === 'archived') return Boolean(t.archived_at);
      if (t.archived_at) return false;
      if (filter === 'demo') return t.is_demo;
      if (filter === 'suspended') return t.subscription?.status === 'suspended';
      if (filter === 'active')
        return t.is_active && t.subscription?.status === 'active';
      return true;
    });
  }, [tenantsQuery.data, search, filter]);

  const handleCopyUrl = (slug: string) => {
    const url = `${window.location.origin}/loja/${slug}`;
    void navigator.clipboard.writeText(url);
    setCopiedSlug(slug);
    setTimeout(() => setCopiedSlug(null), 2000);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Estabelecimentos</h1>
          <p className={`text-xs ${mutedClass}`}>
            Gerencie lojas, bloqueios da plataforma, assinaturas e histórico.
          </p>
        </div>

        <Link
          to="/superadmin/estabelecimentos/novo"
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-500"
        >
          <Plus className="h-4 w-4" />
          <span>Novo estabelecimento</span>
        </Link>
      </div>

      {feedback ? (
        <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-300">
          {feedback}
        </div>
      ) : null}

      {statusMutation.isError ? (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
          Erro:{' '}
          {statusMutation.error instanceof Error
            ? statusMutation.error.message
            : 'Falha na operação'}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nome ou slug..."
            className={`w-full rounded-lg border py-2 pr-3 pl-9 text-sm ${inputClass}`}
          />
        </div>

        <div className="flex flex-wrap gap-1.5 text-xs">
          {(
            [
              ['all', 'Todos'],
              ['active', 'Ativos'],
              ['demo', 'Demonstrativos'],
              ['suspended', 'Suspensos'],
              ['archived', 'Arquivados'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`rounded-lg border px-3 py-2 font-medium transition ${
                filter === key
                  ? 'border-indigo-500 bg-indigo-600 text-white'
                  : 'border-inherit hover:bg-black/10'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {tenantsQuery.isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className={`h-24 animate-pulse rounded-xl border ${surfaceClass}`}
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className={`rounded-xl border p-8 text-center text-sm ${surfaceClass}`}>
          Nenhum estabelecimento encontrado para este filtro.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((t) => {
            const subStatus = t.subscription?.status ?? 'trial';
            const isSuspended = subStatus === 'suspended';
            const isPastDue = subStatus === 'past_due';

            return (
              <div
                key={t.id}
                className={`rounded-xl border p-4 transition ${surfaceClass}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-bold">{t.name}</h2>
                      <span className={`font-mono text-xs ${mutedClass}`}>
                        /{t.slug}
                      </span>
                      {t.is_demo ? (
                        <span className="rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-300">
                          Demonstrativo
                        </span>
                      ) : null}
                      {isSuspended ? (
                        <span className="rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-rose-300">
                          Suspenso pela Plataforma
                        </span>
                      ) : null}
                      {isPastDue ? (
                        <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
                          Assinatura Vencida
                        </span>
                      ) : null}
                      {!t.is_manually_open ? (
                        <span className="rounded-full bg-slate-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-slate-300">
                          Loja Fechada
                        </span>
                      ) : null}
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          t.accepting_orders
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-amber-500/15 text-amber-300'
                        }`}
                      >
                        {t.accepting_orders
                          ? 'Autorizado para Pedidos'
                          : 'Pedidos Bloqueados'}
                      </span>
                    </div>
                    <p className={`mt-1 text-xs ${mutedClass}`}>
                      {t.address_city || 'Cidade não informada'} · Plano:{' '}
                      {t.subscription?.plan_name ?? 'Sem plano'} ({subStatus})
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => handleCopyUrl(t.slug)}
                      className="inline-flex items-center gap-1 rounded-lg border border-inherit px-2.5 py-1.5 hover:border-indigo-500"
                    >
                      {copiedSlug === t.slug ? (
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>Copiar loja</span>
                    </button>

                    <Link
                      to={`/admin/${t.slug}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-inherit px-2.5 py-1.5 hover:border-indigo-500"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Painel</span>
                    </Link>

                    <button
                      type="button"
                      onClick={() => setHistoryTenant(t)}
                      className="inline-flex items-center gap-1 rounded-lg border border-inherit px-2.5 py-1.5 hover:border-indigo-500"
                    >
                      <History className="h-3.5 w-3.5" />
                      <span>Histórico</span>
                    </button>

                    {!t.archived_at ? (
                      <>
                        {isSuspended ? (
                          <button
                            type="button"
                            onClick={() =>
                              setActionModal({ tenant: t, action: 'reactivate' })
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 font-semibold text-white hover:bg-emerald-500"
                          >
                            <PlayCircle className="h-3.5 w-3.5" />
                            <span>Reativar</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              setActionModal({ tenant: t, action: 'suspend' })
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1.5 font-semibold text-white hover:bg-rose-500"
                          >
                            <PauseCircle className="h-3.5 w-3.5" />
                            <span>Suspender</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            setActionModal({ tenant: t, action: 'archive' })
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-inherit px-2.5 py-1.5 text-slate-300 hover:border-rose-500"
                        >
                          <Archive className="h-3.5 w-3.5" />
                          <span>Arquivar</span>
                        </button>
                      </>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmActionModal
        open={Boolean(actionModal)}
        title={
          actionModal?.action === 'suspend'
            ? `Suspender ${actionModal.tenant.name}`
            : actionModal?.action === 'reactivate'
              ? `Reativar ${actionModal.tenant.name}`
              : actionModal?.action === 'archive'
                ? `Arquivar ${actionModal.tenant.name}`
                : 'Confirmar operação'
        }
        description={
          actionModal?.action === 'suspend'
            ? 'A suspensão bloqueia novos pedidos imediatamente sem interromper o gerenciamento e acompanhamento de pedidos existentes.'
            : actionModal?.action === 'archive'
              ? 'O arquivamento desativa a vitrine pública preservando todo o histórico de pedidos e auditoria.'
              : 'Confirma a alteração de status deste estabelecimento?'
        }
        confirmLabel="Confirmar"
        danger={
          actionModal?.action === 'suspend' || actionModal?.action === 'archive'
        }
        requireReason={actionModal?.action === 'suspend'}
        isSubmitting={statusMutation.isPending}
        onCancel={() => setActionModal(null)}
        onConfirm={(reason) => {
          if (!actionModal) return;
          void statusMutation.mutateAsync({
            tenantId: actionModal.tenant.id,
            action: actionModal.action,
            reason,
          });
        }}
      />

      {historyTenant ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className={`w-full max-w-lg rounded-xl border p-5 ${surfaceClass}`}>
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">
                Histórico — {historyTenant.name}
              </h2>
              <button
                type="button"
                onClick={() => setHistoryTenant(null)}
                className="text-xs underline"
              >
                Fechar
              </button>
            </div>
            <div className="mt-4 max-h-80 space-y-2 overflow-y-auto text-xs">
              {(historyQuery.data ?? []).length === 0 ? (
                <p className={mutedClass}>Nenhum evento registrado.</p>
              ) : (
                (historyQuery.data ?? []).map((log) => (
                  <div
                    key={log.id}
                    className="rounded-lg border border-inherit p-2.5"
                  >
                    <div className="flex justify-between font-semibold">
                      <span>{log.action}</span>
                      <span className={mutedClass}>
                        {new Date(log.created_at).toLocaleString('pt-BR')}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
