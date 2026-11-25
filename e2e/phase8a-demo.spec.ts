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
const BASE = process.env.DEMO_E2E_BASE_URL ?? 'http://localhost:4177';
const OUT =
  'C:/Users/kelma/.gemini/antigravity/brain/20829b04-33f1-4142-8f67-1fac5b7bc943/screenshots';

test.describe('Fase 8A — Jornada Completa do Proprietário (avukyvswquwluxuzogrg)', () => {
  test('jornada completa: Landing -> Login -> Cardápio -> Matriz (persistência) -> Horários -> Carrinho -> Mobile', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error') consoleErrors.push(m.text());
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await page.getByRole('link', { name: /Área do estabelecimento/i }).first().click();
    await expect(page).toHaveURL(/\/login$/);

    await page.getByLabel('E-mail').fill(demoEnv.DEMO_OWNER_EMAIL ?? '');
    await page.getByLabel('Senha').fill(demoEnv.DEMO_OWNER_PASSWORD ?? '');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page).toHaveURL(/\/admin\/forno-sul-demo/);

    // Cardápio
    await page.getByRole('link', { name: 'Cardápio' }).first().click();
    await expect(page).toHaveURL(/\/admin\/forno-sul-demo\/cardapio/);
    await expect(page.getByRole('button', { name: 'Matriz de preços' })).toBeVisible({ timeout: 15000 });

    await page.getByRole('button', { name: 'Categorias' }).click();
    await expect(page.getByText('Nova categoria')).toBeVisible();
    await page.screenshot({ path: `${OUT}/phase8a-categories.png`, fullPage: true });

    await page.getByRole('button', { name: 'Tamanhos' }).click();
    await expect(page.getByText('Novo tamanho de pizza')).toBeVisible();
    await page.screenshot({ path: `${OUT}/phase8a-sizes.png`, fullPage: true });

    await page.getByRole('button', { name: 'Sabores' }).click();
    await expect(page.getByText('Novo sabor de pizza')).toBeVisible();
    await page.screenshot({ path: `${OUT}/phase8a-flavors.png`, fullPage: true });

    await page.getByRole('button', { name: 'Bordas' }).click();
    await expect(page.getByText(/Borda tradicional/i)).toBeVisible();
    await page.screenshot({ path: `${OUT}/phase8a-crusts-extras.png`, fullPage: true });

    // Matriz de preços: editar, salvar, recarregar, confirmar persistência e restaurar
    await page.getByRole('button', { name: 'Matriz de preços' }).click();
    const priceInput = page.getByLabel('Preço Margherita Artesanal Broto');
    await expect(priceInput).toBeVisible();
    const originalPrice = await priceInput.inputValue();
    await priceInput.fill('51,50');
    await page.getByRole('button', { name: /Salvar matriz/i }).click();
    await expect(page.getByText(/Matriz de preços salva com sucesso/i)).toBeVisible({ timeout: 10000 });

    await page.reload({ waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Matriz de preços' }).click();
    await expect(page.getByLabel('Preço Margherita Artesanal Broto')).toHaveValue('51,50');
    await page.screenshot({ path: `${OUT}/phase8a-matrix.png`, fullPage: true });

    // Restaurar preço original
    await page.getByLabel('Preço Margherita Artesanal Broto').fill(originalPrice);
    await page.getByRole('button', { name: /Salvar matriz/i }).click();
    await expect(page.getByText(/Matriz de preços salva com sucesso/i)).toBeVisible({ timeout: 10000 });

    // Entregas -> Horários (Desktop, Tablet 768, Mobile 390)
    await page.getByRole('link', { name: 'Entregas' }).first().click();
    await expect(page).toHaveURL(/\/admin\/forno-sul-demo\/entregas/);
    await expect(page.getByText(/Horários de Funcionamento \(Horário de Brasília\)/i)).toBeVisible({ timeout: 15000 });
    await page.screenshot({ path: `${OUT}/phase8a-hours-desktop.png`, fullPage: true });

    await page.setViewportSize({ width: 768, height: 1024 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);

    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
    await page.screenshot({ path: `${OUT}/phase8a-hours-mobile.png`, fullPage: true });

    // Revalidação explícita do carrinho no checkout
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${BASE}/loja/forno-sul-demo`, { waitUntil: 'networkidle' });
    await page.evaluate(() => {
      localStorage.setItem(
        'deliveryos-cart-v1',
        JSON.stringify({
          state: {
            cartsByTenant: {
              'forno-sul-demo': [
                {
                  id: 'test-reval-1',
                  productId: '40000000-0000-4000-a000-000000000103',
                  kind: 'standard',
                  tenantId: '00000000-0000-4000-a000-000000000002',
                  name: 'Refrigerante 2L (Demo)',
                  quantity: 1,
                  previewUnitPriceCents: 990,
                },
              ],
            },
          },
          version: 0,
        }),
      );
    });
    await page.goto(`${BASE}/loja/forno-sul-demo/checkout`, { waitUntil: 'networkidle' });
    await expect(page.getByText(/O cardápio foi atualizado enquanto você montava o pedido/i)).toBeVisible({ timeout: 10000 });
    await page.screenshot({ path: `${OUT}/phase8a-cart-revalidation.png`, fullPage: true });
    await page.getByRole('button', { name: /Confirmar alterações e atualizar total/i }).click();
    await expect(page.getByText(/O cardápio foi atualizado enquanto você montava o pedido/i)).toHaveCount(0);

    expect(consoleErrors).toHaveLength(0);
  });

  test('operador (staff) vê matriz e horários em modo somente leitura', async ({
    page,
  }) => {
    await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
    await page.getByLabel('E-mail').fill(demoEnv.DEMO_OPERATOR_EMAIL ?? '');
    await page.getByLabel('Senha').fill(demoEnv.DEMO_OPERATOR_PASSWORD ?? '');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page).toHaveURL(/\/admin\/forno-sul-demo/);

    await page.getByRole('link', { name: 'Cardápio' }).first().click();
    await expect(page).toHaveURL(/\/admin\/forno-sul-demo\/cardapio/);
    await expect(page.getByRole('button', { name: 'Matriz de preços' })).toBeVisible({ timeout: 15000 });
    await page.getByRole('button', { name: 'Matriz de preços' }).click();
    await expect(page.getByRole('button', { name: /Salvar matriz/i })).toHaveCount(0);

    await page.getByRole('link', { name: 'Entregas' }).first().click();
    await expect(page).toHaveURL(/\/admin\/forno-sul-demo\/entregas/);
    await expect(page.getByRole('button', { name: /Salvar horários/i })).toHaveCount(0);
  });
});
