// Trocar o nome apaga na ativação os caches das versões anteriores.
const CACHE_NAME = 'deliveryos-static-v3';
const STATIC_ASSETS = ['/offline.html', '/favicon.svg', '/manifest.webmanifest'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS)),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key)),
      ),
    ),
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Nunca cachear rotas privadas, APIs, autenticação ou tokens de acompanhamento
  if (
    url.pathname.startsWith('/admin') ||
    url.pathname.startsWith('/superadmin') ||
    url.pathname.startsWith('/login') ||
    url.pathname.startsWith('/convite') ||
    url.pathname.startsWith('/recuperar-senha') ||
    url.pathname.startsWith('/redefinir-senha') ||
    url.pathname.includes('/pedido/') ||
    request.headers.has('authorization')
  ) {
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() => caches.match('/offline.html')),
    );
    return;
  }

  if (url.pathname.startsWith('/assets/') || STATIC_ASSETS.includes(url.pathname)) {
    event.respondWith(
      // Só o cache desta versão: um service worker anterior pode recriar o dele.
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(request).then(
          (cached) =>
            cached ||
            fetch(request).then((response) => {
              if (isCacheable(url.pathname, response)) {
                cache.put(request, response.clone());
              }
              return response;
            }),
        ),
      ),
    );
  }
});

function isCacheable(pathname, response) {
  const cacheControl = response.headers.get('cache-control') || '';
  if (
    response.status !== 200 ||
    response.type !== 'basic' ||
    response.redirected ||
    response.headers.has('set-cookie') ||
    cacheControl.includes('no-store')
  ) {
    return false;
  }
  if (!pathname.startsWith('/assets/')) return true;

  // A hospedagem responde 200 com o index.html para um arquivo inexistente.
  const type = (response.headers.get('content-type') || '').toLowerCase();
  if (pathname.endsWith('.js')) return /^(text|application)\/javascript\b/.test(type);
  if (pathname.endsWith('.css')) return /^text\/css\b/.test(type);
  return /^(image|font)\//.test(type);
}
