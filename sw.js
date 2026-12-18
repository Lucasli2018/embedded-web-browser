// Service Worker: rewrite every sub-resource request from the embedded page
// through our Cloudflare Pages proxy, so relative/absolute URLs all work.

const SELF_ORIGIN = self.location.origin;
const PROXY_PATH = '/api/proxy';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', async (event) => {
  const request = event.request;
  const methods = ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'];
  if (!methods.includes(request.method)) return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  // Same-origin requests are either our app shell or the proxy document itself.
  if (url.origin === SELF_ORIGIN) return;

  const proxyUrl = new URL(PROXY_PATH, SELF_ORIGIN);
  proxyUrl.searchParams.set('url', request.url);

  const headers = new Headers();
  ['accept', 'accept-language', 'content-type'].forEach((key) => {
    const value = request.headers.get(key);
    if (value) headers.set(key, value);
  });

  const init = { method: request.method, headers, redirect: 'follow' };
  if (!['GET', 'HEAD'].includes(request.method)) {
    init.body = await request.clone().arrayBuffer();
  }

  event.respondWith(
    fetch(new Request(proxyUrl.toString(), init)).catch(() => new Response('', { status: 502 }))
  );
});
