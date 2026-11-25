import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';

function loadDemoEnv(): Record<string, string> {
  const fullPath = path.resolve(process.cwd(), '.env.demo.local');
  if (!fs.existsSync(fullPath)) return {};
  const out: Record<string, string> = {};
  for (const line of fs.readFileSync(fullPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    const value = trimmed.slice(eqIndex + 1).trim().replace(/^['"]|['"]$/g, '');
    out[key] = value;
  }
  return out;
}

const demoEnv = loadDemoEnv();
const BASE = process.env.DEMO_E2E_BASE_URL ?? 'http://localhost:5174';

test.describe('DeliveryOS Demo Environment E2E (avukyvswquwluxuzogrg)', () => {
  test('página inicial profissional redireciona para forno-sul-demo e não expõe SuperAdmin', async ({
    page,
  }) => {
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await expect(
      page.getByRole('heading', {
        name: /Seu delivery, sua marca, seus clientes\./i,
      }),
    ).toBeVisible();
    await expect(page.getByText(/SuperAdmin/i)).toHaveCount(0);

    await page
      .getByRole('link', { name: /Conhecer cardápio demonstrativo/i })
      .click();
    await expect(page).toHaveURL(/\/loja\/forno-sul-demo/);
    await expect(page.getByText(/Forno Sul Pizzaria/i).first()).toBeVisible();
  });

  test('rotas /admin e /superadmin exigem autenticação', async ({ page }) => {
    await page.goto(`${BASE}/admin/forno-sul-demo`, {
      waitUntil: 'networkidle',
    });
    await expect(page).toHaveURL(/\/login\?redirect=/);

    await page.goto(`${BASE}/superadmin`, { waitUntil: 'networkidle' });
    await expect(page).toHaveURL(/\/login\?redirect=/);
  });

  test('proprietário demo autentica e acessa painel administrativo', async ({
    page,
  }) => {
    test.skip(!demoEnv.DEMO_OWNER_EMAIL || !demoEnv.DEMO_OWNER_PASSWORD);
    await page.goto(`${BASE}/login?redirect=%2Fadmin%2Fforno-sul-demo`, {
      waitUntil: 'networkidle',
    });
    await page.getByLabel('E-mail').fill(demoEnv.DEMO_OWNER_EMAIL);
    await page.getByLabel('Senha').fill(demoEnv.DEMO_OWNER_PASSWORD);
    await page.getByRole('button', { name: 'Entrar' }).click();

    await expect(page).toHaveURL(/\/admin\/forno-sul-demo/);
    await expect(page.getByText(/Forno Sul Pizzaria/i).first()).toBeVisible();
  });
});
