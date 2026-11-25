import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { expect, test } from '@playwright/test';

function loadEnvFile(filename: string) {
  const fullPath = path.resolve(process.cwd(), filename);
  if (!fs.existsSync(fullPath)) return;
  const lines = fs.readFileSync(fullPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    const value = trimmed.slice(eqIndex + 1).trim();
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

loadEnvFile('.env.local');
loadEnvFile('.env.test.local');

const SUPABASE_URL = process.env.VITE_SUPABASE_URL ?? '';
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
const TENANT_B_ID = '00000000-0000-4000-a000-000000000002';
const SCREENSHOT_DIR = 'c:/Users/kelma/Documents/DeliveryOS/screenshots';

test.describe('Fase 5 — Demonstração E2E Dois Contextos (forno-sul-demo)', () => {
  test.describe.configure({ mode: 'serial' });

  const adminClient =
    SUPABASE_URL && SERVICE_KEY
      ? createClient(SUPABASE_URL, SERVICE_KEY, {
          auth: { autoRefreshToken: false, persistSession: false },
        })
      : null;

  let tempUserId: string | null = null;
  let tempEmail = '';
  let tempPassword = '';
  let createdOrderToken: string | null = null;

  test.beforeAll(async () => {
    if (!adminClient) return;
    await adminClient
      .from('tenants')
      .update({ accepting_orders: true, is_manually_open: true })
      .eq('id', TENANT_B_ID);

    const suffix = Date.now().toString(36);
    tempEmail = `e2e-admin-${suffix}@deliveryos.test`;
    tempPassword = `AdminPass!${suffix}99`;
    const { data: u } = await adminClient.auth.admin.createUser({
      email: tempEmail,
      password: tempPassword,
      email_confirm: true,
    });
    if (u.user) {
      tempUserId = u.user.id;
      await adminClient.from('tenant_members').insert({
        tenant_id: TENANT_B_ID,
        user_id: u.user.id,
        role: 'owner',
        is_active: true,
      });
    }
  });

  test.afterAll(async () => {
    if (!adminClient) return;
    await adminClient
      .from('tenants')
      .update({ accepting_orders: false, is_manually_open: true })
      .eq('id', TENANT_B_ID);

    if (createdOrderToken) {
      await adminClient
        .from('orders')
        .delete()
        .eq('tracking_token', createdOrderToken);
    }
    if (tempUserId) {
      await adminClient.auth.admin.deleteUser(tempUserId);
    }
  });

  test('fluxo completo consumidor <-> operador + screenshots administrativas', async ({
    browser,
  }) => {
    test.skip(!adminClient || !tempUserId, 'Supabase não configurado');

    const operatorContext = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const consumerContext = await browser.newContext({
      viewport: { width: 1280, height: 860 },
    });

    const operatorPage = await operatorContext.newPage();
    const consumerPage = await consumerContext.newPage();

    // 1. Operador faz login no painel administrativo
    await operatorPage.goto('/login?redirect=/admin/forno-sul-demo/pedidos');
    await operatorPage.getByLabel(/E-mail/i).fill(tempEmail);
    await operatorPage.getByLabel(/Senha/i).fill(tempPassword);
    await operatorPage.getByRole('button', { name: 'Entrar' }).click();

    await expect(
      operatorPage.getByRole('heading', { name: /Central de Pedidos/i }),
    ).toBeVisible();
    await operatorPage.getByRole('button', { name: /Ativar som/i }).click();

    // 2. Consumidor monta pizza e envia pedido real
    await consumerPage.goto('/loja/forno-sul-demo');
    await consumerPage.getByRole('button', { name: 'Montar pizza' }).click();
    const modal = consumerPage.getByRole('dialog');
    await modal.getByRole('button', { name: /Margherita Artesanal/i }).click();
    await modal.getByRole('button', { name: /Adicionar ao carrinho/i }).click();

    await consumerPage.goto('/loja/forno-sul-demo/checkout');
    await consumerPage.getByLabel(/Nome completo/i).fill('Cliente Demo E2E');
    await consumerPage.getByLabel(/Telefone/i).fill('47999996666');
    await consumerPage.getByLabel(/Rua/i).fill('Avenida Atlântica');
    await consumerPage.getByLabel(/Número/i).fill('100');
    await consumerPage.getByRole('button', { name: /Confirmar pedido/i }).click();

    await expect(consumerPage).toHaveURL(/\/loja\/forno-sul-demo\/pedido\//);
    createdOrderToken = consumerPage.url().split('/').pop() ?? null;

    // 3. Operador recebe pedido e captura screenshot da Central de Pedidos
    await expect(operatorPage.getByText('Cliente Demo E2E')).toBeVisible({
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
    await operatorPage.goto('/admin/forno-sul-demo');
    await expect(
      operatorPage.getByRole('heading', { name: /Visão geral/i }),
    ).toBeVisible();
    await operatorPage.screenshot({
      path: `${SCREENSHOT_DIR}/11-admin-dashboard.png`,
    });

    await operatorPage.goto('/admin/forno-sul-demo/cardapio');
    await expect(
      operatorPage.getByRole('heading', { name: /Cardápio/i }),
    ).toBeVisible();
    await operatorPage.screenshot({
      path: `${SCREENSHOT_DIR}/15-admin-menu.png`,
    });

    await operatorPage.goto('/admin/forno-sul-demo/entregas');
    await expect(
      operatorPage.getByRole('heading', { name: /Configurações de Entrega/i }),
    ).toBeVisible();
    await operatorPage.screenshot({
      path: `${SCREENSHOT_DIR}/16-admin-delivery.png`,
    });

    await operatorPage.setViewportSize({ width: 390, height: 844 });
    await operatorPage.goto('/admin/forno-sul-demo/pedidos');
    await operatorPage.screenshot({
      path: `${SCREENSHOT_DIR}/17-admin-mobile-390.png`,
    });

    await operatorContext.close();
    await consumerContext.close();
  });
});
