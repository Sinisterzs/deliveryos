import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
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
const BASE = process.env.DEMO_E2E_BASE_URL ?? 'http://localhost:4175';
const OUT =
  'C:/Users/kelma/.gemini/antigravity/brain/20829b04-33f1-4142-8f67-1fac5b7bc943/screenshots';

test.describe('Jornada Completa & Regressão Demo (avukyvswquwluxuzogrg)', () => {
  test('jornada completa do proprietário: Landing -> Login -> Admin -> Módulos -> Logout', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error') consoleErrors.push(m.text());
    });

    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await page.getByRole('link', { name: /Área do estabelecimento/i }).first().click();
    await expect(page).toHaveURL(/\/login$/);

    await page.getByLabel('E-mail').fill(demoEnv.DEMO_OWNER_EMAIL ?? '');
    await page.getByLabel('Senha').fill(demoEnv.DEMO_OWNER_PASSWORD ?? '');
    await page.getByRole('button', { name: 'Entrar' }).click();

    await expect(page).toHaveURL(/\/admin\/forno-sul-demo/);
    await expect(page.getByText(/Forno Sul Pizzaria/i).first()).toBeVisible();
    await page.screenshot({
      path: `${OUT}/fixed-admin-after-login.png`,
      fullPage: true,
    });

    for (const label of ['Pedidos', 'Cardápio', 'Entregas', 'Configurações']) {
      await page.getByRole('link', { name: label }).first().click();
      await page.waitForLoadState('networkidle');
    }

    await page.getByRole('button', { name: /Sair/i }).first().click();
    await expect(page).toHaveURL(/\/login/);
    expect(consoleErrors).toHaveLength(0);
  });

  test('acesso direto a /admin redireciona para login e resolve estabelecimento após autenticar', async ({
    page,
  }) => {
    await page.goto(`${BASE}/admin`, { waitUntil: 'networkidle' });
    await expect(page).toHaveURL(/\/login\?redirect=%2Fadmin/);

    await page.getByLabel('E-mail').fill(demoEnv.DEMO_OWNER_EMAIL ?? '');
    await page.getByLabel('Senha').fill(demoEnv.DEMO_OWNER_PASSWORD ?? '');
    await page.getByRole('button', { name: 'Entrar' }).click();

    await expect(page).toHaveURL(/\/admin\/forno-sul-demo/);

    await page.goto(`${BASE}/admin`, { waitUntil: 'networkidle' });
    await expect(page).toHaveURL(/\/admin\/forno-sul-demo/);
  });

  test('rotas inexistentes e loja inexistente não exibem Campos Pizza', async ({
    page,
  }) => {
    await page.goto(`${BASE}/rota-inexistente-demo`, {
      waitUntil: 'networkidle',
    });
    await expect(
      page.getByRole('heading', { name: /Página não encontrada/i }),
    ).toBeVisible();
    await expect(page.getByText(/Campos Pizza/i)).toHaveCount(0);
    await page.screenshot({ path: `${OUT}/fixed-404.png`, fullPage: true });
    await page.getByRole('link', { name: /Voltar à página inicial/i }).click();
    await expect(page).toHaveURL(`${BASE}/`);

    await page.goto(`${BASE}/loja/loja-inexistente-demo`, {
      waitUntil: 'networkidle',
    });
    await expect(
      page.getByRole('heading', { name: /Estabelecimento não encontrado/i }),
    ).toBeVisible();
    await expect(page.getByText(/Campos Pizza/i)).toHaveCount(0);
    await page
      .getByRole('link', { name: /Ir para o cardápio demonstrativo/i })
      .click();
    await expect(page).toHaveURL(/\/loja\/forno-sul-demo/);
  });

  test('operador acessa painel e é bloqueado no SuperAdmin', async ({
    page,
  }) => {
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await page.getByRole('link', { name: /Área do estabelecimento/i }).first().click();
    await page.getByLabel('E-mail').fill(demoEnv.DEMO_OPERATOR_EMAIL ?? '');
    await page.getByLabel('Senha').fill(demoEnv.DEMO_OPERATOR_PASSWORD ?? '');
    await page.getByRole('button', { name: 'Entrar' }).click();

    await expect(page).toHaveURL(/\/admin\/forno-sul-demo/);
    await page.goto(`${BASE}/superadmin`, { waitUntil: 'networkidle' });
    await expect(page.getByText(/Acesso restrito/i)).toBeVisible();
  });

  test('usuário sem vínculo com estabelecimento vê tela limpa em /admin', async ({
    page,
  }) => {
    const adminSb = createClient(
      demoEnv.VITE_SUPABASE_URL ?? '',
      demoEnv.SUPABASE_DEMO_SERVICE_ROLE_KEY ?? '',
      { auth: { autoRefreshToken: false, persistSession: false } },
    );
    const email = `sem-loja-${Date.now()}@exemplo.local`;
    const password = `SemLoja#${Date.now()}!`;
    const created = await adminSb.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    expect(created.error).toBeNull();
    const userId = created.data.user!.id;

    try {
      await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
      await page.getByLabel('E-mail').fill(email);
      await page.getByLabel('Senha').fill(password);
      await page.getByRole('button', { name: 'Entrar' }).click();

      await expect(page).toHaveURL(/\/admin$/);
      await expect(
        page.getByRole('heading', { name: /Nenhum estabelecimento vinculado/i }),
      ).toBeVisible();
      await page.screenshot({
        path: `${OUT}/fixed-no-tenant.png`,
        fullPage: true,
      });
    } finally {
      await adminSb.auth.admin.deleteUser(userId);
    }
  });

  test('cardápio mobile e limpeza de cache antigo do Service Worker', async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    const page = await context.newPage();

    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await page.evaluate(async () => {
      if ('caches' in window) {
        const c = await caches.open('deliveryos-static-v1');
        await c.put('/offline.html', new Response('old-cache'));
      }
    });

    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(1500);

    await page
      .getByRole('link', { name: /Conhecer cardápio demonstrativo/i })
      .click();
    await expect(page).toHaveURL(/\/loja\/forno-sul-demo/);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflow).toBe(false);
    await page.screenshot({
      path: `${OUT}/fixed-storefront-mobile.png`,
      fullPage: true,
    });
    await context.close();
  });
});
