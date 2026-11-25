import { X } from 'lucide-react';
import type { PizzaFlavor } from '@/types/domain';

interface PizzaVisualPreviewProps {
  sizeName: string;
  diameterCm: number;
  slices: number;
  maxFlavors: number;
  selectedFlavors: PizzaFlavor[];
  hasStuffedCrust: boolean;
  onRemoveFlavor: (flavorId: string) => void;
}

const SAVORY_SWATCHES = ['#B91C1C', '#D97706', '#C2410C', '#991B1B'];
const SWEET_SWATCHES = ['#582F0E', '#7F1D1D', '#6B21A8', '#9D174D'];

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function buildWedgePath(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number,
): string {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? '0' : '1';
  return [
    'M',
    cx,
    cy,
    'L',
    start.x,
    start.y,
    'A',
    r,
    r,
    0,
    largeArc,
    0,
    end.x,
    end.y,
    'Z',
  ].join(' ');
}

function getFlavorSwatch(flavor: PizzaFlavor, index: number): string {
  const palette =
    flavor.flavorType === 'sweet' ? SWEET_SWATCHES : SAVORY_SWATCHES;
  return palette[index % palette.length] ?? '#B91C1C';
}

export function PizzaVisualPreview({
  sizeName,
  diameterCm,
  slices,
  maxFlavors,
  selectedFlavors,
  hasStuffedCrust,
  onRemoveFlavor,
}: PizzaVisualPreviewProps) {
  const selectedCount = selectedFlavors.length;
  const remaining = Math.max(0, maxFlavors - selectedCount);

  const guidanceText =
    selectedCount === 0
      ? `Escolha pelo menos 1 sabor (até ${maxFlavors})`
      : remaining > 0
        ? `Você ainda pode escolher mais ${remaining} ${remaining === 1 ? 'sabor' : 'sabores'}`
        : `Todos os ${maxFlavors} ${maxFlavors === 1 ? 'sabor escolhido' : 'sabores escolhidos'}`;

  const fractionLabel =
    selectedCount <= 1 ? '' : `1/${selectedCount}`;

  return (
    <div className="flex items-center gap-3.5 rounded-lg border border-[var(--tenant-border)] bg-[var(--tenant-surface)] p-3.5">
      <svg
        viewBox="0 0 100 100"
        role="img"
        aria-label={`Prévia visual da pizza ${sizeName} com ${selectedCount} ${selectedCount === 1 ? 'sabor selecionado' : 'sabores selecionados'}`}
        className="h-20 w-20 shrink-0 sm:h-24 sm:w-24"
      >
        {/* Borda externa */}
        <circle
          cx="50"
          cy="50"
          r="46"
          fill={hasStuffedCrust ? '#C78A3B' : '#8C5A2B'}
          stroke="#2C2C2C"
          strokeWidth="1.5"
        />

        {/* Base da massa */}
        <circle cx="50" cy="50" r="39" fill="#242424" />

        {/* Fatias / Sabores dinâmicos */}
        {selectedCount === 0 ? (
          <circle
            cx="50"
            cy="50"
            r="38"
            fill="none"
            stroke="#3F3F46"
            strokeWidth="1"
            strokeDasharray="3 3"
          />
        ) : selectedCount === 1 && selectedFlavors[0] ? (
          <circle
            cx="50"
            cy="50"
            r="38.5"
            fill={getFlavorSwatch(selectedFlavors[0], 0)}
          />
        ) : (
          selectedFlavors.map((flavor, idx) => {
            const step = 360 / selectedCount;
            const startAngle = idx * step;
            const endAngle = (idx + 1) * step;
            return (
              <path
                key={flavor.id}
                d={buildWedgePath(50, 50, 38.5, startAngle, endAngle)}
                fill={getFlavorSwatch(flavor, idx)}
                stroke="#121212"
                strokeWidth="1.75"
              />
            );
          })
        )}

        {/* Guias sutis das fatias */}
        {Array.from({ length: Math.min(slices, 16) }).map((_, idx) => {
          const angle = (360 / Math.min(slices, 16)) * idx;
          const outer = polarToCartesian(50, 50, 38.5, angle);
          return (
            <line
              key={idx}
              x1="50"
              y1="50"
              x2={outer.x}
              y2={outer.y}
              stroke="#121212"
              strokeOpacity="0.32"
              strokeWidth="0.75"
            />
          );
        })}
      </svg>

      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-1">
          <p className="text-xs font-bold text-[var(--tenant-text)] sm:text-sm">
            Pizza {sizeName} • {diameterCm} cm • {slices} fatias
          </p>
        </div>

        <p
          className={`text-xs font-semibold ${
            selectedCount === 0
              ? 'text-amber-400'
              : remaining > 0
                ? 'text-[var(--tenant-cream)]'
                : 'text-emerald-400'
          }`}
        >
          {guidanceText}
        </p>

        {selectedCount > 0 ? (
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {selectedFlavors.map((flavor) => (
              <button
                key={flavor.id}
                type="button"
                onClick={() => onRemoveFlavor(flavor.id)}
                aria-label={`Remover sabor ${flavor.name}`}
                className="inline-flex items-center gap-1 rounded border border-[var(--tenant-border)] bg-[var(--tenant-surface-elevated)] px-2 py-0.5 text-[11px] font-medium text-[var(--tenant-text)] transition hover:border-[var(--tenant-primary)]"
              >
                <span>
                  {fractionLabel ? `${fractionLabel} ` : ''}
                  {flavor.name}
                </span>
                <X className="h-3 w-3 text-[var(--tenant-text-muted)]" />
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
