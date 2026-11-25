import { useEffect, useMemo, useState } from 'react';
import { Check, Minus, Plus, X } from 'lucide-react';
import {
  PIZZA_PRICING_RULE_CONSUMER_LABELS,
  PIZZA_PRICING_RULE_LABELS,
} from '@/config/constants';
import { formatCurrencyFromCents } from '@/lib/format';
import { calculatePizzaPreviewCents } from '@/lib/pricing';
import { PizzaVisualPreview } from '@/features/storefront/components/PizzaVisualPreview';
import { useCartStore } from '@/stores/cart-store';
import type { PizzaFlavor, TenantStorefrontData } from '@/types/domain';

interface PizzaCustomizerModalProps {
  isOpen: boolean;
  storefront: TenantStorefrontData;
  initialSizeId?: string;
  initialFlavorId?: string;
  onClose: () => void;
  onAdded?: (summary: string) => void;
}

export function PizzaCustomizerModal({
  isOpen,
  storefront,
  initialSizeId,
  initialFlavorId,
  onClose,
  onAdded,
}: PizzaCustomizerModalProps) {
  const { tenant, pizzaSizes, pizzaFlavors, crusts, extras } = storefront;
  const addItem = useCartStore((state) => state.addItem);

  const defaultSizeId = initialSizeId ?? pizzaSizes[2]?.id ?? pizzaSizes[0]?.id ?? '';
  const [selectedSizeId, setSelectedSizeId] = useState<string>(defaultSizeId);
  const [selectedFlavorIds, setSelectedFlavorIds] = useState<string[]>(
    initialFlavorId ? [initialFlavorId] : [],
  );
  const [flavorFilter, setFlavorFilter] = useState<'all' | 'savory' | 'sweet'>('all');
  const [selectedCrustId, setSelectedCrustId] = useState<string>(
    crusts[0]?.id ?? '',
  );
  const [selectedExtraIds, setSelectedExtraIds] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
    if (!isOpen) return;
    setSelectedSizeId(initialSizeId ?? pizzaSizes[2]?.id ?? pizzaSizes[0]?.id ?? '');
    setSelectedFlavorIds(initialFlavorId ? [initialFlavorId] : []);
    setFlavorFilter('all');
    setSelectedCrustId(crusts[0]?.id ?? '');
    setSelectedExtraIds([]);
    setNotes('');
    setQuantity(1);
  }, [isOpen, initialSizeId, initialFlavorId, pizzaSizes, crusts]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen, onClose]);

  const currentSize = useMemo(
    () => pizzaSizes.find((s) => s.id === selectedSizeId) ?? pizzaSizes[0],
    [pizzaSizes, selectedSizeId],
  );

  const handleSizeChange = (sizeId: string) => {
    setSelectedSizeId(sizeId);
    const nextSize = pizzaSizes.find((s) => s.id === sizeId);
    if (nextSize && selectedFlavorIds.length > nextSize.maxFlavors) {
      setSelectedFlavorIds((prev) => prev.slice(0, nextSize.maxFlavors));
    }
  };

  const toggleFlavor = (flavorId: string) => {
    if (!currentSize) return;
    setSelectedFlavorIds((prev) => {
      if (prev.includes(flavorId)) {
        return prev.filter((id) => id !== flavorId);
      }
      if (prev.length >= currentSize.maxFlavors) {
        return prev;
      }
      return [...prev, flavorId];
    });
  };

  const toggleExtra = (extraId: string) => {
    setSelectedExtraIds((prev) =>
      prev.includes(extraId)
        ? prev.filter((id) => id !== extraId)
        : [...prev, extraId],
    );
  };

  const filteredFlavors = useMemo(() => {
    if (flavorFilter === 'all') return pizzaFlavors;
    return pizzaFlavors.filter((f) => f.flavorType === flavorFilter);
  }, [pizzaFlavors, flavorFilter]);

  const selectedFlavors = useMemo(
    () =>
      selectedFlavorIds
        .map((id) => pizzaFlavors.find((f) => f.id === id))
        .filter((f): f is PizzaFlavor => Boolean(f)),
    [selectedFlavorIds, pizzaFlavors],
  );

  const selectedCrust = crusts.find((c) => c.id === selectedCrustId);
  const selectedExtras = extras.filter((e) => selectedExtraIds.includes(e.id));

  const unitPreviewCents = useMemo(() => {
    if (!currentSize || selectedFlavors.length === 0) return 0;
    const flavorPrices = selectedFlavors.map(
      (f) => f.pricesBySizeCents[currentSize.id] ?? currentSize.startingPriceCents,
    );
    const baseCents = calculatePizzaPreviewCents(
      flavorPrices,
      tenant.pizzaPricingRule,
    );
    const crustCents = selectedCrust?.priceCents ?? 0;
    const extrasCents = selectedExtras.reduce((sum, e) => sum + e.priceCents, 0);
    return baseCents + crustCents + extrasCents;
  }, [currentSize, selectedFlavors, tenant.pizzaPricingRule, selectedCrust, selectedExtras]);

  const totalPreviewCents = unitPreviewCents * quantity;
  const canSubmit = Boolean(currentSize && selectedFlavors.length > 0);

  if (!isOpen || !currentSize) {
    return null;
  }

  const handleConfirm = () => {
    if (!canSubmit) return;
    const flavorNames = selectedFlavors.map((f) => f.name);
    const itemName = `Pizza ${currentSize.name} (${flavorNames.join(' / ')})`;

    addItem(tenant.slug, {
      id: `pizza-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      productId: currentSize.id,
      kind: 'pizza',
      tenantId: tenant.id,
      sizeId: currentSize.id,
      flavorIds: selectedFlavors.map((f) => f.id),
      crustId: selectedCrust?.id,
      extraIds: selectedExtras.map((e) => e.id),
      name: itemName,
      quantity,
      previewUnitPriceCents: unitPreviewCents,
      priceSource: currentSize.priceSource,
      imageUrl: selectedFlavors[0]?.imageUrl,
      notes: notes.trim() || undefined,
      customization: {
        sizeName: `${currentSize.name} (${currentSize.diameterCm} cm, ${currentSize.slices} fatias)`,
        flavors: flavorNames,
        crustName: selectedCrust?.name,
        extras: selectedExtras.map((e) => e.name),
        pricingRuleLabel: PIZZA_PRICING_RULE_LABELS[tenant.pizzaPricingRule],
      },
    });

    onAdded?.(itemName);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pizza-modal-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 sm:items-center sm:p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-xl border border-[var(--tenant-border)] bg-[var(--tenant-bg)] sm:max-w-2xl sm:rounded-xl">
        <div className="flex items-center justify-between border-b border-[var(--tenant-border)] bg-[var(--tenant-surface)] px-5 py-4">
          <div>
            <h2
              id="pizza-modal-title"
              className="text-lg font-bold tracking-tight text-[var(--tenant-text)]"
            >
              Monte sua Pizza
            </h2>
            <p className="text-xs text-[var(--tenant-text-muted)]">
              {PIZZA_PRICING_RULE_CONSUMER_LABELS[tenant.pizzaPricingRule]}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal de personalização"
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--tenant-border)] text-[var(--tenant-text-muted)] transition hover:bg-[var(--tenant-surface-elevated)] hover:text-[var(--tenant-text)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto p-5">
          {/* 1. Tamanho */}
          <section aria-labelledby="step-size-title">
            <h3
              id="step-size-title"
              className="text-sm font-bold uppercase tracking-wider text-[var(--tenant-cream)]"
            >
              1. Escolha o tamanho
            </h3>
            <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {pizzaSizes.map((size) => {
                const active = size.id === currentSize.id;
                return (
                  <button
                    key={size.id}
                    type="button"
                    onClick={() => handleSizeChange(size.id)}
                    className={`flex flex-col items-start rounded-lg border p-3 text-left transition ${
                      active
                        ? 'border-[var(--tenant-primary)] bg-[var(--tenant-primary)]/10'
                        : 'border-[var(--tenant-border)] bg-[var(--tenant-surface)] hover:border-[var(--tenant-text-muted)]'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-1">
                      <span className="text-sm font-bold text-[var(--tenant-text)]">
                        {size.name}
                      </span>
                      {size.priceSource === 'demo_estimated' ? (
                        <span className="rounded bg-[var(--tenant-surface-elevated)] px-1 py-0.5 text-[10px] text-[var(--tenant-text-muted)]">
                          Ilustrativo
                        </span>
                      ) : null}
                    </div>
                    <span className="mt-0.5 text-xs text-[var(--tenant-text-muted)]">
                      {size.diameterCm} cm • {size.slices} fatias
                    </span>
                    <span className="text-xs text-[var(--tenant-text-muted)]">
                      {size.maxFlavors === 1
                        ? '1 sabor'
                        : `Até ${size.maxFlavors} sabores`}
                    </span>
                    <span className="mt-2 text-xs font-bold text-[var(--tenant-cream)] tabular-nums">
                      a partir de {formatCurrencyFromCents(size.startingPriceCents)}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <PizzaVisualPreview
            sizeName={currentSize.name}
            diameterCm={currentSize.diameterCm}
            slices={currentSize.slices}
            maxFlavors={currentSize.maxFlavors}
            selectedFlavors={selectedFlavors}
            hasStuffedCrust={Boolean(
              selectedCrust && selectedCrust.priceCents > 0,
            )}
            onRemoveFlavor={toggleFlavor}
          />

          {/* 2. Sabores */}
          <section aria-labelledby="step-flavors-title">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3
                  id="step-flavors-title"
                  className="text-sm font-bold uppercase tracking-wider text-[var(--tenant-cream)]"
                >
                  2. Escolha os sabores
                </h3>
                <p className="text-xs text-[var(--tenant-text-muted)]">
                  Selecionados: {selectedFlavorIds.length} de {currentSize.maxFlavors}
                </p>
              </div>

              <div className="flex gap-1 rounded-lg border border-[var(--tenant-border)] bg-[var(--tenant-surface)] p-1 text-xs">
                {(
                  [
                    ['all', 'Todos'],
                    ['savory', 'Salgadas'],
                    ['sweet', 'Doces'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setFlavorFilter(key)}
                    className={`rounded px-2.5 py-1 font-medium transition ${
                      flavorFilter === key
                        ? 'bg-[var(--tenant-primary)] text-white'
                        : 'text-[var(--tenant-text-muted)] hover:text-[var(--tenant-text)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-3 space-y-2">
              {filteredFlavors.map((flavor) => {
                const isSelected = selectedFlavorIds.includes(flavor.id);
                const limitReached =
                  !isSelected &&
                  selectedFlavorIds.length >= currentSize.maxFlavors;
                const priceForSize =
                  flavor.pricesBySizeCents[currentSize.id] ??
                  currentSize.startingPriceCents;

                return (
                  <button
                    key={flavor.id}
                    type="button"
                    disabled={limitReached}
                    onClick={() => toggleFlavor(flavor.id)}
                    className={`flex w-full items-center justify-between gap-3 rounded-lg border p-3 text-left transition ${
                      isSelected
                        ? 'border-[var(--tenant-primary)] bg-[var(--tenant-primary)]/10'
                        : limitReached
                          ? 'cursor-not-allowed border-[var(--tenant-border)] bg-[var(--tenant-surface)] opacity-45'
                          : 'border-[var(--tenant-border)] bg-[var(--tenant-surface)] hover:border-[var(--tenant-text-muted)]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-[var(--tenant-text)]">
                          {flavor.name}
                        </span>
                        <span className="rounded bg-[var(--tenant-surface-elevated)] px-1.5 py-0.5 text-[10px] text-[var(--tenant-text-muted)]">
                          {flavor.categoryLabel}
                        </span>
                      </div>
                      <p className="mt-0.5 line-clamp-1 text-xs text-[var(--tenant-text-muted)]">
                        {flavor.description}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-3">
                      <span className="text-xs font-bold text-[var(--tenant-cream)] tabular-nums">
                        {formatCurrencyFromCents(priceForSize)}
                      </span>
                      <span
                        className={`flex h-5 w-5 items-center justify-center rounded border ${
                          isSelected
                            ? 'border-[var(--tenant-primary)] bg-[var(--tenant-primary)] text-white'
                            : 'border-[var(--tenant-border)]'
                        }`}
                      >
                        {isSelected ? <Check className="h-3.5 w-3.5" /> : null}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 3. Borda recheada */}
          <section aria-labelledby="step-crust-title">
            <h3
              id="step-crust-title"
              className="text-sm font-bold uppercase tracking-wider text-[var(--tenant-cream)]"
            >
              3. Borda
            </h3>
            <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
              {crusts.map((crust) => {
                const active = crust.id === selectedCrustId;
                return (
                  <button
                    key={crust.id}
                    type="button"
                    onClick={() => setSelectedCrustId(crust.id)}
                    className={`flex items-center justify-between rounded-lg border px-3 py-2.5 text-left text-xs transition ${
                      active
                        ? 'border-[var(--tenant-primary)] bg-[var(--tenant-primary)]/10 text-[var(--tenant-text)]'
                        : 'border-[var(--tenant-border)] bg-[var(--tenant-surface)] text-[var(--tenant-text-muted)] hover:text-[var(--tenant-text)]'
                    }`}
                  >
                    <span className="font-medium">{crust.name}</span>
                    <span className="font-bold text-[var(--tenant-cream)] tabular-nums">
                      {crust.priceCents === 0
                        ? 'Grátis'
                        : `+ ${formatCurrencyFromCents(crust.priceCents)}`}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 4. Adicionais */}
          <section aria-labelledby="step-extras-title">
            <h3
              id="step-extras-title"
              className="text-sm font-bold uppercase tracking-wider text-[var(--tenant-cream)]"
            >
              4. Adicionais (opcional)
            </h3>
            <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
              {extras.map((extra) => {
                const active = selectedExtraIds.includes(extra.id);
                return (
                  <button
                    key={extra.id}
                    type="button"
                    onClick={() => toggleExtra(extra.id)}
                    className={`flex items-center justify-between rounded-lg border px-3 py-2.5 text-left text-xs transition ${
                      active
                        ? 'border-[var(--tenant-primary)] bg-[var(--tenant-primary)]/10 text-[var(--tenant-text)]'
                        : 'border-[var(--tenant-border)] bg-[var(--tenant-surface)] text-[var(--tenant-text-muted)] hover:text-[var(--tenant-text)]'
                    }`}
                  >
                    <span className="font-medium">{extra.name}</span>
                    <span className="font-bold text-[var(--tenant-cream)] tabular-nums">
                      + {formatCurrencyFromCents(extra.priceCents)}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 5. Observações */}
          <section>
            <label
              htmlFor="pizza-notes"
              className="block text-sm font-bold uppercase tracking-wider text-[var(--tenant-cream)]"
            >
              5. Observações
            </label>
            <textarea
              id="pizza-notes"
              rows={2}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Ex.: sem cebola, massa bem assada..."
              className="mt-2 w-full rounded-lg border border-[var(--tenant-border)] bg-[var(--tenant-surface)] p-3 text-sm text-[var(--tenant-text)] placeholder:text-[var(--tenant-text-muted)] focus:border-[var(--tenant-primary)] focus:outline-none"
            />
          </section>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--tenant-border)] bg-[var(--tenant-surface)] px-5 py-4">
          <div className="flex items-center gap-2 rounded-lg border border-[var(--tenant-border)] bg-[var(--tenant-bg)] p-1">
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              aria-label="Diminuir quantidade"
              className="flex h-9 w-9 items-center justify-center rounded text-[var(--tenant-text)] transition hover:bg-[var(--tenant-surface-elevated)]"
            >
              <Minus className="h-4 w-4" />
            </button>
            <span className="w-6 text-center text-sm font-bold tabular-nums">
              {quantity}
            </span>
            <button
              type="button"
              onClick={() => setQuantity((q) => q + 1)}
              aria-label="Aumentar quantidade"
              className="flex h-9 w-9 items-center justify-center rounded text-[var(--tenant-text)] transition hover:bg-[var(--tenant-surface-elevated)]"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            disabled={!canSubmit}
            onClick={handleConfirm}
            className="flex min-h-[44px] flex-1 items-center justify-between gap-3 rounded-lg bg-[var(--tenant-primary)] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[var(--tenant-primary-hover)] disabled:cursor-not-allowed disabled:opacity-45 sm:flex-initial sm:min-w-[240px]"
          >
            <span>Adicionar ao carrinho</span>
            <span className="font-extrabold tabular-nums">
              {formatCurrencyFromCents(totalPreviewCents)}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
