import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { expect, test } from '@playwright/test';
import type { Database } from '../src/types/database';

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
    if (!process.env[key]) process.env[key] = value;
  }
}

loadEnvFile('.env.local');
loadEnvFile('.env.test.local');

const SUPABASE_URL = process.env.VITE_SUPABASE_URL ?? '';
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
const TENANT_B_ID = '00000000-0000-4000-a000-000000000002';
const SCREENSHOT_DIR = 'screenshots/phase5-refinement';

test.describe('Fase 5.1 — Refinamento Admin (30+ pedidos, Cardápio, Entregas, Responsividade)', () => {
  test.describe.configure({ mode: 'serial' });

  const adminClient =
    SUPABASE_URL && SERVICE_KEY
      ? createClient<Database>(SUPABASE_URL, SERVICE_KEY, {
          auth: { autoRefreshToken: false, persistSession: false },
        })
      : null;

  let tempUserId: string | null = null;
  let tempEmail = '';
  let tempPassword = '';
  const createdOrderIds: string[] = [];
  let createdProductSlug = '';

  test.beforeAll(async () => {
    if (!adminClient) return;

    const suffix = Date.now().toString(36);
    tempEmail = `e2e-p51-${suffix}@deliveryos.test`;
    tempPassword = `AdminP51!${suffix}99`;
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

    // Inserir 30 pedidos fictícios distribuídos em diferentes status e dias
    const statuses = [
      'pending_confirmation',
      'confirmed',
      'preparing',
      'ready_for_pickup',
      'out_for_delivery',
      'delivered',
    ] as const;

    const now = Date.now();
    const baseNum = Math.floor((now % 1000000) / 10) + 500;

    for (let i = 0; i < 30; i += 1) {
      const status = statuses[i % statuses.length]!;
      const daysAgo = i % 4;
      const createdAt = new Date(
        now - daysAgo * 86_400_000 - (i % 6) * 3_600_000,
      ).toISOString();
      const isPickup = i % 3 === 0;
      const isConfirmedPaid = status === 'delivered' && i % 2 === 0;

      const { data: ord } = await adminClient
        .from('orders')
        .insert({
          tenant_id: TENANT_B_ID,
          order_number: baseNum + i,
          idempotency_key: `p51-seed-${suffix}-${i}`,
          customer_name: `Cliente Fictício ${i + 1}`,
          customer_phone: '47999990000',
          fulfillment_type: isPickup ? 'pickup' : 'delivery',
          delivery_neighborhood: isPickup ? null : 'Centro',
          payment_method: i % 2 === 0 ? 'pix_on_delivery' : 'card_on_delivery',
          subtotal_cents: 5500 + (i % 5) * 1000,
          delivery_fee_cents: isPickup ? 0 : 800,
          total_cents: (isPickup ? 5500 : 6300) + (i % 5) * 1000,
          status,
          payment_confirmed_at: isConfirmedPaid ? createdAt : null,
          created_at: createdAt,
        })
        .select('id')
        .single();

      if (ord) createdOrderIds.push(ord.id);
    }
  });

  test.afterAll(async () => {
    if (!adminClient) return;
    if (createdOrderIds.length > 0) {
      await adminClient.from('orders').delete().in('id', createdOrderIds);
    }
    if (createdProductSlug) {
      await adminClient
        .from('products')
        .delete()
        .eq('tenant_id', TENANT_B_ID)
        .eq('slug', createdProductSlug);
    }
    if (tempUserId) {
      await adminClient.auth.admin.deleteUser(tempUserId);
    }
    await adminClient
      .from('tenants')
      .update({ accepting_orders: false, is_manually_open: true })
      .eq('id', TENANT_B_ID);
  });

  test('valida dashboard preenchido, 30+ pedidos, cardápio CRUD, entregas, responsividade e gera screenshots', async ({
    page,
  }) => {
    test.skip(!adminClient || !tempUserId, 'Supabase não configurado');

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/login?redirect=/admin/forno-sul-demo');
    await page.getByLabel(/E-mail/i).fill(tempEmail);
    await page.getByLabel(/Senha/i).fill(tempPassword);
    await page.getByRole('button', { name: 'Entrar' }).click();

    // 1. Dashboard preenchido (7 dias para pegar todos os dias fictícios)
    await expect(
      page.getByRole('heading', { name: 'Visão geral' }),
    ).toBeVisible({ timeout: 15000 });
    await page.getByRole('button', { name: '7 dias' }).click();
    await expect(page.getByText('Pagamentos confirmados')).toBeVisible();
    await expect(page.getByText('Vendas por dia')).toBeVisible();
    await expect(page.getByText(/Proprietário/)).toBeVisible();
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/01-dashboard-filled.png`,
      fullPage: true,
    });

    // 2. Central de pedidos com 30+ pedidos
    await page.getByRole('link', { name: 'Pedidos' }).click();
    await expect(
      page.getByRole('heading', { name: 'Central de Pedidos' }),
    ).toBeVisible({ timeout: 15000 });
    await expect(page.getByText('Quadro de pedidos')).toBeVisible();
    await expect(page.getByText('Cliente Fictício 1').first()).toBeVisible({
      timeout: 15000,
    });
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/02-orders-board-30plus.png`,
      fullPage: true,
    });

    // 3. Detalhes do pedido e Comanda
    await page.getByRole('button', { name: 'Detalhes' }).first().click();
    await expect(
      page.getByRole('button', { name: 'Imprimir comanda' }),
    ).toBeVisible();
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/03-order-detail.png`,
    });

    await page.getByRole('button', { name: 'Imprimir comanda' }).click();
    await expect(
      page.getByRole('button', { name: 'Fechar comanda' }),
    ).toBeVisible();
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/04-comanda.png`,
    });
    await page.getByRole('button', { name: 'Fechar comanda' }).click();
    await page.getByRole('button', { name: 'Fechar detalhes' }).click();

    // 4. Cardápio preenchido + cadastro de produto
    await page.getByRole('link', { name: 'Cardápio' }).click();
    await expect(
      page.getByRole('heading', { name: 'Cardápio' }),
    ).toBeVisible({ timeout: 15000 });
    await expect(
      page.getByRole('button', { name: 'Editar' }).first(),
    ).toBeVisible({
      timeout: 15000,
    });
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/05-menu-filled.png`,
      fullPage: true,
    });

    await page.getByRole('button', { name: 'Novo produto' }).click();
    await expect(
      page.getByRole('heading', { name: 'Cadastrar produto' }),
    ).toBeVisible();
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/06-menu-create-product.png`,
    });

    const prodTitle = `Pizza Teste P51 ${Date.now().toString(36)}`;
    await page.getByLabel(/Nome do produto/i).fill(prodTitle);
    await page.getByRole('button', { name: 'Salvar produto' }).click();
    await expect(page.getByText(prodTitle)).toBeVisible({ timeout: 10000 });

    const { data: createdProd } = await adminClient!
      .from('products')
      .select('slug')
      .eq('tenant_id', TENANT_B_ID)
      .eq('name', prodTitle)
      .single();
    createdProductSlug = createdProd?.slug ?? '';

    // 5. Configurações de Entrega preenchidas
    await page.getByRole('link', { name: 'Entregas' }).click();
    await expect(
      page.getByRole('heading', { name: 'Configurações de Entrega' }),
    ).toBeVisible({ timeout: 15000 });
    await expect(page.getByText('Centro').first()).toBeVisible({
      timeout: 15000,
    });
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/07-delivery-settings.png`,
      fullPage: true,
    });

    // 6. Responsividade sem rolagem horizontal (390px e 360px)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'Abrir menu' }).click();
    await page.getByRole('link', { name: 'Pedidos' }).click();
    await expect(page.getByText('Cliente Fictício 1').first()).toBeVisible({
      timeout: 15000,
    });
    const overflow390 = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow390).toBe(false);
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/08-mobile-390-orders.png`,
      fullPage: true,
    });

    await page.setViewportSize({ width: 360, height: 800 });
    await page.getByRole('button', { name: 'Abrir menu' }).click();
    await page.getByRole('link', { name: 'Cardápio' }).click();
    await expect(
      page.getByRole('button', { name: 'Editar' }).first(),
    ).toBeVisible({
      timeout: 15000,
    });
    const overflow360 = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow360).toBe(false);
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/09-mobile-360-menu.png`,
      fullPage: true,
    });
  });
});
