import { expect, test, type Page, type WebSocketRoute } from '@playwright/test';
import type { Json } from '../src/types/database';
import type { TenantFixture } from '../src/test/fixtures/disposable-tenant';
import {
  createIntegrationContext,
  type IntegrationContext,
} from '../src/test/integration/helpers';
import { createShop, login } from './support';

type Payload = Record<string, unknown>;

/** Quadro de texto do protocolo 2.0.0: [join_ref, ref, topic, event, payload]. */
function decode(message: string | Buffer) {
  if (typeof message !== 'string') return null;
  const parsed = JSON.parse(message) as unknown;
  if (!Array.isArray(parsed)) return null;
  return { event: String(parsed[3]), payload: (parsed[4] ?? {}) as Payload };
}

/** Intercepta o canal real: observa, segura a confirmação ou derruba a conexão. */
async function controlRealtime(page: Page) {
  const net = {
    holdReady: false,
    blocked: false,
    held: [] as Array<() => void>,
    systems: [] as Payload[],
    changes: 0,
    joinedAt: 0,
    readyAt: 0,
    onJoined: null as null | (() => void),
    sockets: [] as WebSocketRoute[][],
    drop() {
      this.blocked = true;
      for (const pair of this.sockets.splice(0)) {
        for (const socket of pair) void socket.close({ code: 4000 });
      }
    },
    release() {
      this.holdReady = false;
      for (const send of this.held.splice(0)) send();
    },
  };

  await page.routeWebSocket(/\/realtime\/v1\/websocket/, (ws) => {
    if (net.blocked) {
      void ws.close({ code: 4000 });
      return;
    }
    const server = ws.connectToServer();
    net.sockets.push([ws, server]);
    server.onMessage((message) => {
      const frame = decode(message);
      if (frame?.event === 'phx_reply') {
        const response = frame.payload.response as Payload | undefined;
        if (response?.postgres_changes) {
          net.joinedAt = Date.now();
          net.onJoined?.();
          net.onJoined = null;
        }
      }
      if (frame?.event === 'postgres_changes') {
        net.changes += 1;
        if (net.holdReady) return; // simula o evento perdido antes da confirmação
      }
      if (frame?.event === 'system') {
        net.systems.push(frame.payload);
        net.readyAt = Date.now();
        if (net.holdReady) {
          net.held.push(() => ws.send(message));
          return;
        }
      }
      ws.send(message);
    });
  });
  return net;
}

test.describe('Fase 9 — pedidos em tempo real', () => {
  let ctx: IntegrationContext;
  let shop: TenantFixture;
  let operator: { email: string; password: string };

  test.beforeAll(async () => {
    ctx = createIntegrationContext();
    shop = await createShop(ctx, { acceptingOrders: true });
    operator = await ctx.createMember(shop.tenantId, 'owner');
  });

  test.afterAll(async () => {
    await ctx?.cleanup();
  });

  test('pedidos chegam antes, durante e depois da conexão', async ({ page, context }, info) => {
    test.setTimeout(180_000);
    const anon = ctx.client();
    let sequence = 0;
    const createOrder = async (label: string) => {
      sequence += 1;
      const name = `Cliente RT ${label}`;
      const { error } = await anon.rpc('create_order', {
        p_payload: {
          tenant_slug: shop.slug,
          idempotency_key: `it-chave-${crypto.randomUUID()}`,
          fulfillment_type: 'pickup',
          payment_method: 'pix_on_delivery',
          customer_name: name,
          customer_phone: `479999900${10 + sequence}`,
          items: [{ kind: 'standard', product_id: shop.ids.drink, quantity: 1 }],
        } as unknown as Json,
      });
      expect(error).toBeNull();
      return { card: page.locator('article', { hasText: name }).first(), at: Date.now() };
    };
    const metrics: Record<string, number> = {};
    const visible = async (
      key: string,
      order: { card: ReturnType<Page['locator']>; at: number },
      timeout: number,
    ) => {
      await expect(order.card).toBeVisible({ timeout });
      metrics[key] = Date.now() - order.at;
    };
    const live = page.getByText('Tempo real ativo', { exact: true });
    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    let lastQueryAt = 0;
    page.on('request', (request) => {
      if (request.url().includes('/rest/v1/orders')) lastQueryAt = Date.now();
    });
    const nextQuery = (timeout: number) =>
      page.waitForRequest((r) => r.url().includes('/rest/v1/orders'), { timeout });

    const net = await controlRealtime(page);

    await test.step('formato real e confirmação da inscrição', async () => {
      net.holdReady = true;
      await login(page, operator, `/admin/${shop.slug}/pedidos`);
      await expect(page.getByRole('heading', { name: /Central de Pedidos/i })).toBeVisible();
      await expect.poll(() => net.held.length, { timeout: 30_000 }).toBeGreaterThan(0);

      expect(net.joinedAt).toBeGreaterThan(0);
      expect(net.systems.at(-1)).toMatchObject({
        extension: 'postgres_changes',
        status: 'ok',
        message: expect.any(String),
        channel: expect.any(String),
      });
      // Canal aceito, banco ainda não confirmado para a tela.
      await expect(page.getByText('Conectando...', { exact: true })).toBeVisible();
      await expect(live).toHaveCount(0);
    });

    await test.step('evento perdido durante a conexão é recuperado na confirmação', async () => {
      await nextQuery(8_000); // a próxima consulta de reserva fica a cerca de 5 s
      const changes = net.changes;
      const order = await createOrder('Alfa');
      await expect.poll(() => net.changes, { timeout: 4_000 }).toBeGreaterThan(changes);
      await expect(order.card).toHaveCount(0);
      expect(Date.now() - lastQueryAt).toBeLessThan(3_500);

      const query = nextQuery(1_200);
      const releasedAt = Date.now();
      net.release();
      await query;
      metrics.consultaAposConfirmacao = Date.now() - releasedAt;
      await visible('recuperado', { card: order.card, at: releasedAt }, 3_000);
      await expect(live).toBeVisible();
    });

    await test.step('pedido com a inscrição ativa chega por evento', async () => {
      const changes = net.changes;
      await visible('aoVivo', await createOrder('Bravo'), 6_000);
      expect(net.changes).toBeGreaterThan(changes);
    });

    await test.step('queda da conexão: contingência, retorno e evento ao vivo', async () => {
      net.drop();
      await expect(live).toHaveCount(0, { timeout: 10_000 });
      await visible('duranteQueda', await createOrder('Charlie'), 9_000);
      const restoredAt = Date.now();
      net.blocked = false;
      await expect(live).toBeVisible({ timeout: 60_000 });
      metrics.reconexao = Date.now() - restoredAt;
      const changes = net.changes;
      await visible('aoVivoAposQueda', await createOrder('Delta'), 6_000);
      expect(net.changes).toBeGreaterThan(changes);
    });

    await test.step('pedido criado enquanto reconecta', async () => {
      net.drop();
      await expect(live).toHaveCount(0, { timeout: 10_000 });
      net.blocked = false;
      await visible('enquantoReconecta', await createOrder('Echo'), 10_000);
      await expect(live).toBeVisible({ timeout: 60_000 });
    });

    await test.step('navegador offline e de volta', async () => {
      await context.setOffline(true);
      await expect(page.getByText(/Sem conexão — dados podem/)).toBeVisible({ timeout: 10_000 });
      const order = await createOrder('Foxtrot');
      await expect(order.card).toHaveCount(0);
      const onlineAt = Date.now();
      await context.setOffline(false);
      await visible('voltaOnline', { card: order.card, at: onlineAt }, 8_000);
      await expect(live).toBeVisible({ timeout: 60_000 });
      const changes = net.changes;
      await visible('aoVivoAposOffline', await createOrder('Golf'), 6_000);
      expect(net.changes).toBeGreaterThan(changes);
    });

    await test.step('pedido no instante da entrada no canal, sem interferência', async () => {
      let raced: ReturnType<typeof createOrder> | undefined;
      net.onJoined = () => {
        raced = createOrder('Hotel');
      };
      await page.reload();
      await expect.poll(() => Boolean(raced), { timeout: 30_000 }).toBe(true);
      await visible('naEntrada', await raced!, 10_000);
      await expect(live).toBeVisible({ timeout: 30_000 });
      metrics.entradaAteConfirmacao = net.readyAt - net.joinedAt;
    });

    expect(pageErrors).toEqual([]);
    console.log(`METRICAS r${info.repeatEachIndex} ${JSON.stringify(metrics)}`);
  });
});
