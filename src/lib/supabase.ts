import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env, isSupabaseConfigured } from '@/config/env';
import type { Database } from '@/types/database';

let cachedClient: SupabaseClient<Database> | null = null;

/**
 * Retorna o cliente Supabase configurado quando as variáveis públicas estão presentes,
 * ou null enquanto o projeto estiver sem backend provisionado (Fases 1 e 2).
 */
export function getSupabaseClient(): SupabaseClient<Database> | null {
  if (!isSupabaseConfigured(env) || !env.VITE_SUPABASE_URL) {
    return null;
  }

  if (!cachedClient) {
    cachedClient = createClient<Database>(
      env.VITE_SUPABASE_URL,
      env.VITE_SUPABASE_ANON_KEY,
    );
  }

  return cachedClient;
}
