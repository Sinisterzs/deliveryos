import { expect, test } from '@playwright/test';

test('carrega a rota inicial da loja demonstrativa Campos Pizza', async ({ page }) => {
  const remoteRequests: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('supabase.co')) remoteRequests.push(request.url());
  });

  await page.goto('/loja/campos-pizza');
  await expect(page).toHaveTitle(/DeliveryOS/i);
  await expect(page.locator('#root')).not.toBeEmpty();

  if (process.env.ALLOW_REMOTE_INTEGRATION !== 'true') {
    await page.waitForLoadState('networkidle');
    expect(remoteRequests).toEqual([]);
  }
});

test('telas de recuperação de senha abrem a partir do login', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('link', { name: 'Esqueci minha senha' }).click();
  await expect(page.getByRole('heading', { name: 'Recuperar senha' })).toBeVisible();

  await page.goto('/redefinir-senha');
  await expect(
    page.getByRole('heading', { name: 'Link inválido ou expirado' }),
  ).toBeVisible();
});
