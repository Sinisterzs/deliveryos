import { Search, X } from 'lucide-react';

interface MenuSearchBarProps {
  value: string;
  onChange: (value: string) => void;
  totalResults?: number;
}

export function MenuSearchBar({
  value,
  onChange,
  totalResults,
}: MenuSearchBarProps) {
  return (
    <div className="space-y-1.5">
      <div className="relative">
        <label htmlFor="busca-cardapio" className="sr-only">
          Buscar pizzas, combos ou bebidas
        </label>
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--tenant-text-muted)]"
        />
        <input
          id="busca-cardapio"
          type="search"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Buscar pizzas, sabores, combos ou bebidas..."
          className="min-h-[44px] w-full rounded-lg border border-[var(--tenant-border)] bg-[var(--tenant-surface)] pr-10 pl-10 text-sm text-[var(--tenant-text)] placeholder:text-[var(--tenant-text-muted)] focus:border-[var(--tenant-primary)] focus:outline-none"
        />
        {value.length > 0 ? (
          <button
            type="button"
            onClick={() => onChange('')}
            aria-label="Limpar busca"
            className="absolute top-1/2 right-2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-[var(--tenant-text-muted)] transition hover:bg-[var(--tenant-surface-elevated)] hover:text-[var(--tenant-text)]"
          >
            <X className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      {value.trim().length > 0 && typeof totalResults === 'number' ? (
        <p className="text-xs text-[var(--tenant-text-muted)]">
          {totalResults}{' '}
          {totalResults === 1 ? 'item encontrado' : 'itens encontrados'} para “
          {value.trim()}”
        </p>
      ) : null}
    </div>
  );
}
