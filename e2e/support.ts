import type { Page } from '@playwright/test';
import type { IntegrationContext } from '../src/test/integration/helpers';

/**
 * Estabelecimento descartável para a interface. A promoção abre o montador de
 * pizza na vitrine; tudo é apagado por `ctx.cleanup()`.
 */
export async function createShop(
  ctx: IntegrationContext,
  options: { acceptingOrders?: boolean } = {},
) {
  const shop = await ctx.createTenant(options);
  const { error } = await ctx.admin.from('promotions').insert({
    tenant_id: shop.tenantId,
    title: `Monte sua pizza ${shop.name}`,
    cta_label: 'Montar pizza',
    action_type: 'open_customizer',
    starting_price_cents: 6000,
    image_url: '/images/demo/campos-pizza/hero-pizza.png',
  });
  if (error) throw new Error(`Promoção de teste: ${error.message}`);
  return shop;
}

export async function login(
  page: Page,
  user: { email: string; password: string },
  redirect: string,
) {
  await page.goto(`/login?redirect=${encodeURIComponent(redirect)}`);
  await page.getByLabel(/E-mail/i).fill(user.email);
  await page.getByLabel(/Senha/i).fill(user.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
}
