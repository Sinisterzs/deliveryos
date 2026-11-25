import { useState } from 'react';
import { getSupabaseClient } from '@/lib/supabase';
import { useAdminContext } from '@/features/admin/admin-context';

export function AdminSettingsPage() {
  const { tenant, subscriptionStatus, canManageSettings, refetchTenant } =
    useAdminContext();
  const supabase = getSupabaseClient();

  const [name, setName] = useState(tenant?.name ?? '');
  const [phone, setPhone] = useState(tenant?.contact_phone ?? '');
  const [whatsapp, setWhatsapp] = useState(tenant?.whatsapp_number ?? '');
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  if (!tenant) return null;

  const handleToggleOpen = async () => {
    if (!supabase || !canManageSettings) return;
    await supabase
      .from('tenants')
      .update({ is_manually_open: !tenant.is_manually_open })
      .eq('id', tenant.id);
    await refetchTenant();
  };

  const handleSave = async () => {
    if (!supabase || !canManageSettings) return;
    await supabase
      .from('tenants')
      .update({
        name: name.trim() || tenant.name,
        contact_phone: phone.trim(),
        whatsapp_number: whatsapp.trim(),
      })
      .eq('id', tenant.id);
    setSavedMsg('Configurações salvas.');
    await refetchTenant();
  };

  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-extrabold tracking-tight">
        Configurações do Estabelecimento
      </h1>

      {/* Bloqueios da plataforma vs abertura operacional */}
      <section className="rounded-xl border border-[#2a2a32] bg-[#16161a] p-5 text-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold">Abertura operacional da loja</p>
            <p className="text-[#a1a1aa]">
              Controla se a loja está aberta ou fechada para o consumidor.
            </p>
          </div>
          {canManageSettings ? (
            <button
              type="button"
              onClick={() => void handleToggleOpen()}
              className={`rounded-lg px-4 py-2 font-semibold text-white ${
                tenant.is_manually_open ? 'bg-emerald-600' : 'bg-zinc-600'
              }`}
            >
              {tenant.is_manually_open ? 'Aberta (Fechar)' : 'Fechada (Abrir)'}
            </button>
          ) : null}
        </div>

        <div className="border-t border-[#2a2a32] pt-3 text-[#a1a1aa]">
          <p>
            Status da assinatura na plataforma:{' '}
            <strong className="text-white">{subscriptionStatus ?? '—'}</strong>
          </p>
          <p>
            Recebimento de pedidos habilitado pela plataforma:{' '}
            <strong className="text-white">
              {tenant.accepting_orders ? 'Sim' : 'Não (bloqueio da plataforma)'}
            </strong>
          </p>
        </div>
      </section>

      {savedMsg ? (
        <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-200">
          {savedMsg}
        </div>
      ) : null}

      <section className="space-y-4 rounded-xl border border-[#2a2a32] bg-[#16161a] p-5 text-xs">
        <div>
          <label className="block text-[#a1a1aa]">Nome comercial</label>
          <input
            type="text"
            disabled={!canManageSettings}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[#2a2a32] bg-[#0c0c0e] px-3 py-2 text-sm text-white"
          />
        </div>
        <div>
          <label className="block text-[#a1a1aa]">Telefone</label>
          <input
            type="text"
            disabled={!canManageSettings}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[#2a2a32] bg-[#0c0c0e] px-3 py-2 text-sm text-white"
          />
        </div>
        <div>
          <label className="block text-[#a1a1aa]">WhatsApp</label>
          <input
            type="text"
            disabled={!canManageSettings}
            value={whatsapp}
            onChange={(e) => setWhatsapp(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[#2a2a32] bg-[#0c0c0e] px-3 py-2 text-sm text-white"
          />
        </div>
        {canManageSettings ? (
          <button
            type="button"
            onClick={() => void handleSave()}
            className="rounded-lg bg-[#dc2626] px-4 py-2 text-xs font-semibold text-white hover:bg-[#b91c1c]"
          >
            Salvar configurações
          </button>
        ) : null}
      </section>
    </div>
  );
}
