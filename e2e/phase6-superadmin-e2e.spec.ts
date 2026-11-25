import crypto from 'node:crypto';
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

function base32Decode(encoded: string): Buffer {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const clean = encoded.replace(/=+$/, '').toUpperCase();
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const char of clean) {
    const idx = alphabet.indexOf(char);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

function generateTotp(secret: string): string {
  const key = base32Decode(secret);
  const counter = Math.floor(Date.now() / 1000 / 30);
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const hmac = crypto.createHmac('sha1', key).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(code % 1_000_000).padStart(6, '0');
}

loadEnvFile('.env.local');
loadEnvFile('.env.test.local');

const SUPABASE_URL = process.env.VITE_SUPABASE_URL ?? '';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
const canRun = Boolean(SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY);

test.describe.configure({ mode: 'serial' });

test.describe('Phase 6 — SuperAdmin E2E & Onboarding Completo', () => {
  const suffix = Date.now().toString(36);
  const saEmail = `sa-e2e-${suffix}@deliveryos.test`;
  const saPass = `SuperE2E!${suffix}99`;
  const demoSlug = `bella-massa-demo-${suffix}`;
  const ownerEmail = `bella-owner-${suffix}@deliveryos.test`;
  let saUserId = '';
  let createdTenantId = '';

  test.beforeAll(async () => {
    if (!canRun) return;
    const admin = createClient<Database>(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data } = await admin.auth.admin.createUser({
      email: saEmail,
      password: saPass,
      email_confirm: true,
      user_metadata: { full_name: 'SuperAdmin E2E' },
    });
    if (!data.user) throw new Error('Falha ao criar superadmin E2E');
    saUserId = data.user.id;
    await admin
      .from('profiles')
      .update({ is_superadmin: true })
      .eq('id', saUserId);
  });

  test.afterAll(async () => {
    if (!canRun) return;
    const admin = createClient<Database>(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    if (createdTenantId) {
      await admin.from('tenants').delete().eq('id', createdTenantId);
    }
    if (saUserId) {
      await admin.auth.admin.deleteUser(saUserId);
    }
  });

  test('completes SuperAdmin MFA setup, 6-step onboarding, finance, audit, and captures 7 screenshots', async ({
    page,
  }) => {
    test.skip(!canRun, 'Credenciais Supabase não configuradas');

    // 1. Login SuperAdmin
    await page.goto('/login?redirect=/superadmin/configuracoes');
    await page.getByLabel('E-mail').fill(saEmail);
    await page.getByLabel('Senha').fill(saPass);
    await page.getByRole('button', { name: 'Entrar' }).click();

    await expect(
      page.getByRole('heading', { name: 'Configurações da Plataforma e MFA' }),
    ).toBeVisible({ timeout: 15000 });

    // 2. Ativar MFA TOTP na UI
    await page.getByRole('button', { name: 'Ativar novo fator MFA' }).click();
    const secretEl = page.locator('code');
    await expect(secretEl).toBeVisible({ timeout: 10000 });
    const secret = (await secretEl.textContent())?.trim() ?? '';
    const totp = generateTotp(secret);
    await page.getByLabel('Código de 6 dígitos').fill(totp);
    await page.getByRole('button', { name: 'Confirmar e ativar' }).click();
    await expect(page.getByText('MFA AAL2 Ativo')).toBeVisible({
      timeout: 10000,
    });

    // 3. Dashboard Global + Screenshot 18
    await page.getByRole('link', { name: 'Visão geral' }).click();
    await expect(
      page.getByRole('heading', { name: 'Visão Geral da Plataforma' }),
    ).toBeVisible();
    await expect(page.getByText('MRR Contratado')).toBeVisible({
      timeout: 15000,
    });
    await page.screenshot({
      path: 'screenshots/18-superadmin-dashboard.png',
      fullPage: true,
    });

    // 4. Estabelecimentos + Screenshot 19
    await page.getByRole('link', { name: 'Estabelecimentos' }).click();
    await expect(
      page.getByRole('heading', { name: 'Estabelecimentos' }),
    ).toBeVisible();
    await expect(page.getByText('Campos Pizza')).toBeVisible({ timeout: 15000 });
    await page.screenshot({
      path: 'screenshots/19-superadmin-tenants.png',
      fullPage: true,
    });

    // 5. Onboarding 6 etapas + Screenshot 20
    await page.getByRole('link', { name: 'Novo estabelecimento' }).click();
    await expect(
      page.getByRole('heading', { name: 'Onboarding de Estabelecimento' }),
    ).toBeVisible();
    await page.getByPlaceholder('Ex: Bella Massa Demo').fill('Bella Massa Demo');
    await page.getByPlaceholder('ex: bella-massa-demo').fill(demoSlug);
    await page.screenshot({
      path: 'screenshots/20-superadmin-onboarding.png',
      fullPage: true,
    });

    await page.getByRole('button', { name: 'Próximo' }).click();
    await page.getByRole('button', { name: 'Próximo' }).click();
    await page.getByRole('button', { name: 'Próximo' }).click();
    await page.getByPlaceholder('dono@estabelecimento.com').fill(ownerEmail);
    await page.getByRole('button', { name: 'Próximo' }).click();
    await page.getByRole('button', { name: 'Próximo' }).click();
    await page
      .getByRole('button', { name: 'Confirmar e criar estabelecimento' })
      .click();

    await expect(
      page.getByRole('heading', {
        name: 'Estabelecimento criado com sucesso',
      }),
    ).toBeVisible({ timeout: 15000 });

    const admin = createClient<Database>(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: createdRow } = await admin
      .from('tenants')
      .select('id')
      .eq('slug', demoSlug)
      .single();
    createdTenantId = createdRow?.id ?? '';

    // 6. Assinaturas + Screenshot 21
    await page.getByRole('link', { name: 'Assinaturas' }).click();
    await expect(
      page.getByRole('heading', { name: 'Assinaturas' }),
    ).toBeVisible();
    await expect(page.getByText('Bella Massa Demo')).toBeVisible({
      timeout: 15000,
    });
    await page.screenshot({
      path: 'screenshots/21-superadmin-subscriptions.png',
      fullPage: true,
    });

    // 7. Financeiro + Screenshot 22
    await page.getByRole('link', { name: 'Financeiro' }).click();
    await expect(
      page.getByRole('heading', { name: 'Financeiro' }),
    ).toBeVisible();
    await expect(page.getByText('Bella Massa Demo').first()).toBeVisible({
      timeout: 15000,
    });
    await page.screenshot({
      path: 'screenshots/22-superadmin-finance.png',
      fullPage: true,
    });

    // 8. Auditoria + Screenshot 23
    await page.getByRole('link', { name: 'Auditoria' }).click();
    await expect(
      page.getByRole('heading', { name: 'Auditoria Imutável' }),
    ).toBeVisible();
    await expect(page.getByText('tenant.onboarded').first()).toBeVisible({
      timeout: 15000,
    });
    await page.screenshot({
      path: 'screenshots/23-superadmin-audit.png',
      fullPage: true,
    });

    // 9. Mobile 390x844 + Screenshot 24
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'Abrir menu' }).click();
    await page.getByRole('link', { name: 'Visão geral' }).click();
    await expect(page.getByText('MRR Contratado')).toBeVisible({
      timeout: 15000,
    });
    await page.screenshot({
      path: 'screenshots/24-superadmin-mobile.png',
      fullPage: true,
    });
  });
});
