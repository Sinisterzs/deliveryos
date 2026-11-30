import { expect, test } from '@playwright/test';
import type { TenantFixture } from '../src/test/fixtures/disposable-tenant';
import {
  createIntegrationContext,
  type IntegrationContext,
} from '../src/test/integration/helpers';
import { createShop } from './support';

test.describe('Fase 4 — Fluxo Real Completo', () => {
  test.describe.configure({ mode: 'serial' });

  let ctx: IntegrationContext;
  let shop: TenantFixture;
  let closedShop: TenantFixture;

  test.beforeAll(async () => {
    ctx = createIntegrationContext();
    shop = await createShop(ctx, { acceptingOrders: true });
    closedShop = await createShop(ctx);
  });

  test.afterAll(async () => {
    await ctx?.cleanup();
  });

  test('persiste carrinho após reload, cria pedido real no Supabase e acompanha após reload', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto(`/loja/${shop.slug}`);

    await expect(
      page.getByRole('heading', { level: 1, name: new RegExp(shop.slug) }),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Montar pizza' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    await dialog.getByRole('button', { name: /Margherita/i }).click();
    await dialog.getByRole('button', { name: /Calabresa/i }).click();
    await dialog.getByRole('button', { name: /Adicionar ao carrinho/i }).click();

    // Recarrega a página e confirma persistência do carrinho
    await page.reload();
    await expect(
      page.getByRole('button', { name: /Abrir carrinho \(1 item\)/i }),
    ).toBeVisible();

    await page.goto(`/loja/${shop.slug}/checkout`);
    await page.getByLabel(/Nome completo/i).fill('Consumidor E2E Fictício');
    await page.getByLabel(/Telefone/i).fill('47999995555');
    await page.getByLabel(/Rua/i).fill('Avenida Atlântica');
    await page.getByLabel(/Número/i).fill('100');

    await page.getByRole('button', { name: /Confirmar pedido/i }).click();

    await expect(page).toHaveURL(
      new RegExp(`/loja/${shop.slug}/pedido/[a-f0-9]+$`),
    );

    await expect(
      page.getByRole('heading', { name: /Aguardando confirmação/i }),
    ).toBeVisible();

    // Recarrega acompanhamento e confirma persistência real no banco
    await page.reload();
    await expect(
      page.getByRole('heading', { name: /Aguardando confirmação/i }),
    ).toBeVisible();
  });

  test('loja sem recebimento habilitado bloqueia o checkout', async ({ page }) => {
    await page.goto(`/loja/${closedShop.slug}`);
    await page.getByRole('button', { name: 'Montar pizza' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: /Calabresa/i }).click();
    await dialog.getByRole('button', { name: /Adicionar ao carrinho/i }).click();

    await page.goto(`/loja/${closedShop.slug}/checkout`);
    await expect(
      page.getByText(/Recebimento de pedidos desabilitado/i),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: /Confirmar pedido/i }),
    ).toBeDisabled();
  });
});
