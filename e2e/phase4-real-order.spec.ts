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

test.describe('Fase 4 — Fluxo Real Completo (forno-sul-demo)', () => {
  test.describe.configure({ mode: 'serial' });
  const adminClient =
    SUPABASE_URL && SERVICE_KEY
      ? createClient(SUPABASE_URL, SERVICE_KEY, {
          auth: { autoRefreshToken: false, persistSession: false },
        })
      : null;

  let createdToken: string | null = null;

  test.beforeAll(async () => {
    if (!adminClient) return;
    await adminClient
      .from('tenants')
      .update({ accepting_orders: true, is_manually_open: true })
      .eq('id', TENANT_B_ID);
  });

  test.afterAll(async () => {
    if (!adminClient) return;
    await adminClient
      .from('tenants')
      .update({ accepting_orders: false, is_manually_open: true })
      .eq('id', TENANT_B_ID);
    if (createdToken) {
      await adminClient
        .from('orders')
        .delete()
        .eq('tracking_token', createdToken);
    }
  });

  test('persiste carrinho após reload, cria pedido real no Supabase e acompanha após reload', async ({
    page,
  }) => {
    test.skip(!adminClient, 'Credenciais Supabase não configuradas');

    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto('/loja/forno-sul-demo');

    await expect(
      page.getByRole('heading', { level: 1, name: /Forno Sul/i }),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Montar pizza' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    await dialog.getByRole('button', { name: /Margherita Artesanal/i }).click();
    await dialog.getByRole('button', { name: /Calabresa da Casa/i }).click();
    await dialog.getByRole('button', { name: /Adicionar ao carrinho/i }).click();

    // Recarrega a página e confirma persistência do carrinho
    await page.reload();
    await expect(
      page.getByRole('button', { name: /Abrir carrinho \(1 item\)/i }),
    ).toBeVisible();

    await page.goto('/loja/forno-sul-demo/checkout');
    await page.getByLabel(/Nome completo/i).fill('Consumidor E2E Fictício');
    await page.getByLabel(/Telefone/i).fill('47999995555');
    await page.getByLabel(/Rua/i).fill('Avenida Atlântica');
    await page.getByLabel(/Número/i).fill('100');

    await page.getByRole('button', { name: /Confirmar pedido/i }).click();

    await expect(page).toHaveURL(/\/loja\/forno-sul-demo\/pedido\/[a-f0-9]+$/);
    createdToken = page.url().split('/').pop() ?? null;

    await expect(
      page.getByRole('heading', { name: /Aguardando confirmação/i }),
    ).toBeVisible();

    // Recarrega acompanhamento e confirma persistência real no banco
    await page.reload();
    await expect(
      page.getByRole('heading', { name: /Aguardando confirmação/i }),
    ).toBeVisible();
  });

  test('campos-pizza mantém recebimento de pedidos reais desabilitado', async ({
    page,
  }) => {
    await page.goto('/loja/campos-pizza');
    await page.getByRole('button', { name: 'Montar pizza' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: /Calabresa/i }).click();
    await dialog.getByRole('button', { name: /Adicionar ao carrinho/i }).click();

    await page.goto('/loja/campos-pizza/checkout');
    await expect(
      page.getByText(/Recebimento de pedidos desabilitado/i),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: /Confirmar pedido/i }),
    ).toBeDisabled();
  });
});
