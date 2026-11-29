import { expect, test } from '@playwright/test';
import type { TenantFixture } from '../src/test/fixtures/disposable-tenant';
import {
  createIntegrationContext,
  type IntegrationContext,
} from '../src/test/integration/helpers';
import { createShop, login } from './support';

const SCREENSHOT_DIR = 'screenshots';

test.describe('Fase 5 — Demonstração E2E Dois Contextos', () => {
  test.describe.configure({ mode: 'serial' });

  let ctx: IntegrationContext;
  let shop: TenantFixture;
  let operator: { email: string; password: string };

  test.beforeAll(async () => {
    ctx = createIntegrationContext();
    shop = await createShop(ctx, { acceptingOrders: true });
    operator = await ctx.createMember(shop.tenantId, 'owner');
  });

  test.afterAll(async () => {
    await ctx?.cleanup();
  });

  test('fluxo completo consumidor <-> operador + screenshots administrativas', async ({
    browser,
  }) => {
    const operatorContext = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const consumerContext = await browser.newContext({
      viewport: { width: 1280, height: 860 },
    });

    const operatorPage = await operatorContext.newPage();
    const consumerPage = await consumerContext.newPage();

    // 1. Operador faz login no painel administrativo
    await login(operatorPage, operator, `/admin/${shop.slug}/pedidos`);

    await expect(
      operatorPage.getByRole('heading', { name: /Central de Pedidos/i }),
    ).toBeVisible();
    await operatorPage.getByRole('button', { name: /Ativar som/i }).click();

    // 2. Consumidor monta pizza e envia pedido real
    await consumerPage.goto(`/loja/${shop.slug}`);
    await consumerPage.getByRole('button', { name: 'Montar pizza' }).click();
    const modal = consumerPage.getByRole('dialog');
    await modal.getByRole('button', { name: /Margherita/i }).click();
    await modal.getByRole('button', { name: /Adicionar ao carrinho/i }).click();

    await consumerPage.goto(`/loja/${shop.slug}/checkout`);
    await consumerPage.getByLabel(/Nome completo/i).fill('Cliente Demo E2E');
    await consumerPage.getByLabel(/Telefone/i).fill('47999996666');
    await consumerPage.getByLabel(/Rua/i).fill('Avenida Atlântica');
    await consumerPage.getByLabel(/Número/i).fill('100');
    await consumerPage.getByRole('button', { name: /Confirmar pedido/i }).click();

    await expect(consumerPage).toHaveURL(new RegExp(`/loja/${shop.slug}/pedido/`));

    // 3. Operador recebe pedido e captura screenshot da Central de Pedidos
    await expect(operatorPage.getByText('Cliente Demo E2E', { exact: true })).toBeVisible({
      timeout: 12_000,
    });
    await operatorPage.screenshot({
      path: `${SCREENSHOT_DIR}/12-admin-orders.png`,
    });

    // 4. Operador abre detalhes e comanda
    await operatorPage.getByRole('button', { name: 'Detalhes' }).first().click();
    await operatorPage.screenshot({
      path: `${SCREENSHOT_DIR}/13-admin-order-detail.png`,
    });

    await operatorPage.getByRole('button', { name: /Imprimir comanda/i }).click();
    await operatorPage.screenshot({
      path: `${SCREENSHOT_DIR}/14-admin-comanda.png`,
    });
    await operatorPage.getByRole('button', { name: 'Fechar comanda' }).click();

    // 5. Operador aceita e conclui o pedido
    const orderCard = operatorPage
      .locator('article', { hasText: 'Cliente Demo E2E' })
      .first();
    await operatorPage.getByRole('button', { name: 'Aceitar pedido' }).click();
    await orderCard.getByRole('button', { name: 'Detalhes' }).click();
    await operatorPage.getByRole('button', { name: 'Iniciar preparação' }).click();
    await orderCard.getByRole('button', { name: 'Detalhes' }).click();
    await operatorPage.getByRole('button', { name: 'Despachar entrega' }).click();
    await orderCard.getByRole('button', { name: 'Detalhes' }).click();
    await operatorPage.getByRole('button', { name: 'Concluir pedido' }).click();

    // 6. Consumidor vê pedido concluído
    await consumerPage.reload();
    await expect(
      consumerPage.getByRole('heading', { name: /Entregue/i }),
    ).toBeVisible();

    // 7. Screenshots de Dashboard, Cardápio, Entregas e Mobile
    await operatorPage.goto(`/admin/${shop.slug}`);
    await expect(
      operatorPage.getByRole('heading', { name: /Visão geral/i }),
    ).toBeVisible();
    await operatorPage.screenshot({
      path: `${SCREENSHOT_DIR}/11-admin-dashboard.png`,
    });

    await operatorPage.goto(`/admin/${shop.slug}/cardapio`);
    await expect(
      operatorPage.getByRole('heading', { name: /Cardápio/i }),
    ).toBeVisible();
    await operatorPage.screenshot({
      path: `${SCREENSHOT_DIR}/15-admin-menu.png`,
    });

    await operatorPage.goto(`/admin/${shop.slug}/entregas`);
    await expect(
      operatorPage.getByRole('heading', { name: /Configurações de Entrega/i }),
    ).toBeVisible();
    await operatorPage.screenshot({
      path: `${SCREENSHOT_DIR}/16-admin-delivery.png`,
    });

    await operatorPage.setViewportSize({ width: 390, height: 844 });
    await operatorPage.goto(`/admin/${shop.slug}/pedidos`);
    await operatorPage.screenshot({
      path: `${SCREENSHOT_DIR}/17-admin-mobile-390.png`,
    });

    await operatorContext.close();
    await consumerContext.close();
  });
});
