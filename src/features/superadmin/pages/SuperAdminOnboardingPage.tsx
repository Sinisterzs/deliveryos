import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Check, CheckCircle2, ChevronLeft, ChevronRight, Copy } from 'lucide-react';
import { getSupabaseClient } from '@/lib/supabase';
import { useSuperAdminContext } from '@/features/superadmin/superadmin-context';

const STEPS = [
  'Informações comerciais',
  'Identidade visual',
  'Configuração operacional',
  'Proprietário',
  'Assinatura',
  'Revisão',
];

function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function SuperAdminOnboardingPage() {
  const supabase = getSupabaseClient();
  const queryClient = useQueryClient();
  const { surfaceClass, mutedClass, inputClass } = useSuperAdminContext();

  const [step, setStep] = useState(0);
  const [createdResult, setCreatedResult] = useState<{
    slug: string;
    invite_token: string | null;
  } | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);

  // Etapa 1
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [businessType, setBusinessType] = useState('pizzaria');
  const [addressFull, setAddressFull] = useState('');
  const [addressCity, setAddressCity] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [isDemo, setIsDemo] = useState(true);

  // Etapa 2
  const [logoUrl, setLogoUrl] = useState('');
  const [bannerUrl, setBannerUrl] = useState('');
  const [primaryColor, setPrimaryColor] = useState('#E52535');
  const [secondaryColor, setSecondaryColor] = useState('#1C1C1C');
  const [storeTheme, setStoreTheme] = useState<'dark' | 'light'>('dark');

  // Etapa 3
  const [hoursDisplay, setHoursDisplay] = useState('18h às 23h30');
  const [pickupEnabled, setPickupEnabled] = useState(true);
  const [templateSlug, setTemplateSlug] = useState('pizzaria');
  const [defaultNeighborhood, setDefaultNeighborhood] = useState('Centro');
  const [defaultFeeReais, setDefaultFeeReais] = useState('8.00');

  // Etapa 4
  const [ownerName, setOwnerName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');

  // Etapa 5
  const [planId, setPlanId] = useState('');
  const [monthlyReais, setMonthlyReais] = useState('197.00');
  const [setupReais, setSetupReais] = useState('497.00');
  const [trialDays, setTrialDays] = useState('14');

  const plansQuery = useQuery({
    queryKey: ['superadmin-plans'],
    enabled: Boolean(supabase),
    queryFn: async () => {
      if (!supabase) return [];
      const { data, error } = await supabase
        .from('plans')
        .select('*')
        .eq('is_active', true)
        .order('sort_order');
      if (error) throw new Error(error.message);
      return data ?? [];
    },
  });

  const templatesQuery = useQuery({
    queryKey: ['superadmin-templates'],
    enabled: Boolean(supabase),
    queryFn: async () => {
      if (!supabase) return [];
      const { data, error } = await supabase
        .from('menu_templates')
        .select('id, slug, name, business_type, description')
        .eq('is_active', true);
      if (error) throw new Error(error.message);
      return data ?? [];
    },
  });

  const onboardMutation = useMutation({
    mutationFn: async () => {
      if (!supabase) throw new Error('Supabase não configurado');
      const { data, error } = await supabase.rpc('superadmin_onboard_tenant', {
        p_payload: {
          name,
          slug,
          business_type: businessType,
          is_demo: isDemo,
          address_full: addressFull,
          address_city: addressCity,
          contact_phone: contactPhone,
          whatsapp_number: whatsappNumber,
          contact_email: contactEmail,
          logo_url: logoUrl || null,
          banner_url: bannerUrl || null,
          theme_config: {
            primaryColor,
            secondaryColor,
            theme: storeTheme,
          },
          hours_display: hoursDisplay,
          pickup_enabled: pickupEnabled,
          menu_template_slug: templateSlug,
          delivery_zones: defaultNeighborhood.trim()
            ? [
                {
                  neighborhood: defaultNeighborhood.trim(),
                  fee_cents: Math.round(Number(defaultFeeReais || 0) * 100),
                },
              ]
            : [],
          owner_name: ownerName,
          owner_email: ownerEmail,
          plan_id: planId || null,
          monthly_price_cents: Math.round(Number(monthlyReais || 0) * 100),
          setup_fee_cents: Math.round(Number(setupReais || 0) * 100),
          trial_days: Number(trialDays || 0),
        },
      });
      if (error) throw new Error(error.message);
      return data as unknown as { slug: string; invite_token: string | null };
    },
    onSuccess: (res) => {
      setCreatedResult(res);
      void queryClient.invalidateQueries({ queryKey: ['superadmin-tenants'] });
      void queryClient.invalidateQueries({ queryKey: ['superadmin-metrics'] });
    },
  });

  if (createdResult) {
    const inviteUrl = createdResult.invite_token
      ? `${window.location.origin}/convite/${createdResult.invite_token}`
      : null;

    return (
      <div className={`mx-auto max-w-xl rounded-xl border p-6 ${surfaceClass}`}>
        <CheckCircle2 className="h-10 w-10 text-emerald-400" />
        <h1 className="mt-3 text-xl font-bold">
          Estabelecimento criado com sucesso
        </h1>
        <p className={`mt-1 text-sm ${mutedClass}`}>
          O estabelecimento iniciou com <strong>accepting_orders = false</strong>{' '}
          por segurança.
        </p>

        <div className="mt-5 space-y-3 text-xs">
          <div className="rounded-lg border border-inherit p-3">
            <p className={mutedClass}>Loja pública</p>
            <Link
              to={`/loja/${createdResult.slug}`}
              target="_blank"
              className="font-semibold text-indigo-400 underline"
            >
              /loja/{createdResult.slug}
            </Link>
          </div>
          <div className="rounded-lg border border-inherit p-3">
            <p className={mutedClass}>Painel administrativo</p>
            <Link
              to={`/admin/${createdResult.slug}`}
              target="_blank"
              className="font-semibold text-indigo-400 underline"
            >
              /admin/{createdResult.slug}
            </Link>
          </div>
          {inviteUrl ? (
            <div className="rounded-lg border border-inherit p-3">
              <p className={mutedClass}>Convite seguro do proprietário (7 dias)</p>
              <div className="mt-1 flex items-center justify-between gap-2">
                <code className="truncate text-[11px]">{inviteUrl}</code>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(inviteUrl);
                    setCopiedInvite(true);
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded border border-inherit px-2 py-1"
                >
                  {copiedInvite ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>Copiar</span>
                </button>
              </div>
            </div>
          ) : null}
        </div>

        <div className="mt-6 flex gap-2">
          <Link
            to="/superadmin/estabelecimentos"
            className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white"
          >
            Ver estabelecimentos
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight">
          Onboarding de Estabelecimento
        </h1>
        <p className={`text-xs ${mutedClass}`}>
          Etapa {step + 1} de {STEPS.length}: {STEPS[step]}
        </p>
      </div>

      <div className="grid grid-cols-6 gap-1.5">
        {STEPS.map((label, idx) => (
          <div
            key={label}
            className={`h-1.5 rounded-full ${
              idx <= step ? 'bg-indigo-600' : 'bg-slate-700/50'
            }`}
          />
        ))}
      </div>

      {onboardMutation.isError ? (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
          {onboardMutation.error instanceof Error
            ? onboardMutation.error.message
            : 'Falha ao criar estabelecimento.'}
        </div>
      ) : null}

      <div className={`rounded-xl border p-5 ${surfaceClass}`}>
        {step === 0 ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-xs font-medium">
              Nome comercial *
              <input
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (!slug) setSlug(slugify(e.target.value));
                }}
                placeholder="Ex: Bella Massa Demo"
                className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm ${inputClass}`}
              />
            </label>
            <label className="text-xs font-medium">
              Slug exclusivo *
              <input
                type="text"
                value={slug}
                onChange={(e) => setSlug(slugify(e.target.value))}
                placeholder="ex: bella-massa-demo"
                className={`mt-1 w-full rounded-lg border px-3 py-2 font-mono text-sm ${inputClass}`}
              />
            </label>
            <label className="text-xs font-medium">
              Tipo de estabelecimento
              <select
                value={businessType}
                onChange={(e) => setBusinessType(e.target.value)}
                className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm ${inputClass}`}
              >
                <option value="pizzaria">Pizzaria</option>
                <option value="hamburgueria">Hamburgueria</option>
                <option value="restaurante">Restaurante</option>
              </select>
            </label>
            <label className="text-xs font-medium">
              Cidade / UF
              <input
                type="text"
                value={addressCity}
                onChange={(e) => setAddressCity(e.target.value)}
                placeholder="Camboriú/SC"
                className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm ${inputClass}`}
              />
            </label>
            <label className="text-xs font-medium sm:col-span-2">
              Endereço completo
              <input
                type="text"
                value={addressFull}
                onChange={(e) => setAddressFull(e.target.value)}
                className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm ${inputClass}`}
              />
            </label>
            <label className="text-xs font-medium">
              Telefone
              <input
                type="text"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm ${inputClass}`}
              />
            </label>
            <label className="text-xs font-medium">
              WhatsApp
              <input
                type="text"
                value={whatsappNumber}
                onChange={(e) => setWhatsappNumber(e.target.value)}
                className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm ${inputClass}`}
              />
            </label>
            <label className="text-xs font-medium sm:col-span-2">
              E-mail comercial
              <input
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm ${inputClass}`}
              />
            </label>
            <label className="flex items-center gap-2 text-xs sm:col-span-2">
              <input
                type="checkbox"
                checked={isDemo}
                onChange={(e) => setIsDemo(e.target.checked)}
              />
              <span>Ambiente demonstrativo (`is_demo = true`)</span>
            </label>
          </div>
        ) : null}

        {step === 1 ? (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="text-xs font-medium">
                URL do Logotipo (opcional)
                <input
                  type="url"
                  value={logoUrl}
                  onChange={(e) => setLogoUrl(e.target.value)}
                  className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm ${inputClass}`}
                />
              </label>
              <label className="text-xs font-medium">
                URL do Banner (opcional)
                <input
                  type="url"
                  value={bannerUrl}
                  onChange={(e) => setBannerUrl(e.target.value)}
                  className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm ${inputClass}`}
                />
              </label>
              <label className="text-xs font-medium">
                Cor principal
                <input
                  type="color"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  className="mt-1 block h-10 w-full rounded border border-inherit bg-transparent"
                />
              </label>
              <label className="text-xs font-medium">
                Cor secundária
                <input
                  type="color"
                  value={secondaryColor}
                  onChange={(e) => setSecondaryColor(e.target.value)}
                  className="mt-1 block h-10 w-full rounded border border-inherit bg-transparent"
                />
              </label>
            </div>
            <div className="rounded-lg border border-inherit p-4">
              <p className={`text-xs ${mutedClass}`}>Pré-visualização da loja</p>
              <div
                className="mt-2 flex items-center justify-between rounded-lg p-3 text-white"
                style={{ backgroundColor: secondaryColor }}
              >
                <span className="font-bold">{name || 'Nome da Loja'}</span>
                <span
                  className="rounded px-2.5 py-1 text-xs font-semibold"
                  style={{ backgroundColor: primaryColor }}
                >
                  {storeTheme === 'dark' ? 'Tema Escuro' : 'Tema Claro'}
                </span>
              </div>
              <button
                type="button"
                onClick={() =>
                  setStoreTheme((t) => (t === 'dark' ? 'light' : 'dark'))
                }
                className="mt-2 text-xs underline"
              >
                Alternar tema da vitrine
              </button>
            </div>
          </div>
        ) : null}

        {step === 2 ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-xs font-medium">
              Horário de funcionamento
              <input
                type="text"
                value={hoursDisplay}
                onChange={(e) => setHoursDisplay(e.target.value)}
                className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm ${inputClass}`}
              />
            </label>
            <label className="text-xs font-medium">
              Modelo inicial de cardápio
              <select
                value={templateSlug}
                onChange={(e) => setTemplateSlug(e.target.value)}
                className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm ${inputClass}`}
              >
                {(templatesQuery.data ?? []).map((tpl) => (
                  <option key={tpl.slug} value={tpl.slug}>
                    {tpl.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium">
              Bairro inicial de entrega
              <input
                type="text"
                value={defaultNeighborhood}
                onChange={(e) => setDefaultNeighborhood(e.target.value)}
                className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm ${inputClass}`}
              />
            </label>
            <label className="text-xs font-medium">
              Taxa de entrega (R$)
              <input
                type="number"
                step="0.01"
                value={defaultFeeReais}
                onChange={(e) => setDefaultFeeReais(e.target.value)}
                className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm ${inputClass}`}
              />
            </label>
            <label className="flex items-center gap-2 text-xs sm:col-span-2">
              <input
                type="checkbox"
                checked={pickupEnabled}
                onChange={(e) => setPickupEnabled(e.target.checked)}
              />
              <span>Permitir retirada no balcão</span>
            </label>
          </div>
        ) : null}

        {step === 3 ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-xs font-medium">
              Nome do proprietário
              <input
                type="text"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm ${inputClass}`}
              />
            </label>
            <label className="text-xs font-medium">
              E-mail do proprietário (convite seguro)
              <input
                type="email"
                value={ownerEmail}
                onChange={(e) => setOwnerEmail(e.target.value)}
                placeholder="dono@estabelecimento.com"
                className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm ${inputClass}`}
              />
            </label>
            <p className={`text-xs sm:col-span-2 ${mutedClass}`}>
              Será gerado um convite único com expiração de 7 dias para criação
              de senha e vínculo administrativo com papel <code>owner</code>.
            </p>
          </div>
        ) : null}

        {step === 4 ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-xs font-medium sm:col-span-2">
              Plano comercial
              <select
                value={planId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setPlanId(nextId);
                  const found = (plansQuery.data ?? []).find(
                    (p) => p.id === nextId,
                  );
                  if (found) {
                    setMonthlyReais((found.monthly_price_cents / 100).toFixed(2));
                    setSetupReais((found.setup_fee_cents / 100).toFixed(2));
                  }
                }}
                className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm ${inputClass}`}
              >
                <option value="">Selecionar plano...</option>
                {(plansQuery.data ?? []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} (R$ {(p.monthly_price_cents / 100).toFixed(2)}/mês)
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium">
              Valor mensal negociado (R$)
              <input
                type="number"
                step="0.01"
                value={monthlyReais}
                onChange={(e) => setMonthlyReais(e.target.value)}
                className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm ${inputClass}`}
              />
            </label>
            <label className="text-xs font-medium">
              Taxa de implantação (R$)
              <input
                type="number"
                step="0.01"
                value={setupReais}
                onChange={(e) => setSetupReais(e.target.value)}
                className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm ${inputClass}`}
              />
            </label>
            <label className="text-xs font-medium">
              Período de demonstração (dias, 0 = ativo imediato)
              <input
                type="number"
                min={0}
                value={trialDays}
                onChange={(e) => setTrialDays(e.target.value)}
                className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm ${inputClass}`}
              />
            </label>
          </div>
        ) : null}

        {step === 5 ? (
          <div className="space-y-3 text-xs">
            <h2 className="text-sm font-bold">Resumo do cadastro</h2>
            <p>
              <strong>Estabelecimento:</strong> {name} (/{slug})
            </p>
            <p>
              <strong>Cardápio inicial:</strong> {templateSlug}
            </p>
            <p>
              <strong>Proprietário convidado:</strong>{' '}
              {ownerEmail || 'Nenhum convite informado'}
            </p>
            <p>
              <strong>Assinatura:</strong> R$ {monthlyReais}/mês · Implantação R${' '}
              {setupReais} · Teste: {trialDays} dias
            </p>
            <p className={mutedClass}>
              A loja será criada com <code>accepting_orders = false</code>.
            </p>
          </div>
        ) : null}
      </div>

      <div className="flex items-center justify-between">
        <button
          type="button"
          disabled={step === 0}
          onClick={() => setStep((s) => Math.max(0, s - 1))}
          className="inline-flex items-center gap-1 rounded-lg border border-inherit px-4 py-2 text-xs font-semibold disabled:opacity-40"
        >
          <ChevronLeft className="h-4 w-4" />
          <span>Voltar</span>
        </button>

        {step < STEPS.length - 1 ? (
          <button
            type="button"
            disabled={step === 0 && (!name.trim() || !slug.trim())}
            onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
            className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-40"
          >
            <span>Próximo</span>
            <ChevronRight className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            disabled={onboardMutation.isPending}
            onClick={() => void onboardMutation.mutateAsync()}
            className="rounded-lg bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            {onboardMutation.isPending
              ? 'Criando estabelecimento...'
              : 'Confirmar e criar estabelecimento'}
          </button>
        )}
      </div>
    </div>
  );
}
