import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { getSupabaseClient } from '@/lib/supabase';
import { useAdminContext } from '@/features/admin/admin-context';
import type { TenantRole } from '@/types/domain';

const ROLE_LABELS: Record<TenantRole, string> = {
  owner: 'Proprietário',
  manager: 'Administrador',
  staff: 'Operador de pedidos',
};

export function AdminTeamPage() {
  const { tenant, canManageTeam } = useAdminContext();
  const supabase = getSupabaseClient();
  const queryClient = useQueryClient();

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<TenantRole>('staff');

  const { data } = useQuery({
    queryKey: ['admin-team', tenant?.id],
    enabled: Boolean(supabase && tenant?.id),
    queryFn: async () => {
      if (!supabase || !tenant) return { members: [], invites: [] };
      const [membersRes, invitesRes] = await Promise.all([
        supabase
          .from('tenant_members')
          .select('id, role, is_active, profiles(full_name)')
          .eq('tenant_id', tenant.id),
        canManageTeam
          ? supabase
              .from('tenant_invites')
              .select('*')
              .eq('tenant_id', tenant.id)
              .order('created_at', { ascending: false })
          : Promise.resolve({ data: [] }),
      ]);
      return {
        members: membersRes.data ?? [],
        invites: invitesRes.data ?? [],
      };
    },
  });

  const handleCreateInvite = async () => {
    if (!supabase || !tenant || !canManageTeam || !inviteEmail.trim()) return;
    await supabase.from('tenant_invites').insert({
      tenant_id: tenant.id,
      email: inviteEmail.trim().toLowerCase(),
      role: inviteRole,
    });
    setInviteEmail('');
    await queryClient.invalidateQueries({ queryKey: ['admin-team', tenant.id] });
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold tracking-tight">
        Equipe e Permissões
      </h1>

      {canManageTeam ? (
        <section className="space-y-3 rounded-xl border border-[#2a2a32] bg-[#16161a] p-5 text-xs">
          <h2 className="text-sm font-bold">Convidar membro</h2>
          <div className="flex flex-wrap gap-2">
            <input
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="E-mail do colaborador"
              className="rounded-lg border border-[#2a2a32] bg-[#0c0c0e] px-3 py-2 text-xs"
            />
            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as TenantRole)}
              className="rounded-lg border border-[#2a2a32] bg-[#0c0c0e] px-3 py-2 text-xs"
            >
              <option value="staff">Operador de pedidos</option>
              <option value="manager">Administrador</option>
              <option value="owner">Proprietário</option>
            </select>
            <button
              type="button"
              onClick={() => void handleCreateInvite()}
              className="inline-flex items-center gap-1 rounded-lg bg-[#dc2626] px-3 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Gerar convite</span>
            </button>
          </div>
        </section>
      ) : null}

      <section className="space-y-2 text-xs">
        <h2 className="text-sm font-bold">Membros ativos</h2>
        {(data?.members ?? []).map((m) => {
          const prof = m.profiles as unknown as { full_name?: string } | null;
          return (
            <div
              key={m.id}
              className="flex justify-between rounded-xl border border-[#2a2a32] bg-[#16161a] p-4"
            >
              <span className="font-bold">
                {prof?.full_name || 'Membro da equipe'}
              </span>
              <span className="text-[#a1a1aa]">
                {ROLE_LABELS[m.role as TenantRole]}
              </span>
            </div>
          );
        })}
      </section>
    </div>
  );
}
