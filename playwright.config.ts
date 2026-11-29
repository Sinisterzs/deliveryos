import { defineConfig, devices } from '@playwright/test';

// A maioria das specs cria pedidos e usuários em projetos Supabase REMOTOS.
// Sem autorização explícita rodam só as specs locais, com o Supabase desligado.
const allowRemote = process.env.ALLOW_REMOTE_INTEGRATION === 'true';
const port = allowRemote ? 5173 : 5199;
const baseURL = `http://localhost:${port}`;

export default defineConfig({
  testDir: './e2e',
  testMatch: allowRemote ? '**/*.spec.ts' : ['smoke.spec.ts', 'storefront.spec.ts'],
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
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
    // Em modo local nunca reaproveitar um servidor que pode estar ligado ao Supabase.
    reuseExistingServer: allowRemote && !process.env.CI,
    ...(allowRemote
      ? {}
      : { env: { VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' } }),
  },
});
