import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  Copy,
  KeyRound,
  Plus,
  RefreshCw,
  ShieldAlert,
  UserCheck,
  UserX,
} from 'lucide-react';
import { formatDateTimeBR } from '@/lib/format';
import { getSupabaseClient } from '@/lib/supabase';
import { useAdminContext } from '@/features/admin/admin-context';
import { useAuth } from '@/features/auth/auth-context';
import {
  buildInviteUrl,
  canActorManageTarget,
  getAssignableInviteRoles,
  INVITE_EXPIRATION_OPTIONS,
  INVITE_STATUS_LABELS,
  isValidInviteEmail,
  mapTeamRpcError,
  TEAM_ROLE_LABELS,
} from '@/features/admin/lib/team-helpers';
import type { TenantRole } from '@/types/domain';

interface TeamMemberItem {
  id: string;
  user_id: string;
  full_name: string;
  email: string | null;
  role: TenantRole;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

interface TenantInviteItem {
  id: string;
  email: string;
  role: TenantRole;
  status: 'pending' | 'accepted' | 'revoked' | 'expired';
  effective_status: 'pending' | 'accepted' | 'revoked' | 'expired';
  expires_at: string;
  created_at: string;
  accepted_at: string | null;
  revoked_at: string | null;
  invited_by_name: string | null;
}

interface GeneratedInviteBanner {
  email: string;
  role: TenantRole;
  expiresAt: string;
  url: string;
}

export function AdminTeamPage() {
  const { tenant, role, canManageTeam, canManageStaff, surfaceClass, mutedClass, inputClass } =
    useAdminContext();
  const { user } = useAuth();
  const supabase = getSupabaseClient();
  const queryClient = useQueryClient();

  const assignableRoles = getAssignableInviteRoles(role);

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<TenantRole>(
    assignableRoles[0] ?? 'staff',
  );
  const [expiresInHours, setExpiresInHours] = useState<number>(168);

  const [creatingInvite, setCreatingInvite] = useState(false);
  const [duplicatePendingEmail, setDuplicatePendingEmail] = useState<string | null>(
    null,
  );
  const [generatedInvite, setGeneratedInvite] =
    useState<GeneratedInviteBanner | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const [confirmRevokeId, setConfirmRevokeId] = useState<string | null>(null);
  const [confirmMemberAction, setConfirmMemberAction] = useState<{
    userId: string;
    action: 'deactivate' | 'reactivate';
  } | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['admin-team', tenant?.id],
    enabled: Boolean(supabase && tenant?.id),
    queryFn: async () => {
      if (!supabase || !tenant) {
        return { members: [] as TeamMemberItem[], invites: [] as TenantInviteItem[] };
      }

      const [membersRes, invitesRes] = await Promise.all([
        supabase.rpc('admin_list_team_members', { p_tenant_id: tenant.id }),
        canManageStaff
          ? supabase.rpc('admin_list_tenant_invites', { p_tenant_id: tenant.id })
          : Promise.resolve({ data: [], error: null }),
      ]);

      if (membersRes.error) {
        throw new Error(mapTeamRpcError(membersRes.error.message));
      }
      if (invitesRes.error) {
        throw new Error(mapTeamRpcError(invitesRes.error.message));
      }

      return {
        members: (membersRes.data as unknown as TeamMemberItem[]) ?? [],
        invites: (invitesRes.data as unknown as TenantInviteItem[]) ?? [],
      };
    },
  });

  const submitCreateInvite = async (replaceExisting: boolean) => {
    if (!supabase || !tenant || !canManageStaff) return;
    const normalizedEmail = inviteEmail.trim().toLowerCase();
    if (!isValidInviteEmail(normalizedEmail)) {
      setFeedback({ type: 'error', text: 'Informe um endereço de e-mail válido.' });
      return;
    }

    setCreatingInvite(true);
    setFeedback(null);
    setDuplicatePendingEmail(null);
    setCopiedLink(false);

    try {
      const { data: created, error } = await supabase.rpc(
        'admin_create_tenant_invite',
        {
          p_tenant_id: tenant.id,
          p_email: normalizedEmail,
          p_role: inviteRole,
          p_expires_in_hours: expiresInHours,
          p_replace_existing: replaceExisting,
        },
      );

      if (error) {
        if (error.message.toUpperCase().includes('INVITE_ALREADY_PENDING')) {
          setDuplicatePendingEmail(normalizedEmail);
        }
        setFeedback({ type: 'error', text: mapTeamRpcError(error.message) });
        return;
      }

      const payload = created as unknown as {
        email: string;
        role: TenantRole;
        expires_at: string;
        invite_token: string;
      };

      const origin =
        typeof window !== 'undefined' ? window.location.origin : 'https://deliveryos.pages.dev';
      setGeneratedInvite({
        email: payload.email,
        role: payload.role,
        expiresAt: payload.expires_at,
        url: buildInviteUrl(origin, payload.invite_token),
      });
      setInviteEmail('');
      setFeedback({
        type: 'success',
        text: replaceExisting
          ? 'Novo convite gerado e link anterior revogado.'
          : 'Convite criado com sucesso. Copie e envie o link abaixo.',
      });
      await queryClient.invalidateQueries({ queryKey: ['admin-team', tenant.id] });
    } finally {
      setCreatingInvite(false);
    }
  };

  const handleCopyInviteLink = async () => {
    if (!generatedInvite) return;
    try {
      await navigator.clipboard.writeText(generatedInvite.url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      setFeedback({
        type: 'error',
        text: 'Não foi possível copiar automaticamente. Selecione o link e copie manualmente.',
      });
    }
  };

  const handleRevokeInvite = async (inviteId: string) => {
    if (!supabase || !tenant) return;
    setBusyKey(`revoke-${inviteId}`);
    setFeedback(null);
    try {
      const { error } = await supabase.rpc('admin_revoke_tenant_invite', {
        p_invite_id: inviteId,
      });
      if (error) {
        setFeedback({ type: 'error', text: mapTeamRpcError(error.message) });
        return;
      }
      setConfirmRevokeId(null);
      setFeedback({ type: 'success', text: 'Convite revogado com sucesso.' });
      await queryClient.invalidateQueries({ queryKey: ['admin-team', tenant.id] });
    } finally {
      setBusyKey(null);
    }
  };

  const handleRegenerateInvite = async (invite: TenantInviteItem) => {
    setInviteEmail(invite.email);
    setInviteRole(assignableRoles.includes(invite.role) ? invite.role : 'staff');
    if (!supabase || !tenant) return;
    setCreatingInvite(true);
    setFeedback(null);
    setCopiedLink(false);
    try {
      const targetRole = assignableRoles.includes(invite.role) ? invite.role : 'staff';
      const { data: created, error } = await supabase.rpc(
        'admin_create_tenant_invite',
        {
          p_tenant_id: tenant.id,
          p_email: invite.email,
          p_role: targetRole,
          p_expires_in_hours: expiresInHours,
          p_replace_existing: true,
        },
      );
      if (error) {
        setFeedback({ type: 'error', text: mapTeamRpcError(error.message) });
        return;
      }
      const payload = created as unknown as {
        email: string;
        role: TenantRole;
        expires_at: string;
        invite_token: string;
      };
      const origin =
        typeof window !== 'undefined' ? window.location.origin : 'https://deliveryos.pages.dev';
      setGeneratedInvite({
        email: payload.email,
        role: payload.role,
        expiresAt: payload.expires_at,
        url: buildInviteUrl(origin, payload.invite_token),
      });
      setInviteEmail('');
      setFeedback({
        type: 'success',
        text: 'Novo link de convite gerado com sucesso.',
      });
      await queryClient.invalidateQueries({ queryKey: ['admin-team', tenant.id] });
    } finally {
      setCreatingInvite(false);
    }
  };

  const handleRoleChange = async (member: TeamMemberItem, nextRole: TenantRole) => {
    if (!supabase || !tenant || member.role === nextRole) return;
    setBusyKey(`role-${member.user_id}`);
    setFeedback(null);
    try {
      const { error } = await supabase.rpc('admin_update_team_member', {
        p_tenant_id: tenant.id,
        p_user_id: member.user_id,
        p_action: 'set_role',
        p_role: nextRole,
      });
      if (error) {
        setFeedback({ type: 'error', text: mapTeamRpcError(error.message) });
        return;
      }
      setFeedback({
        type: 'success',
        text: `Cargo de ${member.full_name} atualizado para ${TEAM_ROLE_LABELS[nextRole]}.`,
      });
      await queryClient.invalidateQueries({ queryKey: ['admin-team', tenant.id] });
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleMemberStatus = async (
    member: TeamMemberItem,
    action: 'deactivate' | 'reactivate',
  ) => {
    if (!supabase || !tenant) return;
    setBusyKey(`status-${member.user_id}`);
    setFeedback(null);
    try {
      const { error } = await supabase.rpc('admin_update_team_member', {
        p_tenant_id: tenant.id,
        p_user_id: member.user_id,
        p_action: action,
      });
      if (error) {
        setFeedback({ type: 'error', text: mapTeamRpcError(error.message) });
        return;
      }
      setConfirmMemberAction(null);
      setFeedback({
        type: 'success',
        text:
          action === 'deactivate'
            ? `${member.full_name} foi desativado e perdeu o acesso imediatamente.`
            : `${member.full_name} foi reativado com sucesso.`,
      });
      await queryClient.invalidateQueries({ queryKey: ['admin-team', tenant.id] });
    } finally {
      setBusyKey(null);
    }
  };

  const members = data?.members ?? [];
  const invites = data?.invites ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">
            Equipe e Permissões
          </h1>
          <p className={`text-xs ${mutedClass}`}>
            Convide colaboradores por link seguro e gerencie cargos sem depender de SMTP externo.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refetch()}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold hover:border-[#dc2626] ${surfaceClass}`}
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Atualizar</span>
        </button>
      </div>

      {feedback ? (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`rounded-lg border px-4 py-3 text-xs font-medium ${
            feedback.type === 'error'
              ? 'border-[#dc2626]/50 bg-[#dc2626]/10 text-red-200'
              : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
          }`}
        >
          {feedback.text}
        </div>
      ) : null}

      {canManageStaff ? (
        <section className={`space-y-4 rounded-xl border p-5 text-xs ${surfaceClass}`}>
          <div>
            <h2 className="text-sm font-bold">Convidar membro</h2>
            <p className={`mt-0.5 ${mutedClass}`}>
              {canManageTeam
                ? 'Gere um link de uso único válido para o e-mail informado.'
                : 'Administradores podem convidar e gerenciar operadores de pedidos.'}
            </p>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-12">
            <input
              type="email"
              value={inviteEmail}
              onChange={(e) => {
                setInviteEmail(e.target.value);
                setDuplicatePendingEmail(null);
              }}
              placeholder="E-mail do colaborador"
              aria-label="E-mail do colaborador"
              className={`rounded-lg border px-3 py-2 text-xs sm:col-span-5 ${inputClass}`}
            />
            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as TenantRole)}
              aria-label="Cargo do convite"
              className={`rounded-lg border px-3 py-2 text-xs sm:col-span-3 ${inputClass}`}
            >
              {assignableRoles.map((r) => (
                <option key={r} value={r}>
                  {TEAM_ROLE_LABELS[r]}
                </option>
              ))}
            </select>
            <select
              value={expiresInHours}
              onChange={(e) => setExpiresInHours(Number(e.target.value))}
              aria-label="Validade do convite"
              className={`rounded-lg border px-3 py-2 text-xs sm:col-span-2 ${inputClass}`}
            >
              {INVITE_EXPIRATION_OPTIONS.map((opt) => (
                <option key={opt.hours} value={opt.hours}>
                  {opt.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={creatingInvite}
              onClick={() => void submitCreateInvite(false)}
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#dc2626] px-3 py-2 text-xs font-semibold text-white hover:bg-[#b91c1c] disabled:opacity-50 sm:col-span-2"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{creatingInvite ? 'Gerando...' : 'Gerar convite'}</span>
            </button>
          </div>

          {duplicatePendingEmail ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
              <span>
                Já existe um convite pendente para{' '}
                <strong>{duplicatePendingEmail}</strong>.
              </span>
              <button
                type="button"
                disabled={creatingInvite}
                onClick={() => void submitCreateInvite(true)}
                className="rounded-lg bg-amber-500 px-3 py-1.5 font-semibold text-zinc-950 hover:bg-amber-400 disabled:opacity-50"
              >
                Substituir convite pendente e gerar novo link
              </button>
            </div>
          ) : null}

          {generatedInvite ? (
            <div className="space-y-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-bold text-emerald-300">
                  <KeyRound className="h-3.5 w-3.5" />
                  Link de convite para {generatedInvite.email} (
                  {TEAM_ROLE_LABELS[generatedInvite.role]})
                </span>
                <span className="text-[11px] text-emerald-200/80">
                  Válido até {formatDateTimeBR(generatedInvite.expiresAt)}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  readOnly
                  value={generatedInvite.url}
                  aria-label="Link de convite gerado"
                  className={`min-w-[220px] flex-1 rounded-lg border px-3 py-2 font-mono text-[11px] ${inputClass}`}
                />
                <button
                  type="button"
                  onClick={() => void handleCopyInviteLink()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 font-semibold text-white hover:bg-emerald-500"
                >
                  {copiedLink ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>{copiedLink ? 'Copiado!' : 'Copiar link'}</span>
                </button>
              </div>
              <p className="text-[11px] text-emerald-200/80">
                Por segurança, o token completo é exibido apenas agora. Envie o link diretamente ao colaborador.
              </p>
            </div>
          ) : null}
        </section>
      ) : null}

      {canManageStaff ? (
        <section className="space-y-3 text-xs">
          <h2 className="text-sm font-bold">Convites pendentes e recentes</h2>
          {isLoading ? (
            <div className={`h-20 animate-pulse rounded-xl border ${surfaceClass}`} />
          ) : invites.length === 0 ? (
            <div className={`rounded-xl border p-4 ${surfaceClass} ${mutedClass}`}>
              Nenhum convite registrado até o momento.
            </div>
          ) : (
            <div className="space-y-2">
              {invites.map((inv) => {
                const canManageThisInvite = canActorManageTarget(role, inv.role);
                const isPending = inv.effective_status === 'pending';
                const isConfirmingRevoke = confirmRevokeId === inv.id;

                return (
                  <div
                    key={inv.id}
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 ${surfaceClass}`}
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold">{inv.email}</span>
                        <span className="rounded bg-[#202026] px-2 py-0.5 text-[11px] font-semibold">
                          {TEAM_ROLE_LABELS[inv.role]}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            inv.effective_status === 'pending'
                              ? 'bg-amber-500/15 text-amber-300'
                              : inv.effective_status === 'accepted'
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-zinc-500/20 text-zinc-300'
                          }`}
                        >
                          {INVITE_STATUS_LABELS[inv.effective_status]}
                        </span>
                      </div>
                      <p className={`text-[11px] ${mutedClass}`}>
                        Expira em {formatDateTimeBR(inv.expires_at)}
                        {inv.invited_by_name ? ` • Por ${inv.invited_by_name}` : ''}
                      </p>
                    </div>

                    {canManageThisInvite ? (
                      <div className="flex flex-wrap items-center gap-2">
                        {(inv.effective_status === 'expired' ||
                          inv.effective_status === 'revoked' ||
                          inv.effective_status === 'pending') && (
                          <button
                            type="button"
                            disabled={creatingInvite}
                            onClick={() => void handleRegenerateInvite(inv)}
                            className="rounded-lg border border-[#2a2a32] px-3 py-1.5 font-semibold hover:border-[#dc2626] disabled:opacity-50"
                          >
                            Gerar novo convite
                          </button>
                        )}

                        {isPending ? (
                          isConfirmingRevoke ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={busyKey === `revoke-${inv.id}`}
                                onClick={() => void handleRevokeInvite(inv.id)}
                                className="rounded-lg bg-[#dc2626] px-3 py-1.5 font-semibold text-white disabled:opacity-50"
                              >
                                Confirmar revogação
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmRevokeId(null)}
                                className="rounded-lg border border-[#2a2a32] px-2.5 py-1.5"
                              >
                                Cancelar
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmRevokeId(inv.id)}
                              className="rounded-lg border border-[#dc2626]/50 px-3 py-1.5 font-semibold text-red-300 hover:bg-[#dc2626]/10"
                            >
                              Revogar
                            </button>
                          )
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : null}

      <section className="space-y-3 text-xs">
        <h2 className="text-sm font-bold">Membros da equipe</h2>
        {isLoading ? (
          <div className={`h-24 animate-pulse rounded-xl border ${surfaceClass}`} />
        ) : members.length === 0 ? (
          <div className={`rounded-xl border p-4 ${surfaceClass} ${mutedClass}`}>
            Nenhum membro encontrado.
          </div>
        ) : (
          <div className="space-y-2">
            {members.map((m) => {
              const isSelf = m.user_id === user?.id;
              const canManageTarget = canManageStaff && canActorManageTarget(role, m.role);
              const isConfirming =
                confirmMemberAction?.userId === m.user_id;

              return (
                <div
                  key={m.id}
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 ${surfaceClass}`}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold">
                        {m.full_name}
                        {isSelf ? ' (Você)' : ''}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          m.is_active
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-zinc-500/20 text-zinc-300'
                        }`}
                      >
                        {m.is_active ? 'Ativo' : 'Desativado'}
                      </span>
                    </div>
                    <p className={`text-[11px] ${mutedClass}`}>
                      {m.email ? `${m.email} • ` : ''}
                      {TEAM_ROLE_LABELS[m.role]}
                    </p>
                  </div>

                  {canManageTarget ? (
                    <div className="flex flex-wrap items-center gap-2">
                      {canManageTeam ? (
                        <select
                          aria-label={`Cargo de ${m.full_name}`}
                          value={m.role}
                          disabled={busyKey === `role-${m.user_id}` || !m.is_active}
                          onChange={(e) =>
                            void handleRoleChange(m, e.target.value as TenantRole)
                          }
                          className={`rounded-lg border px-2.5 py-1.5 text-xs ${inputClass}`}
                        >
                          <option value="staff">Operador de pedidos</option>
                          <option value="manager">Administrador</option>
                          <option value="owner">Proprietário</option>
                        </select>
                      ) : null}

                      {m.is_active ? (
                        isConfirming && confirmMemberAction?.action === 'deactivate' ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busyKey === `status-${m.user_id}`}
                              onClick={() =>
                                void handleToggleMemberStatus(m, 'deactivate')
                              }
                              className="rounded-lg bg-[#dc2626] px-3 py-1.5 font-semibold text-white disabled:opacity-50"
                            >
                              Confirmar desativação
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmMemberAction(null)}
                              className="rounded-lg border border-[#2a2a32] px-2.5 py-1.5"
                            >
                              Cancelar
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isSelf}
                            title={
                              isSelf
                                ? 'Você não pode desativar o próprio acesso por aqui.'
                                : undefined
                            }
                            onClick={() =>
                              setConfirmMemberAction({
                                userId: m.user_id,
                                action: 'deactivate',
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-[#dc2626]/50 px-3 py-1.5 font-semibold text-red-300 hover:bg-[#dc2626]/10 disabled:opacity-40"
                          >
                            <UserX className="h-3.5 w-3.5" />
                            <span>Desativar</span>
                          </button>
                        )
                      ) : (
                        <button
                          type="button"
                          disabled={busyKey === `status-${m.user_id}`}
                          onClick={() =>
                            void handleToggleMemberStatus(m, 'reactivate')
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/50 px-3 py-1.5 font-semibold text-emerald-300 hover:bg-emerald-500/10 disabled:opacity-50"
                        >
                          <UserCheck className="h-3.5 w-3.5" />
                          <span>Reativar</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <span className={`inline-flex items-center gap-1 text-[11px] ${mutedClass}`}>
                      <ShieldAlert className="h-3.5 w-3.5" />
                      {TEAM_ROLE_LABELS[m.role]}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
