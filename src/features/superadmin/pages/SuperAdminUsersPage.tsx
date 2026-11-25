import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ShieldCheck, ShieldOff, UserX } from 'lucide-react';
import { getSupabaseClient } from '@/lib/supabase';
import { useSuperAdminContext } from '@/features/superadmin/superadmin-context';

interface AdminUserRow {
  id: string;
  full_name: string;
  email: string;
  is_superadmin: boolean;
  has_mfa: boolean;
  memberships: Array<{
    tenant_id: string;
    tenant_name: string;
    tenant_slug: string;
    role: string;
    is_active: boolean;
  }>;
}

export function SuperAdminUsersPage() {
  const supabase = getSupabaseClient();
  const queryClient = useQueryClient();
  const { surfaceClass, mutedClass } = useSuperAdminContext();

  const usersQuery = useQuery({
    queryKey: ['superadmin-users'],
    enabled: Boolean(supabase),
    queryFn: async () => {
      if (!supabase) return [];
      const { data, error } = await supabase.rpc('superadmin_list_users');
      if (error) throw new Error(error.message);
      return (data as unknown as AdminUserRow[]) ?? [];
    },
  });

  const memberMutation = useMutation({
    mutationFn: async ({
      action,
      tenantId,
      userId,
    }: {
      action: 'revoke' | 'activate';
      tenantId: string;
      userId: string;
    }) => {
      if (!supabase) return;
      const { error } = await supabase.rpc('superadmin_manage_member', {
        p_action: action,
        p_tenant_id: tenantId,
        p_user_id: userId,
      });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['superadmin-users'] });
    },
  });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold tracking-tight">
          Usuários Administrativos e Segurança
        </h1>
        <p className={`text-xs ${mutedClass}`}>
          Contas administrativas por estabelecimento. Sem cadastro público de
          superadministradores e sem exposição de PII de consumidores.
        </p>
      </div>

      <div className="space-y-3">
        {(usersQuery.data ?? []).map((u) => (
          <div key={u.id} className={`rounded-xl border p-4 ${surfaceClass}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-bold">
                  {u.full_name || u.email}{' '}
                  {u.is_superadmin ? (
                    <span className="ml-1 rounded-full bg-indigo-500/20 px-2 py-0.5 text-[10px] font-semibold text-indigo-300">
                      SuperAdmin
                    </span>
                  ) : null}
                </p>
                <p className={`text-xs ${mutedClass}`}>{u.email}</p>
              </div>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  u.has_mfa
                    ? 'bg-emerald-500/15 text-emerald-300'
                    : 'bg-amber-500/15 text-amber-300'
                }`}
              >
                {u.has_mfa ? (
                  <ShieldCheck className="h-3.5 w-3.5" />
                ) : (
                  <ShieldOff className="h-3.5 w-3.5" />
                )}
                <span>{u.has_mfa ? 'MFA Ativo' : 'Sem MFA'}</span>
              </span>
            </div>

            {u.memberships.length > 0 ? (
              <div className="mt-3 flex flex-wrap gap-2">
                {u.memberships.map((m) => (
                  <div
                    key={`${u.id}-${m.tenant_id}`}
                    className="flex items-center gap-2 rounded-lg border border-inherit px-2.5 py-1.5 text-xs"
                  >
                    <span>
                      {m.tenant_name} ({m.role})
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        void memberMutation.mutateAsync({
                          action: m.is_active ? 'revoke' : 'activate',
                          tenantId: m.tenant_id,
                          userId: u.id,
                        })
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-400 hover:underline"
                    >
                      <UserX className="h-3 w-3" />
                      <span>{m.is_active ? 'Revogar' : 'Reativar'}</span>
                    </button>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}
