import { useState } from 'react';
import { Edit3, Plus, Save, X } from 'lucide-react';
import { formatCurrencyFromCents } from '@/lib/format';
import {
  formatCentsToReaisInput,
  parseReaisToCents,
  slugifyCatalogName,
  validatePizzaSizeInput,
} from '@/lib/menu-validation';
import { getSupabaseClient } from '@/lib/supabase';
import type { Database } from '@/types/database';

type CategoryRow = Database['public']['Tables']['categories']['Row'];
type SizeRow = Database['public']['Tables']['pizza_sizes']['Row'];
type FlavorRow = Database['public']['Tables']['pizza_flavors']['Row'];
type CrustRow = Database['public']['Tables']['crusts']['Row'];
type ExtraRow = Database['public']['Tables']['extras']['Row'];

interface CommonProps {
  tenantId: string;
  canManageCatalog: boolean;
  surfaceClass: string;
  mutedClass: string;
  inputClass: string;
  onChanged: (msg: string) => Promise<void>;
  onError: (msg: string) => void;
}

export function CategoriesManager({
  tenantId,
  categories,
  canManageCatalog,
  surfaceClass,
  mutedClass,
  inputClass,
  onChanged,
  onError,
}: CommonProps & { categories: CategoryRow[] }) {
  const supabase = getSupabaseClient();
  const [editing, setEditing] = useState<CategoryRow | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [sortOrder, setSortOrder] = useState('0');
  const [busy, setBusy] = useState(false);

  const reset = () => {
    setEditing(null);
    setName('');
    setDescription('');
    setSortOrder('0');
  };

  const handleSave = async () => {
    if (!supabase || !canManageCatalog || busy) return;
    if (!name.trim()) {
      onError('Informe o nome da categoria.');
      return;
    }
    setBusy(true);
    try {
      const payload = {
        tenant_id: tenantId,
        name: name.trim(),
        description: description.trim() || null,
        sort_order: Number.parseInt(sortOrder, 10) || 0,
      };
      if (editing) {
        const { error } = await supabase
          .from('categories')
          .update(payload)
          .eq('id', editing.id);
        if (error) throw new Error(error.message);
        reset();
        await onChanged('Categoria atualizada.');
      } else {
        const slug = `${slugifyCatalogName(name)}-${Date.now().toString(36)}`;
        const { error } = await supabase
          .from('categories')
          .insert({ ...payload, slug });
        if (error) throw new Error(error.message);
        reset();
        await onChanged('Categoria criada.');
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Erro ao salvar categoria.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggle = async (c: CategoryRow) => {
    if (!supabase || !canManageCatalog || busy) return;
    if (
      c.is_available &&
      !window.confirm(`Desativar a categoria "${c.name}" na vitrine?`)
    ) {
      return;
    }
    await supabase
      .from('categories')
      .update({ is_available: !c.is_available })
      .eq('id', c.id);
    await onChanged(
      c.is_available ? 'Categoria desativada.' : 'Categoria ativada.',
    );
  };

  return (
    <div className="space-y-4 text-xs">
      {canManageCatalog ? (
        <div className={`rounded-xl border p-4 space-y-3 ${surfaceClass}`}>
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">
              {editing ? `Editando: ${editing.name}` : 'Nova categoria'}
            </h2>
            {editing ? (
              <button
                type="button"
                onClick={reset}
                className="inline-flex items-center gap-1 text-xs text-[#a1a1aa] hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
                Cancelar
              </button>
            ) : null}
          </div>
          <div className="grid gap-2 sm:grid-cols-4">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nome da categoria"
              className={`rounded-lg border px-3 py-2 ${inputClass}`}
            />
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Descrição (opcional)"
              className={`sm:col-span-2 rounded-lg border px-3 py-2 ${inputClass}`}
            />
            <div className="flex gap-2">
              <input
                type="number"
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
                placeholder="Ordem"
                className={`w-20 rounded-lg border px-2 py-2 ${inputClass}`}
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSave()}
                className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-[#dc2626] px-3 py-2 font-semibold text-white disabled:opacity-50"
              >
                {editing ? <Save className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                <span>{editing ? 'Salvar' : 'Adicionar'}</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <ul className="space-y-2">
        {categories.map((c) => (
          <li
            key={c.id}
            className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 ${surfaceClass}`}
          >
            <div>
              <span className="font-bold">{c.name}</span>
              <span className={`ml-2 ${mutedClass}`}>Ordem: {c.sort_order}</span>
            </div>
            {canManageCatalog ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditing(c);
                    setName(c.name);
                    setDescription(c.description ?? '');
                    setSortOrder(String(c.sort_order));
                  }}
                  className="inline-flex items-center gap-1 rounded border border-inherit px-2.5 py-1 hover:border-[#dc2626]"
                >
                  <Edit3 className="h-3 w-3" />
                  Editar
                </button>
                <button
                  type="button"
                  onClick={() => void handleToggle(c)}
                  className={`rounded px-2.5 py-1 font-semibold ${
                    c.is_available
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'bg-zinc-700 text-zinc-300'
                  }`}
                >
                  {c.is_available ? 'Ativa' : 'Inativa'}
                </button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SizesManager({
  tenantId,
  sizes,
  canManageCatalog,
  surfaceClass,
  mutedClass,
  inputClass,
  onChanged,
  onError,
}: CommonProps & { sizes: SizeRow[] }) {
  const supabase = getSupabaseClient();
  const [editing, setEditing] = useState<SizeRow | null>(null);
  const [name, setName] = useState('');
  const [diameter, setDiameter] = useState('30');
  const [slices, setSlices] = useState('8');
  const [maxFlavors, setMaxFlavors] = useState('2');
  const [priceReais, setPriceReais] = useState('50,00');
  const [sortOrder, setSortOrder] = useState('0');
  const [busy, setBusy] = useState(false);

  const reset = () => {
    setEditing(null);
    setName('');
    setDiameter('30');
    setSlices('8');
    setMaxFlavors('2');
    setPriceReais('50,00');
    setSortOrder('0');
  };

  const handleSave = async () => {
    if (!supabase || !canManageCatalog || busy) return;
    const priceCents = parseReaisToCents(priceReais);
    const err = validatePizzaSizeInput({
      name,
      diameterCm: Number.parseInt(diameter, 10),
      slices: Number.parseInt(slices, 10),
      maxFlavors: Number.parseInt(maxFlavors, 10),
      startingPriceCents: priceCents,
    });
    if (err || priceCents === null) {
      onError(err ?? 'Dados inválidos.');
      return;
    }

    setBusy(true);
    try {
      const payload = {
        tenant_id: tenantId,
        name: name.trim(),
        diameter_cm: Number.parseInt(diameter, 10),
        slices: Number.parseInt(slices, 10),
        max_flavors: Number.parseInt(maxFlavors, 10),
        starting_price_cents: priceCents,
        sort_order: Number.parseInt(sortOrder, 10) || 0,
      };
      if (editing) {
        const { error } = await supabase
          .from('pizza_sizes')
          .update(payload)
          .eq('id', editing.id);
        if (error) throw new Error(error.message);
        reset();
        await onChanged('Tamanho atualizado.');
      } else {
        const slug = `${slugifyCatalogName(name)}-${Date.now().toString(36)}`;
        const { error } = await supabase
          .from('pizza_sizes')
          .insert({ ...payload, slug });
        if (error) throw new Error(error.message);
        reset();
        await onChanged('Tamanho criado.');
      }
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Erro ao salvar tamanho.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggle = async (s: SizeRow) => {
    if (!supabase || !canManageCatalog) return;
    await supabase
      .from('pizza_sizes')
      .update({ is_available: !s.is_available })
      .eq('id', s.id);
    await onChanged(
      s.is_available ? 'Tamanho pausado.' : 'Tamanho ativado.',
    );
  };

  return (
    <div className="space-y-4 text-xs">
      {canManageCatalog ? (
        <div className={`rounded-xl border p-4 space-y-3 ${surfaceClass}`}>
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">
              {editing ? `Editando: ${editing.name}` : 'Novo tamanho de pizza'}
            </h2>
            {editing ? (
              <button
                type="button"
                onClick={reset}
                className="inline-flex items-center gap-1 text-[#a1a1aa] hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
                Cancelar
              </button>
            ) : null}
          </div>
          <div className="grid gap-2 sm:grid-cols-6">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nome (ex: Grande)"
              className={`sm:col-span-2 rounded-lg border px-3 py-2 ${inputClass}`}
            />
            <input
              type="number"
              value={diameter}
              onChange={(e) => setDiameter(e.target.value)}
              placeholder="cm"
              className={`rounded-lg border px-3 py-2 ${inputClass}`}
            />
            <input
              type="number"
              value={slices}
              onChange={(e) => setSlices(e.target.value)}
              placeholder="Fatias"
              className={`rounded-lg border px-3 py-2 ${inputClass}`}
            />
            <input
              type="number"
              value={maxFlavors}
              onChange={(e) => setMaxFlavors(e.target.value)}
              placeholder="Máx. sabores"
              className={`rounded-lg border px-3 py-2 ${inputClass}`}
            />
            <input
              type="text"
              value={priceReais}
              onChange={(e) => setPriceReais(e.target.value)}
              placeholder="Preço base (R$)"
              className={`rounded-lg border px-3 py-2 ${inputClass}`}
            />
          </div>
          <div className="flex items-center justify-end gap-2">
            <input
              type="number"
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
              placeholder="Ordem"
              className={`w-20 rounded-lg border px-2 py-2 ${inputClass}`}
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSave()}
              className="inline-flex items-center gap-1 rounded-lg bg-[#dc2626] px-4 py-2 font-semibold text-white disabled:opacity-50"
            >
              {editing ? <Save className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              <span>{editing ? 'Salvar' : 'Adicionar tamanho'}</span>
            </button>
          </div>
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {sizes.map((s) => (
          <div key={s.id} className={`rounded-xl border p-4 space-y-2 ${surfaceClass}`}>
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm font-bold">{s.name}</p>
                <p className={mutedClass}>
                  {s.diameter_cm} cm • {s.slices} fatias • Até {s.max_flavors} sabores
                </p>
              </div>
              <span className="font-bold tabular-nums">
                {formatCurrencyFromCents(s.starting_price_cents)}
              </span>
            </div>
            {canManageCatalog ? (
              <div className="flex items-center justify-between border-t border-inherit pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditing(s);
                    setName(s.name);
                    setDiameter(String(s.diameter_cm));
                    setSlices(String(s.slices));
                    setMaxFlavors(String(s.max_flavors));
                    setPriceReais(formatCentsToReaisInput(s.starting_price_cents));
                    setSortOrder(String(s.sort_order));
                  }}
                  className="inline-flex items-center gap-1 hover:text-[#dc2626]"
                >
                  <Edit3 className="h-3 w-3" />
                  Editar
                </button>
                <button
                  type="button"
                  onClick={() => void handleToggle(s)}
                  className={`rounded px-2 py-0.5 font-semibold ${
                    s.is_available
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'bg-zinc-700 text-zinc-300'
                  }`}
                >
                  {s.is_available ? 'Ativo' : 'Pausado'}
                </button>
              </div>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}

export function FlavorsManager({
  tenantId,
  flavors,
  canManageCatalog,
  surfaceClass,
  mutedClass,
  inputClass,
  onChanged,
  onError,
}: CommonProps & { flavors: FlavorRow[] }) {
  const supabase = getSupabaseClient();
  const [editing, setEditing] = useState<FlavorRow | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [flavorType, setFlavorType] = useState<'savory' | 'sweet'>('savory');
  const [categoryLabel, setCategoryLabel] = useState('Tradicional');
  const [sortOrder, setSortOrder] = useState('0');
  const [busy, setBusy] = useState(false);

  const reset = () => {
    setEditing(null);
    setName('');
    setDescription('');
    setFlavorType('savory');
    setCategoryLabel('Tradicional');
    setSortOrder('0');
  };

  const handleSave = async () => {
    if (!supabase || !canManageCatalog || busy) return;
    if (!name.trim()) {
      onError('Informe o nome do sabor.');
      return;
    }
    setBusy(true);
    try {
      const payload = {
        tenant_id: tenantId,
        name: name.trim(),
        description: description.trim(),
        flavor_type: flavorType,
        category_label: categoryLabel.trim() || 'Tradicional',
        sort_order: Number.parseInt(sortOrder, 10) || 0,
      };
      if (editing) {
        const { error } = await supabase
          .from('pizza_flavors')
          .update(payload)
          .eq('id', editing.id);
        if (error) throw new Error(error.message);
        reset();
        await onChanged('Sabor atualizado.');
      } else {
        const slug = `${slugifyCatalogName(name)}-${Date.now().toString(36)}`;
        const { error } = await supabase
          .from('pizza_flavors')
          .insert({ ...payload, slug });
        if (error) throw new Error(error.message);
        reset();
        await onChanged('Sabor criado.');
      }
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Erro ao salvar sabor.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggle = async (f: FlavorRow) => {
    if (!supabase || !canManageCatalog) return;
    await supabase
      .from('pizza_flavors')
      .update({ is_available: !f.is_available })
      .eq('id', f.id);
    await onChanged(f.is_available ? 'Sabor pausado.' : 'Sabor ativado.');
  };

  return (
    <div className="space-y-4 text-xs">
      {canManageCatalog ? (
        <div className={`rounded-xl border p-4 space-y-3 ${surfaceClass}`}>
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">
              {editing ? `Editando: ${editing.name}` : 'Novo sabor de pizza'}
            </h2>
            {editing ? (
              <button
                type="button"
                onClick={reset}
                className="inline-flex items-center gap-1 text-[#a1a1aa] hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
                Cancelar
              </button>
            ) : null}
          </div>
          <div className="grid gap-2 sm:grid-cols-4">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nome do sabor"
              className={`rounded-lg border px-3 py-2 ${inputClass}`}
            />
            <select
              value={flavorType}
              onChange={(e) =>
                setFlavorType(e.target.value as 'savory' | 'sweet')
              }
              className={`rounded-lg border px-3 py-2 ${inputClass}`}
            >
              <option value="savory">Salgada</option>
              <option value="sweet">Doce</option>
            </select>
            <input
              type="text"
              value={categoryLabel}
              onChange={(e) => setCategoryLabel(e.target.value)}
              placeholder="Rótulo (ex: Tradicional)"
              className={`rounded-lg border px-3 py-2 ${inputClass}`}
            />
            <input
              type="number"
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
              placeholder="Ordem"
              className={`rounded-lg border px-3 py-2 ${inputClass}`}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ingredientes / descrição"
              className={`flex-1 rounded-lg border px-3 py-2 ${inputClass}`}
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSave()}
              className="inline-flex items-center gap-1 rounded-lg bg-[#dc2626] px-4 py-2 font-semibold text-white disabled:opacity-50"
            >
              {editing ? <Save className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              <span>{editing ? 'Salvar' : 'Adicionar sabor'}</span>
            </button>
          </div>
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        {flavors.map((f) => (
          <div key={f.id} className={`rounded-xl border p-4 space-y-2 ${surfaceClass}`}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-sm font-bold">{f.name}</p>
                <p className={mutedClass}>
                  {f.flavor_type === 'sweet' ? 'Doce' : 'Salgada'} •{' '}
                  {f.category_label}
                </p>
              </div>
              {canManageCatalog ? (
                <button
                  type="button"
                  onClick={() => void handleToggle(f)}
                  className={`rounded px-2 py-0.5 font-semibold ${
                    f.is_available
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'bg-zinc-700 text-zinc-300'
                  }`}
                >
                  {f.is_available ? 'Disponível' : 'Pausado'}
                </button>
              ) : null}
            </div>
            {f.description ? <p className={mutedClass}>{f.description}</p> : null}
            {canManageCatalog ? (
              <div className="border-t border-inherit pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditing(f);
                    setName(f.name);
                    setDescription(f.description);
                    setFlavorType(f.flavor_type);
                    setCategoryLabel(f.category_label);
                    setSortOrder(String(f.sort_order));
                  }}
                  className="inline-flex items-center gap-1 hover:text-[#dc2626]"
                >
                  <Edit3 className="h-3 w-3" />
                  Editar
                </button>
              </div>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}

export function SimpleOptionManager({
  table,
  title,
  items,
  tenantId,
  canManageCatalog,
  surfaceClass,
  mutedClass,
  inputClass,
  onChanged,
  onError,
}: CommonProps & {
  table: 'crusts' | 'extras';
  title: string;
  items: Array<CrustRow | ExtraRow>;
}) {
  const supabase = getSupabaseClient();
  const [editing, setEditing] = useState<CrustRow | ExtraRow | null>(null);
  const [name, setName] = useState('');
  const [priceReais, setPriceReais] = useState('0,00');
  const [sortOrder, setSortOrder] = useState('0');
  const [busy, setBusy] = useState(false);

  const reset = () => {
    setEditing(null);
    setName('');
    setPriceReais('0,00');
    setSortOrder('0');
  };

  const handleSave = async () => {
    if (!supabase || !canManageCatalog || busy) return;
    const priceCents = parseReaisToCents(priceReais);
    if (!name.trim() || priceCents === null) {
      onError('Informe nome e preço válido (ex: 8,00).');
      return;
    }
    setBusy(true);
    try {
      const payload = {
        tenant_id: tenantId,
        name: name.trim(),
        price_cents: priceCents,
        sort_order: Number.parseInt(sortOrder, 10) || 0,
      };
      if (editing) {
        const { error } = await supabase
          .from(table)
          .update(payload)
          .eq('id', editing.id);
        if (error) throw new Error(error.message);
        reset();
        await onChanged(`${title} atualizado(a).`);
      } else {
        const { error } = await supabase.from(table).insert(payload);
        if (error) throw new Error(error.message);
        reset();
        await onChanged(`${title} adicionado(a).`);
      }
    } catch (e) {
      onError(e instanceof Error ? e.message : `Erro ao salvar ${title}.`);
    } finally {
      setBusy(false);
    }
  };

  const handleToggle = async (item: CrustRow | ExtraRow) => {
    if (!supabase || !canManageCatalog) return;
    await supabase
      .from(table)
      .update({ is_available: !item.is_available })
      .eq('id', item.id);
    await onChanged(
      item.is_available ? `${title} pausado(a).` : `${title} ativado(a).`,
    );
  };

  return (
    <div className="space-y-4 text-xs">
      {canManageCatalog ? (
        <div className={`flex flex-wrap items-center gap-2 rounded-xl border p-4 ${surfaceClass}`}>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={`Nome (${title})`}
            className={`flex-1 min-w-[180px] rounded-lg border px-3 py-2 ${inputClass}`}
          />
          <input
            type="text"
            value={priceReais}
            onChange={(e) => setPriceReais(e.target.value)}
            placeholder="Preço (R$)"
            className={`w-28 rounded-lg border px-3 py-2 ${inputClass}`}
          />
          <input
            type="number"
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value)}
            placeholder="Ordem"
            className={`w-20 rounded-lg border px-2 py-2 ${inputClass}`}
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1 rounded-lg bg-[#dc2626] px-3.5 py-2 font-semibold text-white disabled:opacity-50"
          >
            {editing ? <Save className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
            <span>{editing ? 'Salvar' : 'Adicionar'}</span>
          </button>
          {editing ? (
            <button
              type="button"
              onClick={reset}
              className="rounded border border-inherit px-2.5 py-2 text-[#a1a1aa]"
            >
              Cancelar
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        {items.map((item) => (
          <div
            key={item.id}
            className={`flex items-center justify-between gap-2 rounded-xl border p-4 ${surfaceClass}`}
          >
            <div>
              <p className="font-bold">{item.name}</p>
              <p className={mutedClass}>
                {formatCurrencyFromCents(item.price_cents)} • Ordem {item.sort_order}
              </p>
            </div>
            {canManageCatalog ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditing(item);
                    setName(item.name);
                    setPriceReais(formatCentsToReaisInput(item.price_cents));
                    setSortOrder(String(item.sort_order));
                  }}
                  className="inline-flex items-center gap-1 rounded border border-inherit px-2 py-1 hover:border-[#dc2626]"
                >
                  <Edit3 className="h-3 w-3" />
                  Editar
                </button>
                <button
                  type="button"
                  onClick={() => void handleToggle(item)}
                  className={`rounded px-2 py-1 font-semibold ${
                    item.is_available
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'bg-zinc-700 text-zinc-300'
                  }`}
                >
                  {item.is_available ? 'Disponível' : 'Pausado'}
                </button>
              </div>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}
