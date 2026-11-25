import { expect, test } from '@playwright/test';

const SCREENSHOT_DIR =
  'C:/Users/kelma/.gemini/antigravity/brain/20829b04-33f1-4142-8f67-1fac5b7bc943/screenshots';

test.describe('DeliveryOS — Campos Pizza Storefront (Fase 2 Refinada)', () => {
  test('fluxo completo desktop (1440x900) com pizza dividida e screenshots', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/loja/campos-pizza');

    await expect(
      page.getByRole('heading', {
        level: 1,
        name: /Combo Super Gigante \+ Brotinho Doce/i,
      }),
    ).toBeVisible();

    await page.screenshot({
      path: `${SCREENSHOT_DIR}/01-desktop-storefront.png`,
      fullPage: false,
    });

    // Abrir modal de personalização de pizza e selecionar 2 sabores
    await page.getByRole('button', { name: 'Montar pizza' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    await dialog.getByRole('button', { name: /Calabresa/i }).click();
    await dialog.getByRole('button', { name: /^Mussarela/i }).click();
    await expect(
      dialog.getByText(/Todos os 2 sabores escolhidos/i),
    ).toBeVisible();

    await page.screenshot({
      path: `${SCREENSHOT_DIR}/02-desktop-pizza-modal.png`,
      fullPage: false,
    });

    await dialog.getByRole('button', { name: /Adicionar ao carrinho/i }).click();

    // Ir para o checkout
    await page.goto('/loja/campos-pizza/checkout');
    await expect(
      page.getByRole('heading', { name: /Finalizar Pedido/i }),
    ).toBeVisible();
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/03-desktop-checkout.png`,
      fullPage: false,
    });

    await page.goto('/loja/campos-pizza/pedido/tok_demo_123');
    await expect(
      page.getByRole('heading', { name: /Confirmado/i }),
    ).toBeVisible();
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/04-desktop-tracking.png`,
      fullPage: false,
    });
  });

  test('responsividade mobile sem rolagem horizontal (360px, 390px e 430px)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 430, height: 932 });
    await page.goto('/loja/campos-pizza');

    const overflow430 = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflow430).toBe(false);

    await page.setViewportSize({ width: 390, height: 844 });
    const overflow390 = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflow390).toBe(false);

    await page.screenshot({
      path: `${SCREENSHOT_DIR}/05-mobile-390-storefront.png`,
      fullPage: false,
    });

    await page.getByRole('button', { name: 'Montar pizza' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    await dialog.getByRole('button', { name: /Calabresa/i }).click();
    await dialog.getByRole('button', { name: /^Mussarela/i }).click();

    await page.screenshot({
      path: `${SCREENSHOT_DIR}/06-mobile-390-modal.png`,
      fullPage: false,
    });

    await dialog.getByRole('button', { name: /Adicionar ao carrinho/i }).click();

    // Verificar em 360px com barra inferior de carrinho
    await page.setViewportSize({ width: 360, height: 800 });
    const overflow360 = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflow360).toBe(false);

    await expect(page.getByRole('link', { name: /Ver carrinho/i })).toBeVisible();
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/07-mobile-360-cart-bar.png`,
      fullPage: false,
    });
  });
});
