import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test, type Page } from '@playwright/test';

// Service worker real contra um servidor que imita o Cloudflare Pages:
// arquivo inexistente responde 200 com o index.html. Não usa o Supabase.
const CURRENT = {
  sw: readFileSync('public/sw.js', 'utf8'),
  cache: 'deliveryos-static-v3',
};
// Cópia do service worker publicado antes da correção (commit 88cdfea).
const PREVIOUS = {
  sw: readFileSync('e2e/fixtures/sw-v2.js', 'utf8'),
  cache: 'deliveryos-static-v2',
};

interface Reply {
  status?: number;
  type?: string;
  body?: string;
  headers?: Record<string, string>;
}

const js = (body: string): Reply => ({ type: 'application/javascript', body });
const css: Reply = { type: 'text/css; charset=utf-8', body: 'body{}' };
const png: Reply = { type: 'image/png', body: 'png' };

let server: Server;
let origin: string;
let release: { sw: string; files: Record<string, Reply> };

test.beforeEach(async () => {
  release = { sw: CURRENT.sw, files: {} };
  server = createServer((request, response) => {
    const path = new URL(request.url ?? '/', 'http://localhost').pathname;
    const reply: Reply =
      path === '/sw.js'
        ? js(release.sw)
        : (release.files[path] ?? {
            type: 'text/html; charset=utf-8',
            body: '<!doctype html><title>app</title>',
          });
    response.writeHead(reply.status ?? 200, {
      'Content-Type': reply.type ?? 'text/plain',
      'Cache-Control': 'public, max-age=0, must-revalidate',
      'X-Content-Type-Options': 'nosniff',
      ...reply.headers,
    });
    response.end(reply.body ?? '');
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

test.afterEach(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
});

/** Publica uma versão e espera o service worker dela assumir a página. */
async function deploy(
  page: Page,
  version: typeof CURRENT,
  files: Record<string, Reply>,
) {
  release = { sw: version.sw, files };
  await page.goto(origin);
  await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.register('/sw.js', {
      updateViaCache: 'none',
    });
    await registration.update();
  });
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const registration = await navigator.serviceWorker.ready;
        const settled =
          !registration.installing &&
          !registration.waiting &&
          registration.active?.state === 'activated' &&
          Boolean(navigator.serviceWorker.controller);
        return settled ? (await caches.keys()).join(',') : 'atualizando';
      }),
    )
    .toBe(version.cache);
}

function load(page: Page, path: string) {
  return page.evaluate(async (url) => {
    const response = await fetch(url);
    return {
      type: response.headers.get('content-type') ?? '',
      body: await response.text(),
    };
  }, path);
}

function cachedAssets(page: Page) {
  return page.evaluate(async () => {
    const paths: string[] = [];
    for (const name of await caches.keys()) {
      for (const request of await (await caches.open(name)).keys()) {
        paths.push(new URL(request.url).pathname);
      }
    }
    return paths.filter((path) => path.startsWith('/assets/')).sort();
  });
}

test('guarda em /assets/ somente respostas válidas do tipo esperado', async ({
  page,
}) => {
  const valid = {
    '/assets/app.js': js('app'),
    '/assets/legacy.js': { type: 'text/javascript; charset=utf-8', body: 'l' },
    '/assets/app.css': css,
    '/assets/logo.png': png,
  };
  const invalid: Record<string, Reply> = {
    '/assets/texto.js': { type: 'text/plain', body: 'x' },
    '/assets/json.js': { type: 'application/json', body: '{}' },
    '/assets/estilo.js': css,
    '/assets/script.css': js('x'),
    '/assets/erro.js': { ...js('x'), status: 500 },
    '/assets/ausente-404.js': { ...js('x'), status: 404 },
    '/assets/parcial.js': { ...js('x'), status: 206 },
    '/assets/privado.js': { ...js('x'), headers: { 'Cache-Control': 'no-store' } },
    '/assets/movido.js': { status: 302, headers: { Location: '/assets/app.js' } },
  };
  // Sem entrada no servidor: respondem 200 com HTML.
  const missing = ['/assets/novo.js', '/assets/novo.css', '/assets/novo.png'];

  await deploy(page, CURRENT, { ...valid, ...invalid });
  for (const path of [...Object.keys(invalid), ...missing, ...Object.keys(valid)]) {
    await load(page, path);
  }
  const expected = Object.keys(valid).sort();
  await expect.poll(() => cachedAssets(page)).toEqual(expected);
  await page.waitForTimeout(500);
  expect(await cachedAssets(page)).toEqual(expected);

  // O que não foi guardado é buscado de novo; o que foi guardado vem do cache.
  release.files = { '/assets/novo.js': js('novo'), '/assets/app.js': js('outro') };
  expect(await load(page, '/assets/novo.js')).toEqual({
    type: 'application/javascript',
    body: 'novo',
  });
  expect((await load(page, '/assets/app.js')).body).toBe('app');
});

test('descarta o cache anterior na atualização, no rollback e na nova atualização', async ({
  page,
}) => {
  const oldFiles = { '/assets/old.js': js('old') };
  const newFiles = { '/assets/new.js': js('new') };

  // Defeito da versão publicada: o HTML fica guardado no lugar do script.
  await deploy(page, PREVIOUS, oldFiles);
  await load(page, '/assets/new.js');
  await expect.poll(() => cachedAssets(page)).toContain('/assets/new.js');

  await deploy(page, CURRENT, newFiles);
  expect((await load(page, '/assets/new.js')).body).toBe('new');

  await deploy(page, PREVIOUS, oldFiles);
  expect((await load(page, '/assets/old.js')).body).toBe('old');
  // Uma aba antiga ainda pede um arquivo que o rollback removeu.
  expect((await load(page, '/assets/new.js')).type).toContain('text/html');
  await expect.poll(() => cachedAssets(page)).toContain('/assets/new.js');

  await deploy(page, CURRENT, newFiles);
  expect((await load(page, '/assets/new.js')).body).toBe('new');
});
