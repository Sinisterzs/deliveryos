import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Lock } from 'lucide-react';
import { getSupabaseClient } from '@/lib/supabase';
import { useSuperAdminContext } from '@/features/superadmin/superadmin-context';

export function SuperAdminAuditPage() {
  const supabase = getSupabaseClient();
  const { surfaceClass, mutedClass, inputClass } = useSuperAdminContext();
  const [search, setSearch] = useState('');

  const logsQuery = useQuery({
    queryKey: ['superadmin-audit-logs'],
    enabled: Boolean(supabase),
    queryFn: async () => {
      if (!supabase) return [];
      const { data, error } = await supabase
        .from('audit_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100);
      if (error) throw new Error(error.message);
      return data ?? [];
    },
  });

  const filtered = useMemo(() => {
    const list = logsQuery.data ?? [];
    if (!search.trim()) return list;
    const q = search.toLowerCase();
    return list.filter(
      (l) =>
        l.action.toLowerCase().includes(q) ||
        l.entity_type.toLowerCase().includes(q),
    );
  }, [logsQuery.data, search]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">
            Auditoria Imutável
          </h1>
          <p className={`text-xs ${mutedClass}`}>
            Registros protegidos contra edição ou exclusão. Sem senhas ou
            tokens secretos.
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full border border-inherit px-3 py-1 text-xs font-medium text-emerald-400">
          <Lock className="h-3.5 w-3.5" />
          <span>Append-only</span>
        </span>
      </div>

      <input
        type="text"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Filtrar por ação ou entidade..."
        className={`w-full max-w-sm rounded-lg border px-3 py-2 text-sm ${inputClass}`}
      />

      <div className="space-y-2">
        {filtered.map((log) => (
          <div
            key={log.id}
            className={`rounded-xl border p-3.5 text-xs ${surfaceClass}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono font-bold text-indigo-400">
                {log.action}
              </span>
              <span className={mutedClass}>
                {new Date(log.created_at).toLocaleString('pt-BR')}
              </span>
            </div>
            <p className={`mt-1 ${mutedClass}`}>
              Entidade: {log.entity_type} · ID: {log.entity_id ?? '—'}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
