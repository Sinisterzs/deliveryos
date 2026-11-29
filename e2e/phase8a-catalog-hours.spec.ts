import { expect, test } from '@playwright/test';
import type { TenantFixture } from '../src/test/fixtures/disposable-tenant';
import {
  createIntegrationContext,
  type IntegrationContext,
} from '../src/test/integration/helpers';
import { createShop, login } from './support';

const OUT = 'screenshots/phase8a';

test.describe('Fase 8A — Jornada Completa do Proprietário', () => {
  let ctx: IntegrationContext;
  let shop: TenantFixture;
  let owner: { email: string; password: string };
  let staff: { email: string; password: string };

  test.beforeAll(async () => {
    ctx = createIntegrationContext();
    shop = await createShop(ctx, { acceptingOrders: true });
    owner = await ctx.createMember(shop.tenantId, 'owner');
    staff = await ctx.createMember(shop.tenantId, 'staff');
  });

  test.afterAll(async () => {
    await ctx?.cleanup();
  });

  test('jornada completa: Login -> Cardápio -> Matriz (persistência) -> Horários -> Carrinho -> Mobile', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await login(page, owner, `/admin/${shop.slug}`);
    await expect(page).toHaveURL(new RegExp(`/admin/${shop.slug}`));

    // Cardápio
    await page.getByRole('link', { name: 'Cardápio' }).first().click();
    await expect(page).toHaveURL(new RegExp(`/admin/${shop.slug}/cardapio`));
    await expect(page.getByRole('button', { name: 'Matriz de preços' })).toBeVisible({ timeout: 15000 });

    await page.getByRole('button', { name: 'Categorias' }).click();
    await expect(page.getByText('Nova categoria')).toBeVisible();
    await page.screenshot({ path: `${OUT}/categories.png`, fullPage: true });

    await page.getByRole('button', { name: 'Tamanhos' }).click();
    await expect(page.getByText('Novo tamanho de pizza')).toBeVisible();
    await page.screenshot({ path: `${OUT}/sizes.png`, fullPage: true });

    await page.getByRole('button', { name: 'Sabores' }).click();
    await expect(page.getByText('Novo sabor de pizza')).toBeVisible();
    await page.screenshot({ path: `${OUT}/flavors.png`, fullPage: true });

    await page.getByRole('button', { name: 'Bordas' }).click();
    await expect(page.getByText(/Catupiry/i)).toBeVisible();
    await page.screenshot({ path: `${OUT}/crusts-extras.png`, fullPage: true });

    // Matriz de preços: editar, salvar, recarregar e confirmar persistência
    await page.getByRole('button', { name: 'Matriz de preços' }).click();
    const priceInput = page.getByLabel('Preço Margherita Média');
    await expect(priceInput).toBeVisible();
    await priceInput.fill('61,50');
    await page.getByRole('button', { name: /Salvar matriz/i }).click();
    await expect(page.getByText(/Matriz de preços salva com sucesso/i)).toBeVisible({ timeout: 10000 });

    await page.reload({ waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Matriz de preços' }).click();
    await expect(page.getByLabel('Preço Margherita Média')).toHaveValue('61,50');
    await page.screenshot({ path: `${OUT}/matrix.png`, fullPage: true });

    // Entregas -> Horários (Desktop, Tablet 768, Mobile 390)
    await page.getByRole('link', { name: 'Entregas' }).first().click();
    await expect(page).toHaveURL(new RegExp(`/admin/${shop.slug}/entregas`));
    await expect(page.getByText(/Horários de Funcionamento \(Horário de Brasília\)/i)).toBeVisible({ timeout: 15000 });
    await page.screenshot({ path: `${OUT}/hours-desktop.png`, fullPage: true });

    await page.setViewportSize({ width: 768, height: 1024 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);

    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
    await page.screenshot({ path: `${OUT}/hours-mobile.png`, fullPage: true });

    // Revalidação explícita do carrinho no checkout
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/loja/${shop.slug}`, { waitUntil: 'networkidle' });
    await page.evaluate(
      ({ slug, tenantId, productId }) => {
        localStorage.setItem(
          'deliveryos-cart-v1',
          JSON.stringify({
            state: {
              cartsByTenant: {
                [slug]: [
                  {
                    id: 'test-reval-1',
                    productId,
                    kind: 'standard',
                    tenantId,
                    name: 'Refrigerante',
                    quantity: 1,
                    previewUnitPriceCents: 990,
                  },
                ],
              },
            },
            version: 0,
          }),
        );
      },
      { slug: shop.slug, tenantId: shop.tenantId, productId: shop.ids.drink },
    );
    await page.goto(`/loja/${shop.slug}/checkout`, { waitUntil: 'networkidle' });
    await expect(page.getByText(/O cardápio foi atualizado enquanto você montava o pedido/i)).toBeVisible({ timeout: 10000 });
    await page.screenshot({ path: `${OUT}/cart-revalidation.png`, fullPage: true });
    await page.getByRole('button', { name: /Confirmar alterações e atualizar total/i }).click();
    await expect(page.getByText(/O cardápio foi atualizado enquanto você montava o pedido/i)).toHaveCount(0);

    expect(pageErrors).toEqual([]);
  });

  test('operador (staff) vê matriz e horários em modo somente leitura', async ({
    page,
  }) => {
    await login(page, staff, `/admin/${shop.slug}`);
    await expect(page).toHaveURL(new RegExp(`/admin/${shop.slug}`));

    await page.getByRole('link', { name: 'Cardápio' }).first().click();
    await expect(page).toHaveURL(new RegExp(`/admin/${shop.slug}/cardapio`));
    await expect(page.getByRole('button', { name: 'Matriz de preços' })).toBeVisible({ timeout: 15000 });
    await page.getByRole('button', { name: 'Matriz de preços' }).click();
    await expect(page.getByRole('button', { name: /Salvar matriz/i })).toHaveCount(0);

    await page.getByRole('link', { name: 'Entregas' }).first().click();
    await expect(page).toHaveURL(new RegExp(`/admin/${shop.slug}/entregas`));
    await expect(page.getByRole('button', { name: /Salvar horários/i })).toHaveCount(0);
  });
});
