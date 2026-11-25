export interface CepLookupResult {
  cep: string;
  street: string;
  neighborhood: string;
  city: string;
  state: string;
}

/**
 * Consulta endereço pelo CEP via ViaCEP com timeout de 4 segundos.
 * Em caso de falha ou CEP inexistente, retorna null para fallback manual.
 */
export async function lookupCep(rawCep: string): Promise<CepLookupResult | null> {
  const digits = rawCep.replace(/\D/g, '');
  if (digits.length !== 8) {
    return null;
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 4000);

  try {
    const response = await fetch(`https://viacep.com.br/ws/${digits}/json/`, {
      signal: controller.signal,
    });
    if (!response.ok) {
      return null;
    }

    const data = (await response.json()) as {
      erro?: boolean;
      cep?: string;
      logradouro?: string;
      bairro?: string;
      localidade?: string;
      uf?: string;
    };

    if (data.erro) {
      return null;
    }

    return {
      cep: data.cep ?? digits,
      street: data.logradouro ?? '',
      neighborhood: data.bairro ?? '',
      city: data.localidade ?? '',
      state: data.uf ?? '',
    };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}
