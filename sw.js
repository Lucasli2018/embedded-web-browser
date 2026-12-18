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

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' && request.method !== 'HEAD') return;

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

  event.respondWith(
    fetch(
      new Request(proxyUrl.toString(), {
        method: request.method,
        headers,
        redirect: 'follow',
      })
    ).catch(() => new Response('', { status: 502 }))
  );
});
