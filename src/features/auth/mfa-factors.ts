export const MFA_NAMES_KEY = 'mfa_factor_names';
export const MFA_NAME_MAX_LENGTH = 40;
/** Formato do nome padrão, reservado para um nome escolhido não imitar outro fator. */
export const MFA_DEFAULT_NAME_PATTERN = /^autenticador\s*\d+$/i;

/** Nomes escolhidos pelo usuário. O metadado é editável por ele: serve só para exibição. */
export function readFactorNames(metadata: unknown): Record<string, string> {
  const stored = (metadata as Record<string, unknown> | null | undefined)?.[
    MFA_NAMES_KEY
  ];
  if (!stored || typeof stored !== 'object') return {};
  const names: Record<string, string> = {};
  for (const [id, value] of Object.entries(stored)) {
    if (typeof value !== 'string') continue;
    const name = value.trim().slice(0, MFA_NAME_MAX_LENGTH);
    if (name) names[id] = name;
  }
  return names;
}

/** O Auth não ordena os fatores: a numeração segue a data de criação. */
export function labelFactors<T extends { id: string; createdAt?: string }>(
  factors: T[],
  metadata: unknown,
): Array<T & { label: string }> {
  const names = readFactorNames(metadata);
  const time = (factor: T) => Date.parse(factor.createdAt ?? '') || 0;
  return [...factors]
    .sort((a, b) => time(a) - time(b) || a.id.localeCompare(b.id))
    .map((factor, index) => ({
      ...factor,
      label: names[factor.id] ?? `Autenticador ${index + 1}`,
    }));
}
