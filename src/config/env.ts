import { z } from 'zod';

const envSchema = z.object({
  VITE_SUPABASE_URL: z
    .string()
    .url()
    .optional()
    .or(z.literal('')),
  VITE_SUPABASE_ANON_KEY: z.string().optional().default(''),
  VITE_APP_ENV: z
    .enum(['development', 'staging', 'production'])
    .default('development'),
  VITE_DEFAULT_TENANT_SLUG: z.string().min(1).default('campos-pizza'),
  VITE_APP_TIMEZONE: z.string().min(1).default('America/Sao_Paulo'),
});

export type AppEnv = z.infer<typeof envSchema>;

export function parseEnv(rawEnv: Record<string, unknown>): AppEnv {
  return envSchema.parse(rawEnv);
}

export function isSupabaseConfigured(parsedEnv: AppEnv): boolean {
  return Boolean(
    parsedEnv.VITE_SUPABASE_URL &&
      parsedEnv.VITE_SUPABASE_URL.length > 0 &&
      parsedEnv.VITE_SUPABASE_ANON_KEY.length > 0,
  );
}

export const env: AppEnv = parseEnv(
  import.meta.env as Record<string, unknown>,
);
