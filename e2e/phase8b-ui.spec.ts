import { expect, test } from '@playwright/test';
import type { TenantFixture } from '../src/test/fixtures/disposable-tenant';
import {
  createIntegrationContext,
  type IntegrationContext,
} from '../src/test/integration/helpers';
import { createShop, login } from './support';

const SCREENSHOT_DIR = 'screenshots/phase8b';

test.describe('Phase 8B — E2E Administrativo, Equipe, Pedidos e Responsividade', () => {
  let ctx: IntegrationContext;
  let shop: TenantFixture;
  let owner: { email: string; password: string };

  test.beforeAll(async () => {
    ctx = createIntegrationContext();
    shop = await createShop(ctx);
    owner = await ctx.createMember(shop.tenantId, 'owner');
  });

  test.afterAll(async () => {
    await ctx?.cleanup();
  });

  test('renderiza LandingPage, /convite/:token e /login sem erros', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await expect(page.locator('body')).toBeVisible();

    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto('/convite/token-invalido-teste');
    await expect(
      page.getByText(/Convite inválido ou expirado/i),
    ).toBeVisible();
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/phase8b-invite-tablet.png`,
      fullPage: false,
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/login');
    await expect(page.getByRole('button', { name: /Entrar/i })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('fluxo administrativo completo: Equipe (convite/cópia/revogação), Pedidos (Realtime/Offline/Som) e responsivo', async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await login(page, owner, `/admin/${shop.slug}`);

    await expect(page).toHaveURL(new RegExp(`/admin/${shop.slug}`));
    // 1. Módulo Equipe: criar convite, verificar link copiável e revogar
    await page.goto(`/admin/${shop.slug}/equipe`);
    await expect(
      page.getByRole('heading', { name: /Equipe e Permissões/i }),
    ).toBeVisible();

    const testInviteEmail = `e2e-8b-${crypto.randomUUID()}@exemplo.local`;
    await page.getByLabel('E-mail do colaborador').fill(testInviteEmail);
    await page.getByRole('button', { name: /Gerar convite/i }).click();

    const linkInput = page.getByLabel('Link de convite gerado');
    await expect(linkInput).toBeVisible({ timeout: 10_000 });
    await expect(linkInput).toHaveValue(/\/convite\//);

    await page.screenshot({
      path: `${SCREENSHOT_DIR}/phase8b-team-desktop.png`,
      fullPage: false,
    });

    // Revogar convite de teste para não deixar lixo
    const revokeBtn = page.getByRole('button', { name: 'Revogar' }).first();
    await revokeBtn.click();
    await page.getByRole('button', { name: 'Confirmar revogação' }).click();
    await expect(page.getByText(/Convite revogado com sucesso/i)).toBeVisible();

    // Mobile Equipe
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({
      path: `${SCREENSHOT_DIR}/phase8b-team-mobile.png`,
      fullPage: false,
    });

    // 2. Central de Pedidos: conectividade, som persistente e simulação offline/online
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/admin/${shop.slug}/pedidos`);
    await expect(
      page.getByRole('heading', { name: /Central de Pedidos/i }),
    ).toBeVisible();
    await expect(page.getByTestId('orders-connection-status')).toBeVisible();

    // Ativar som e verificar persistência após reload
    const soundBtn = page.getByRole('button', { name: /Ativar som|Som ativo/i });
    await soundBtn.click();
    await page.reload();
    await expect(page.getByRole('button', { name: 'Som ativo' })).toBeVisible();

    await page.screenshot({
      path: `${SCREENSHOT_DIR}/phase8b-orders-desktop.png`,
      fullPage: false,
    });

    // Simular queda de internet e retorno
    await context.setOffline(true);
    await expect(page.getByTestId('orders-connection-status')).toContainText(
      /Sem conexão/i,
    );
    await context.setOffline(false);
    await expect(page.getByTestId('orders-connection-status')).toContainText(
      /Tempo real ativo|Modo contingência|Conectando/i,
    );
  });
});
