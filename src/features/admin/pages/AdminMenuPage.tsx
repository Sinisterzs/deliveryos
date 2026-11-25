import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ChevronLeft,
  ChevronRight,
  Edit3,
  ImageIcon,
  Plus,
  Search,
  Upload,
  X,
} from 'lucide-react';
import { formatCurrencyFromCents } from '@/lib/format';
import { uploadTenantAsset } from '@/lib/storage';
import { getSupabaseClient } from '@/lib/supabase';
import { useAdminContext } from '@/features/admin/admin-context';
import {
  CategoriesManager,
  FlavorsManager,
  SimpleOptionManager,
  SizesManager,
} from '@/features/admin/components/CatalogEntityManager';
import { FlavorPricesMatrix } from '@/features/admin/components/FlavorPricesMatrix';
import type { Database, ProductKindDb } from '@/types/database';

type MenuTab =
  | 'products'
  | 'categories'
  | 'sizes'
  | 'flavors'
  | 'matrix'
  | 'crusts'
  | 'extras';
type ProductRow = Database['public']['Tables']['products']['Row'];
const PAGE_SIZE = 12;

export function AdminMenuPage() {
  const { tenant, canManageCatalog, refetchTenant, surfaceClass, mutedClass, inputClass } =
    useAdminContext();
  const supabase = getSupabaseClient();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<MenuTab>('products');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [availabilityFilter, setAvailabilityFilter] = useState<
    'all' | 'available' | 'sold_out' | 'inactive'
  >('all');
  const [page, setPage] = useState(1);

  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Modal de Produto
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductRow | null>(null);
  const [prodName, setProdName] = useState('');
  const [prodDesc, setProdDesc] = useState('');
  const [prodCategoryId, setProdCategoryId] = useState('');
  const [prodPriceReais, setProdPriceReais] = useState('45,00');
  const [prodKind, setProdKind] = useState<ProductKindDb>('standard');
  const [prodBadge, setProdBadge] = useState('');
  const [prodImageUrl, setProdImageUrl] = useState('');
  const [prodAvailable, setProdAvailable] = useState(true);
  const [prodSoldOut, setProdSoldOut] = useState(false);
  const [savingProd, setSavingProd] = useState(false);

  const { data: catalog, isPending } = useQuery({
    queryKey: ['admin-menu-catalog', tenant?.id],
    enabled: Boolean(supabase && tenant?.id),
    queryFn: async () => {
      if (!supabase || !tenant) return null;
      const [cats, prods, sizes, flavors, flavorPrices, crusts, extras] =
        await Promise.all([
          supabase.from('categories').select('*').eq('tenant_id', tenant.id).order('sort_order'),
          supabase.from('products').select('*').eq('tenant_id', tenant.id).order('sort_order'),
          supabase.from('pizza_sizes').select('*').eq('tenant_id', tenant.id).order('sort_order'),
          supabase.from('pizza_flavors').select('*').eq('tenant_id', tenant.id).order('sort_order'),
          supabase.from('flavor_prices').select('*').eq('tenant_id', tenant.id),
          supabase.from('crusts').select('*').eq('tenant_id', tenant.id).order('sort_order'),
          supabase.from('extras').select('*').eq('tenant_id', tenant.id).order('sort_order'),
        ]);
      return {
        categories: cats.data ?? [],
        products: prods.data ?? [],
        sizes: sizes.data ?? [],
        flavors: flavors.data ?? [],
        flavorPrices: flavorPrices.data ?? [],
        crusts: crusts.data ?? [],
        extras: extras.data ?? [],
      };
    },
  });

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ['admin-menu-catalog', tenant?.id] });

  const parseReais = (raw: string) =>
    Math.max(0, Math.round((Number.parseFloat(raw.replace(',', '.')) || 0) * 100));

  const categoryMap = useMemo(
    () => new Map((catalog?.categories ?? []).map((c) => [c.id, c.name])),
    [catalog?.categories],
  );

  const filteredProducts = useMemo(() => {
    const list = catalog?.products ?? [];
    return list.filter((p) => {
      if (search.trim() && !p.name.toLowerCase().includes(search.toLowerCase())) {
        return false;
      }
      if (categoryFilter !== 'all' && p.category_id !== categoryFilter) {
        return false;
      }
      if (availabilityFilter === 'available') return p.is_available && !p.is_sold_out;
      if (availabilityFilter === 'sold_out') return p.is_sold_out;
      if (availabilityFilter === 'inactive') return !p.is_available;
      return true;
    });
  }, [catalog?.products, search, categoryFilter, availabilityFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE));
  const paginatedProducts = filteredProducts.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE,
  );

  const openNewProductModal = () => {
    setEditingProduct(null);
    setProdName('');
    setProdDesc('');
    setProdCategoryId(catalog?.categories[0]?.id ?? '');
    setProdPriceReais('45,00');
    setProdKind('standard');
    setProdBadge('');
    setProdImageUrl('');
    setProdAvailable(true);
    setProdSoldOut(false);
    setProductModalOpen(true);
  };

  const openEditProductModal = (p: ProductRow) => {
    setEditingProduct(p);
    setProdName(p.name);
    setProdDesc(p.description);
    setProdCategoryId(p.category_id);
    setProdPriceReais((p.starting_price_cents / 100).toFixed(2).replace('.', ','));
    setProdKind(p.kind);
    setProdBadge(p.badge ?? '');
    setProdImageUrl(p.image_url);
    setProdAvailable(p.is_available);
    setProdSoldOut(p.is_sold_out);
    setProductModalOpen(true);
  };

  const handleSaveProduct = async () => {
    if (!supabase || !tenant || !canManageCatalog) return;
    if (!prodName.trim() || !prodCategoryId) {
      setErrorMsg('Informe o nome e a categoria do produto.');
      return;
    }
    setSavingProd(true);
    setErrorMsg(null);
    try {
      const payload = {
        tenant_id: tenant.id,
        category_id: prodCategoryId,
        name: prodName.trim(),
        description: prodDesc.trim(),
        starting_price_cents: parseReais(prodPriceReais),
        kind: prodKind,
        badge: prodBadge.trim() || null,
        image_url: prodImageUrl.trim(),
        is_available: prodAvailable,
        is_sold_out: prodSoldOut,
      };
      if (editingProduct) {
        const { error } = await supabase
          .from('products')
          .update(payload)
          .eq('id', editingProduct.id);
        if (error) throw new Error(error.message);
        setFeedback('Produto atualizado com sucesso.');
      } else {
        const slug = `${prodName
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`;
        const { error } = await supabase
          .from('products')
          .insert({ ...payload, slug });
        if (error) throw new Error(error.message);
        setFeedback('Produto cadastrado com sucesso.');
      }
      setProductModalOpen(false);
      await invalidate();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar produto.');
    } finally {
      setSavingProd(false);
    }
  };

  const handleToggleProductSoldOut = async (id: string, current: boolean) => {
    if (!supabase || !canManageCatalog) return;
    await supabase.from('products').update({ is_sold_out: !current }).eq('id', id);
    await invalidate();
  };

  const handleToggleProductActive = async (id: string, current: boolean) => {
    if (!supabase || !canManageCatalog) return;
    await supabase.from('products').update({ is_available: !current }).eq('id', id);
    await invalidate();
  };

  const handleUploadProductImage = async (id: string, file: File) => {
    if (!supabase || !tenant || !canManageCatalog) return;
    const url = await uploadTenantAsset(tenant.id, 'products', file);
    await supabase.from('products').update({ image_url: url }).eq('id', id);
    setFeedback('Imagem atualizada com sucesso.');
    await invalidate();
  };

  const handlePricingRuleChange = async (
    rule: 'highest_flavor' | 'average_flavor',
  ) => {
    if (!supabase || !tenant || !canManageCatalog) return;
    await supabase
      .from('tenants')
      .update({ pizza_pricing_rule: rule })
      .eq('id', tenant.id);
    setFeedback('Regra de precificação de pizzas atualizada.');
    await refetchTenant();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Cardápio</h1>
          <p className={`text-xs ${mutedClass}`}>
            Alterações refletem na vitrine pública preservando pedidos anteriores.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canManageCatalog && tenant ? (
            <label className="flex items-center gap-2 text-xs">
              <span className={mutedClass}>Regra multi-sabor:</span>
              <select
                value={tenant.pizza_pricing_rule}
                onChange={(e) =>
                  void handlePricingRuleChange(
                    e.target.value as 'highest_flavor' | 'average_flavor',
                  )
                }
                className={`rounded-lg border px-2.5 py-2 text-xs ${inputClass}`}
              >
                <option value="highest_flavor">Maior valor entre sabores</option>
                <option value="average_flavor">Média dos sabores</option>
              </select>
            </label>
          ) : null}

          {canManageCatalog ? (
            <button
              type="button"
              onClick={openNewProductModal}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#dc2626] px-4 py-2 text-xs font-semibold text-white hover:bg-[#b91c1c]"
            >
              <Plus className="h-4 w-4" />
              <span>Novo produto</span>
            </button>
          ) : null}
        </div>
      </div>

      {feedback ? (
        <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-300">
          {feedback}
        </div>
      ) : null}

      {errorMsg ? (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
          {errorMsg}
        </div>
      ) : null}

      <div className="flex flex-wrap gap-1.5 border-b border-inherit pb-2">
        {(
          [
            ['products', 'Produtos & Combos'],
            ['categories', 'Categorias'],
            ['sizes', 'Tamanhos'],
            ['flavors', 'Sabores'],
            ['matrix', 'Matriz de preços'],
            ['crusts', 'Bordas'],
            ['extras', 'Adicionais'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`rounded-lg px-3 py-2 text-xs font-semibold ${
              tab === key
                ? 'bg-[#dc2626] text-white'
                : `${surfaceClass} border hover:border-[#dc2626]`
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {isPending ? (
        <div className="grid gap-3 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className={`h-24 animate-pulse rounded-xl border ${surfaceClass}`}
            />
          ))}
        </div>
      ) : null}

      {!isPending && tab === 'products' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Buscar produto por nome..."
                className={`w-full rounded-lg border py-2 pr-3 pl-9 text-xs ${inputClass}`}
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
              className={`rounded-lg border px-3 py-2 text-xs ${inputClass}`}
            >
              <option value="all">Todas as categorias</option>
              {(catalog?.categories ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              value={availabilityFilter}
              onChange={(e) => {
                setAvailabilityFilter(
                  e.target.value as 'all' | 'available' | 'sold_out' | 'inactive',
                );
                setPage(1);
              }}
              className={`rounded-lg border px-3 py-2 text-xs ${inputClass}`}
            >
              <option value="all">Todos os status</option>
              <option value="available">Disponíveis</option>
              <option value="sold_out">Esgotados</option>
              <option value="inactive">Inativos</option>
            </select>
          </div>

          {paginatedProducts.length === 0 ? (
            <div className={`rounded-xl border p-8 text-center text-xs ${surfaceClass}`}>
              <p className={mutedClass}>Nenhum produto encontrado.</p>
              {canManageCatalog ? (
                <button
                  type="button"
                  onClick={openNewProductModal}
                  className="mt-3 rounded-lg bg-[#dc2626] px-4 py-2 font-semibold text-white"
                >
                  Cadastrar primeiro produto
                </button>
              ) : null}
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {paginatedProducts.map((p) => (
                <div
                  key={p.id}
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 text-xs ${surfaceClass}`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    {p.image_url ? (
                      <img
                        src={p.image_url}
                        alt={p.name}
                        className="h-14 w-14 shrink-0 rounded-lg object-cover"
                      />
                    ) : (
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-inherit">
                        <ImageIcon className={`h-5 w-5 ${mutedClass}`} />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold">{p.name}</p>
                      <p className={`truncate text-[11px] ${mutedClass}`}>
                        {categoryMap.get(p.category_id) ?? 'Categoria'} •{' '}
                        <strong className="tabular-nums">
                          {formatCurrencyFromCents(p.starting_price_cents)}
                        </strong>
                      </p>
                    </div>
                  </div>

                  {canManageCatalog ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditProductModal(p)}
                        className="inline-flex items-center gap-1 rounded border border-inherit px-2.5 py-1.5 hover:border-[#dc2626]"
                      >
                        <Edit3 className="h-3 w-3" />
                        <span>Editar</span>
                      </button>
                      <label className="inline-flex cursor-pointer items-center gap-1 rounded border border-inherit px-2 py-1.5 hover:border-[#dc2626]">
                        <Upload className="h-3 w-3" />
                        <span>Foto</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="sr-only"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) void handleUploadProductImage(p.id, file);
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          void handleToggleProductSoldOut(p.id, p.is_sold_out)
                        }
                        className={`rounded border px-2 py-1.5 font-semibold ${
                          p.is_sold_out
                            ? 'border-amber-500 text-amber-300'
                            : 'border-inherit'
                        }`}
                      >
                        {p.is_sold_out ? 'Esgotado' : 'Disponível'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void handleToggleProductActive(p.id, p.is_available)
                        }
                        className={`rounded px-2 py-1.5 font-semibold ${
                          p.is_available
                            ? 'bg-emerald-600/20 text-emerald-300'
                            : 'bg-zinc-700 text-zinc-300'
                        }`}
                      >
                        {p.is_available ? 'Ativo' : 'Inativo'}
                      </button>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          )}

          {totalPages > 1 ? (
            <div className="flex items-center justify-between text-xs">
              <span className={mutedClass}>
                Página {page} de {totalPages}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page === 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 rounded border border-inherit px-2.5 py-1 disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  <span>Anterior</span>
                </button>
                <button
                  type="button"
                  disabled={page === totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 rounded border border-inherit px-2.5 py-1 disabled:opacity-40"
                >
                  <span>Próxima</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {!isPending && tenant && tab === 'categories' ? (
        <CategoriesManager
          tenantId={tenant.id}
          categories={catalog?.categories ?? []}
          canManageCatalog={canManageCatalog}
          surfaceClass={surfaceClass}
          mutedClass={mutedClass}
          inputClass={inputClass}
          onChanged={async (msg) => {
            setErrorMsg(null);
            setFeedback(msg);
            await invalidate();
          }}
          onError={(msg) => setErrorMsg(msg)}
        />
      ) : null}

      {!isPending && tenant && tab === 'sizes' ? (
        <SizesManager
          tenantId={tenant.id}
          sizes={catalog?.sizes ?? []}
          canManageCatalog={canManageCatalog}
          surfaceClass={surfaceClass}
          mutedClass={mutedClass}
          inputClass={inputClass}
          onChanged={async (msg) => {
            setErrorMsg(null);
            setFeedback(msg);
            await invalidate();
          }}
          onError={(msg) => setErrorMsg(msg)}
        />
      ) : null}

      {!isPending && tenant && tab === 'flavors' ? (
        <FlavorsManager
          tenantId={tenant.id}
          flavors={catalog?.flavors ?? []}
          canManageCatalog={canManageCatalog}
          surfaceClass={surfaceClass}
          mutedClass={mutedClass}
          inputClass={inputClass}
          onChanged={async (msg) => {
            setErrorMsg(null);
            setFeedback(msg);
            await invalidate();
          }}
          onError={(msg) => setErrorMsg(msg)}
        />
      ) : null}

      {!isPending && tenant && tab === 'matrix' ? (
        <FlavorPricesMatrix
          tenantId={tenant.id}
          flavors={catalog?.flavors ?? []}
          sizes={catalog?.sizes ?? []}
          flavorPrices={catalog?.flavorPrices ?? []}
          canManageCatalog={canManageCatalog}
          surfaceClass={surfaceClass}
          mutedClass={mutedClass}
          inputClass={inputClass}
          onSaved={async () => {
            await invalidate();
          }}
        />
      ) : null}

      {!isPending && tenant && tab === 'crusts' ? (
        <SimpleOptionManager
          table="crusts"
          title="Borda"
          tenantId={tenant.id}
          items={catalog?.crusts ?? []}
          canManageCatalog={canManageCatalog}
          surfaceClass={surfaceClass}
          mutedClass={mutedClass}
          inputClass={inputClass}
          onChanged={async (msg) => {
            setErrorMsg(null);
            setFeedback(msg);
            await invalidate();
          }}
          onError={(msg) => setErrorMsg(msg)}
        />
      ) : null}

      {!isPending && tenant && tab === 'extras' ? (
        <SimpleOptionManager
          table="extras"
          title="Adicional"
          tenantId={tenant.id}
          items={catalog?.extras ?? []}
          canManageCatalog={canManageCatalog}
          surfaceClass={surfaceClass}
          mutedClass={mutedClass}
          inputClass={inputClass}
          onChanged={async (msg) => {
            setErrorMsg(null);
            setFeedback(msg);
            await invalidate();
          }}
          onError={(msg) => setErrorMsg(msg)}
        />
      ) : null}

      {productModalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <div className={`w-full max-w-lg rounded-xl border p-5 ${surfaceClass}`}>
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">
                {editingProduct ? 'Editar produto' : 'Cadastrar produto'}
              </h2>
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                aria-label="Fechar modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid gap-3 text-xs sm:grid-cols-2">
              <label className="font-medium sm:col-span-2">
                Nome do produto *
                <input
                  type="text"
                  value={prodName}
                  onChange={(e) => setProdName(e.target.value)}
                  className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm ${inputClass}`}
                />
              </label>
              <label className="font-medium">
                Categoria *
                <select
                  value={prodCategoryId}
                  onChange={(e) => setProdCategoryId(e.target.value)}
                  className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm ${inputClass}`}
                >
                  {(catalog?.categories ?? []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="font-medium">
                Preço (R$) *
                <input
                  type="text"
                  value={prodPriceReais}
                  onChange={(e) => setProdPriceReais(e.target.value)}
                  className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm ${inputClass}`}
                />
              </label>
              <label className="font-medium sm:col-span-2">
                Descrição
                <textarea
                  rows={2}
                  value={prodDesc}
                  onChange={(e) => setProdDesc(e.target.value)}
                  className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm ${inputClass}`}
                />
              </label>
              <label className="font-medium">
                Tipo
                <select
                  value={prodKind}
                  onChange={(e) => setProdKind(e.target.value as ProductKindDb)}
                  className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm ${inputClass}`}
                >
                  <option value="standard">Produto padrão</option>
                  <option value="combo">Combo</option>
                  <option value="pizza_size">Tamanho de pizza</option>
                </select>
              </label>
              <label className="font-medium">
                Selo (opcional)
                <input
                  type="text"
                  value={prodBadge}
                  onChange={(e) => setProdBadge(e.target.value)}
                  placeholder="Ex: Mais pedido"
                  className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm ${inputClass}`}
                />
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={prodAvailable}
                  onChange={(e) => setProdAvailable(e.target.checked)}
                />
                <span>Ativo na vitrine</span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={prodSoldOut}
                  onChange={(e) => setProdSoldOut(e.target.checked)}
                />
                <span>Esgotado</span>
              </label>
            </div>

            <div className="mt-5 flex justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                className="rounded-lg border border-inherit px-3.5 py-2 font-semibold"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={savingProd}
                onClick={() => void handleSaveProduct()}
                className="rounded-lg bg-[#dc2626] px-4 py-2 font-semibold text-white disabled:opacity-50"
              >
                {savingProd ? 'Salvando...' : 'Salvar produto'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
