import { useMemo, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { CategoryNavBar } from '@/features/storefront/components/CategoryNavBar';
import { MenuSearchBar } from '@/features/storefront/components/MenuSearchBar';
import { PizzaCustomizerModal } from '@/features/storefront/components/PizzaCustomizerModal';
import { ProductCard } from '@/features/storefront/components/ProductCard';
import { PromoHeroBanner } from '@/features/storefront/components/PromoHeroBanner';
import { useCartStore } from '@/stores/cart-store';
import type { Product, PromotionItem, TenantStorefrontData } from '@/types/domain';

interface StorefrontCatalogViewProps {
  storefront: TenantStorefrontData;
  showHero?: boolean;
}

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function StorefrontCatalogView({
  storefront,
  showHero = true,
}: StorefrontCatalogViewProps) {
  const { tenant, categories, products } = storefront;
  const addItem = useCartStore((state) => state.addItem);

  const [searchTerm, setSearchTerm] = useState('');
  const [activeCategoryId, setActiveCategoryId] = useState<string>(
    categories[0]?.id ?? '',
  );
  const [modalState, setModalState] = useState<{
    isOpen: boolean;
    sizeId?: string;
    flavorId?: string;
  }>({ isOpen: false });
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (message: string) => {
    setToastMessage(message);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === message ? null : prev));
    }, 3000);
  };

  const normalizedQuery = normalizeText(searchTerm.trim());

  const filteredProducts = useMemo(() => {
    if (!normalizedQuery) return products;
    return products.filter((product) => {
      const haystack = normalizeText(`${product.name} ${product.description}`);
      return haystack.includes(normalizedQuery);
    });
  }, [products, normalizedQuery]);

  const handleProductSelect = (product: Product) => {
    if (product.kind === 'pizza_size' || product.kind === 'pizza_flavor') {
      setModalState({
        isOpen: true,
        sizeId: product.sizeId,
        flavorId: product.flavorId,
      });
      return;
    }

    addItem(tenant.slug, {
      id: `item-${product.id}-${Date.now()}`,
      productId: product.id,
      kind: product.kind === 'combo' ? 'combo' : 'standard',
      tenantId: tenant.id,
      name: product.name,
      quantity: 1,
      previewUnitPriceCents: product.startingPriceCents,
      priceSource: product.priceSource,
      imageUrl: product.imageUrl,
    });
    showToast(`${product.name} adicionado ao carrinho`);
  };

  const handlePromoAction = (promo: PromotionItem) => {
    if (promo.actionType === 'open_customizer') {
      setModalState({ isOpen: true });
      return;
    }

    const target = products.find((p) => p.id === promo.targetProductId);
    if (target) {
      handleProductSelect(target);
    }
  };

  return (
    <div className="space-y-6">
      {showHero ? (
        <PromoHeroBanner storefront={storefront} onAction={handlePromoAction} />
      ) : (
        <div className="border-b border-[var(--tenant-border)] pb-4">
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--tenant-text)]">
            Cardápio — {tenant.name}
          </h1>
          <p className="mt-1 text-sm text-[var(--tenant-text-muted)]">
            Escolha um tamanho para montar sua pizza ou adicione combos e bebidas.
          </p>
        </div>
      )}

      <MenuSearchBar
        value={searchTerm}
        onChange={setSearchTerm}
        totalResults={filteredProducts.length}
      />

      {!normalizedQuery ? (
        <CategoryNavBar
          categories={categories}
          activeCategoryId={activeCategoryId}
          onSelectCategory={setActiveCategoryId}
        />
      ) : null}

      {filteredProducts.length === 0 ? (
        <div className="rounded-lg border border-[var(--tenant-border)] bg-[var(--tenant-surface)] p-8 text-center">
          <p className="text-base font-semibold text-[var(--tenant-text)]">
            Nenhum item encontrado
          </p>
          <p className="mt-1 text-sm text-[var(--tenant-text-muted)]">
            Tente buscar por outro sabor, tamanho ou bebida.
          </p>
          <button
            type="button"
            onClick={() => setSearchTerm('')}
            className="mt-4 rounded-lg bg-[var(--tenant-primary)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--tenant-primary-hover)]"
          >
            Limpar busca
          </button>
        </div>
      ) : (
        <div className="space-y-10">
          {categories.map((category) => {
            const categoryProducts = filteredProducts.filter(
              (p) => p.categoryId === category.id,
            );
            if (categoryProducts.length === 0) {
              return null;
            }

            return (
              <section
                key={category.id}
                id={`categoria-${category.id}`}
                data-category-id={category.id}
                className="scroll-mt-32 space-y-4"
              >
                <div className="flex items-baseline justify-between gap-2 border-b border-[var(--tenant-border)] pb-2">
                  <h2 className="text-lg font-extrabold tracking-tight text-[var(--tenant-text)]">
                    {category.name}
                  </h2>
                  {category.description ? (
                    <span className="text-xs text-[var(--tenant-text-muted)]">
                      {category.description}
                    </span>
                  ) : null}
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  {categoryProducts.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      onSelect={handleProductSelect}
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}

      <PizzaCustomizerModal
        isOpen={modalState.isOpen}
        storefront={storefront}
        initialSizeId={modalState.sizeId}
        initialFlavorId={modalState.flavorId}
        onClose={() => setModalState({ isOpen: false })}
        onAdded={(summary) => showToast(`${summary} adicionada ao carrinho`)}
      />

      {toastMessage ? (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-4 bottom-20 z-50 flex items-center gap-2 rounded-lg border border-[var(--tenant-border)] bg-[var(--tenant-surface-elevated)] px-4 py-3 text-xs font-semibold text-[var(--tenant-text)] shadow-lg md:bottom-6"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      ) : null}
    </div>
  );
}
