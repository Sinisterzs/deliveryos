import { defineConfig, devices } from '@playwright/test';

// Specs remotas gravam no Supabase de desenvolvimento, sempre em estabelecimentos
// e usuários descartáveis. Sem autorização explícita rodam só as specs locais.
const allowRemote = process.env.ALLOW_REMOTE_INTEGRATION === 'true';
// Specs da demonstração (contas demo; uma cria e apaga um usuário): outra autorização.
const allowDemo = allowRemote && process.env.RUN_DEMO_E2E === 'true';
const localSpecs = ['smoke.spec.ts', 'storefront.spec.ts', 'sw-cache.spec.ts'];
const demoSpecs = ['demo-env.spec.ts', 'user-journey-demo.spec.ts'];
// Porta própria no modo remoto para nunca usar um servidor ligado a outro projeto.
const port = allowRemote ? 5198 : 5199;
const baseURL = `http://localhost:${port}`;

export default defineConfig({
  testDir: './e2e',
  testMatch: allowRemote ? '**/*.spec.ts' : localSpecs,
  testIgnore: allowRemote ? [...localSpecs, ...(allowDemo ? [] : demoSpecs)] : [],
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  // Um worker no modo remoto evita o limite de requisições do Auth.
  workers: allowRemote || process.env.CI ? 1 : undefined,
  timeout: allowRemote ? 90_000 : 30_000,
  reporter: 'html',
  use: {
    baseURL,
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: `npm run dev -- --port ${port} --strictPort`,
    url: baseURL,
    reuseExistingServer: false,
    ...(allowRemote
      ? {}
      : { env: { VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' } }),
  },
});
