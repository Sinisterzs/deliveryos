import { describe, expect, it } from 'vitest';
import { isSupabaseConfigured, parseEnv } from '@/config/env';

describe('env configuration', () => {
  it('aplica valores padrão quando variáveis opcionais não estão definidas', () => {
    const parsed = parseEnv({});
    expect(parsed.VITE_APP_ENV).toBe('development');
    expect(parsed.VITE_DEFAULT_TENANT_SLUG).toBe('campos-pizza');
    expect(parsed.VITE_APP_TIMEZONE).toBe('America/Sao_Paulo');
    expect(isSupabaseConfigured(parsed)).toBe(false);
  });

  it('identifica Supabase configurado quando URL e anon key são válidas', () => {
    const parsed = parseEnv({
      VITE_SUPABASE_URL: 'https://exemplo.supabase.co',
      VITE_SUPABASE_ANON_KEY: 'anon-key-publica',
    });
    expect(isSupabaseConfigured(parsed)).toBe(true);
  });

  it('rejeita URL inválida do Supabase', () => {
    expect(() =>
      parseEnv({
        VITE_SUPABASE_URL: 'url-invalida',
      }),
    ).toThrow();
  });
});
