import { expect, test } from '@playwright/test';
import type { TenantFixture } from '../src/test/fixtures/disposable-tenant';
import {
  createIntegrationContext,
  totp,
  type IntegrationContext,
} from '../src/test/integration/helpers';
import { login } from './support';

test.describe.configure({ mode: 'serial' });

test.describe('Phase 6 — SuperAdmin E2E & Onboarding Completo', () => {
  const suffix = crypto.randomUUID().slice(0, 8);
  const demoSlug = `it-onb-${suffix}`;
  const demoName = `E2E Onboarding ${suffix}`;
  const ownerEmail = `it-owner-${suffix}@exemplo.local`;
  let ctx: IntegrationContext;
  let listedShop: TenantFixture;
  let superadmin: { email: string; password: string };

  test.beforeAll(async () => {
    ctx = createIntegrationContext();
    listedShop = await ctx.createTenant();
    // Sem fator MFA: o cadastro do TOTP é parte do fluxo testado.
    const user = await ctx.createUser('superadmin-e2e');
    await ctx.promoteSuperAdmin(user.id);
    superadmin = user;
  });

  test.afterAll(async () => {
    if (!ctx) return;
    try {
      // Criado pela interface: localizado pelo slug mesmo se o teste falhar no meio.
      const { data } = await ctx.admin
        .from('tenants')
        .select('id')
        .eq('slug', demoSlug)
        .maybeSingle();
      if (data) ctx.trackTenant(data.id);
    } finally {
      await ctx.cleanup();
    }
  });

  test('completes SuperAdmin MFA setup, 6-step onboarding, finance, audit, and captures 7 screenshots', async ({
    page,
  }) => {
    // 1. Login SuperAdmin
    await login(page, superadmin, '/superadmin/configuracoes');


    await expect(
      page.getByRole('heading', { name: 'Configurações da Plataforma e MFA' }),
    ).toBeVisible({ timeout: 15000 });

    // 2. Ativar MFA TOTP na UI
    await page.getByRole('button', { name: 'Ativar novo fator MFA' }).click();
    const secretEl = page.locator('code');
    await expect(secretEl).toBeVisible({ timeout: 10000 });
    const secret = (await secretEl.textContent())?.trim() ?? '';
    await page.getByLabel('Código de 6 dígitos').fill(totp(secret));
    await page.getByRole('button', { name: 'Confirmar e ativar' }).click();
    // exact: o aviso de AAL1 também contém "MFA AAL2 ativo".
    await expect(page.getByText('MFA AAL2 Ativo', { exact: true })).toBeVisible({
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
    await expect(page.getByText(listedShop.name)).toBeVisible({ timeout: 15000 });
    await page.screenshot({
      path: 'screenshots/19-superadmin-tenants.png',
      fullPage: true,
    });

    // 5. Onboarding 6 etapas + Screenshot 20
    await page.getByRole('link', { name: 'Novo estabelecimento' }).click();
    await expect(
      page.getByRole('heading', { name: 'Onboarding de Estabelecimento' }),
    ).toBeVisible();
    await page.getByPlaceholder('Ex: Bella Massa Demo').fill(demoName);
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

    // 6. Assinaturas + Screenshot 21
    await page.getByRole('link', { name: 'Assinaturas' }).click();
    await expect(
      page.getByRole('heading', { name: 'Assinaturas' }),
    ).toBeVisible();
    await expect(page.getByText(demoName)).toBeVisible({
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
    await expect(page.getByText(demoName).first()).toBeVisible({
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
