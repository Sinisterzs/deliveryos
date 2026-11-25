import { expect, test } from '@playwright/test';

test('carrega a rota inicial da loja demonstrativa Campos Pizza', async ({ page }) => {
  await page.goto('/loja/campos-pizza');
  await expect(page).toHaveTitle(/DeliveryOS/i);
  await expect(page.locator('#root')).not.toBeEmpty();
});
