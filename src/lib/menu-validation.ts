export function parseReaisToCents(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const normalized = trimmed.replace(/\s+/g, '').replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) {
    return null;
  }
  const value = Number.parseFloat(normalized);
  if (!Number.isFinite(value) || value < 0) {
    return null;
  }
  return Math.round(value * 100);
}

export function formatCentsToReaisInput(cents: number): string {
  return (Math.max(0, cents) / 100).toFixed(2).replace('.', ',');
}

export function slugifyCatalogName(name: string): string {
  const base = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || 'item';
}

export function validatePizzaSizeInput(input: {
  name: string;
  diameterCm: number;
  slices: number;
  maxFlavors: number;
  startingPriceCents: number | null;
}): string | null {
  if (!input.name.trim()) return 'Informe o nome do tamanho.';
  if (!Number.isInteger(input.diameterCm) || input.diameterCm <= 0) {
    return 'Diâmetro deve ser maior que zero.';
  }
  if (!Number.isInteger(input.slices) || input.slices <= 0) {
    return 'Quantidade de fatias deve ser maior que zero.';
  }
  if (
    !Number.isInteger(input.maxFlavors) ||
    input.maxFlavors < 1 ||
    input.maxFlavors > 6
  ) {
    return 'Limite de sabores deve ficar entre 1 e 6.';
  }
  if (input.startingPriceCents === null || input.startingPriceCents < 0) {
    return 'Preço inicial inválido.';
  }
  return null;
}

export function validateFlavorPriceCell(input: {
  priceCents: number | null;
  isAvailable: boolean;
}): string | null {
  if (input.priceCents === null || input.priceCents < 0) {
    return 'Preço inválido (use formato 45,00).';
  }
  return null;
}
