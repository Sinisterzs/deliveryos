import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';

const SCREENSHOT_DIR =
  'C:\\Users\\kelma\\.gemini\\antigravity\\brain\\20829b04-33f1-4142-8f67-1fac5b7bc943\\screenshots';

function loadDemoEnv(): Record<string, string> {
  const fullPath = path.resolve(process.cwd(), '.env.demo.local');
  if (!fs.existsSync(fullPath)) return {};
  const out: Record<string, string> = {};
  for (const line of fs.readFileSync(fullPath, 'utf8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const eq = t.indexOf('=');
    if (eq <= 0) continue;
    out[t.slice(0, eq).trim()] = t.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '');
  }
  return out;
}

const demoEnv = loadDemoEnv();
const hasDemoCreds = Boolean(
  demoEnv.DEMO_OWNER_EMAIL && demoEnv.DEMO_OWNER_PASSWORD,
);

test.use({
  baseURL: process.env.E2E_BASE_URL || 'http://localhost:4173',
});

test.describe('Phase 8B — E2E Administrativo, Equipe, Pedidos e Responsividade', () => {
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
      path: `${SCREENSHOT_DIR}\\phase8b-invite-tablet.png`,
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
    test.skip(!hasDemoCreds, 'Credenciais demo ausentes em .env.demo.local');

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/login');
    await page.getByLabel(/E-mail/i).fill(demoEnv.DEMO_OWNER_EMAIL ?? '');
    await page.getByLabel(/Senha/i).fill(demoEnv.DEMO_OWNER_PASSWORD ?? '');
    await page.getByRole('button', { name: /Entrar/i }).click();

    await expect(page).toHaveURL(/\/admin\/forno-sul-demo/);

    // 1. Módulo Equipe: criar convite, verificar link copiável e revogar
    await page.goto('/admin/forno-sul-demo/equipe');
    await expect(
      page.getByRole('heading', { name: /Equipe e Permissões/i }),
    ).toBeVisible();

    const testInviteEmail = `e2e-8b-${Date.now()}@exemplo.local`;
    await page.getByLabel('E-mail do colaborador').fill(testInviteEmail);
    await page.getByRole('button', { name: /Gerar convite/i }).click();

    const linkInput = page.getByLabel('Link de convite gerado');
    await expect(linkInput).toBeVisible({ timeout: 10_000 });
    await expect(linkInput).toHaveValue(/\/convite\//);

    await page.screenshot({
      path: `${SCREENSHOT_DIR}\\phase8b-team-desktop.png`,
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
      path: `${SCREENSHOT_DIR}\\phase8b-team-mobile.png`,
      fullPage: false,
    });

    // 2. Central de Pedidos: conectividade, som persistente e simulação offline/online
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/admin/forno-sul-demo/pedidos');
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
      path: `${SCREENSHOT_DIR}\\phase8b-orders-desktop.png`,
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
