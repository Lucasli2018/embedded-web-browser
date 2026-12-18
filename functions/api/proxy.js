// Cloudflare Pages Function: /api/proxy
// Server-side fetch bypasses CORS and X-Frame-Options restrictions.

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

const FORWARD_HEADERS = [
  'accept', 'accept-language', 'content-type',
  'range', 'if-none-match', 'if-modified-since',
];

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
    },
  });
}

function escapeAttr(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

const ALLOWED_METHODS = ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'];

export async function onRequest({ request }) {
  if (!ALLOWED_METHODS.includes(request.method)) {
    return json({ error: 'method not allowed' }, 405);
  }

  const incoming = new URL(request.url);
  const raw = incoming.searchParams.get('url');
  if (!raw) return json({ error: 'missing url parameter' }, 400);

  let target;
  try {
    target = new URL(raw);
  } catch {
    return json({ error: 'invalid url' }, 400);
  }
  if (target.protocol !== 'http:' && target.protocol !== 'https:') {
    return json({ error: 'unsupported protocol' }, 400);
  }
  // Block proxying ourselves to avoid infinite recursion.
  if (target.host === incoming.host) {
    return json({ error: 'self proxy not allowed' }, 400);
  }

  const upstreamHeaders = new Headers();
  upstreamHeaders.set('User-Agent', BROWSER_UA);
  upstreamHeaders.set('Accept-Language', 'zh-CN,zh;q=0.9,en;q=0.8');
  FORWARD_HEADERS.forEach((k) => {
    const v = request.headers.get(k);
    if (v) upstreamHeaders.set(k, v);
  });

  // GET/HEAD must not carry a body; other methods forward the original payload.
  const hasBody = !['GET', 'HEAD'].includes(request.method);
  const forwardedBody = hasBody ? await request.arrayBuffer() : undefined;

  try {
    const upstream = await fetch(target.href, {
      method: request.method,
      headers: upstreamHeaders,
      body: forwardedBody,
      redirect: 'follow',
    });

    const ct = upstream.headers.get('content-type') || 'application/octet-stream';
    const outHeaders = new Headers();
    // Do NOT forward content-encoding / content-length: fetch() already
    // decompressed the body, so stale headers would break browser decoding.
    [
      'content-type', 'cache-control', 'etag',
      'last-modified', 'expires', 'content-disposition',
      'accept-ranges',
    ].forEach((k) => {
      const v = upstream.headers.get(k);
      if (v) outHeaders.set(k, v);
    });
    // Critical: remove frame / CSP restrictions so the page can be embedded.
    [
      'x-frame-options',
      'content-security-policy',
      'content-security-policy-report-only',
    ].forEach((k) => outHeaders.delete(k));
    outHeaders.set('Access-Control-Allow-Origin', '*');
    outHeaders.set('Timing-Allow-Origin', '*');
    if (!outHeaders.has('Cache-Control')) outHeaders.set('Cache-Control', 'no-store');

    let body = await upstream.arrayBuffer();

    if (/text\/html|application\/xhtml\+xml/i.test(ct) && request.method !== 'HEAD') {
      let html = new TextDecoder('utf-8').decode(body);
      const finalHref = (upstream.url || target.href).split('#')[0];

      // Replace any existing base tag so relative URLs resolve against the real site.
      html = html.replace(/<base\b[^>]*>/gi, '');
      // Strip CSP meta tags for the same reason.
      html = html.replace(
        /<meta[^>]*http-equiv\s*=\s*["']?content-security-policy["']?[^>]*>/gi,
        ''
      );

      const baseTag = `<base href="${escapeAttr(finalHref)}">`;
      const shield =
        '<script>(function(){try{' +
        "Object.defineProperty(window,'top',{value:window.self,configurable:false});" +
        "Object.defineProperty(window,'parent',{value:window.self,configurable:false});" +
        '}catch(e){}})();</script>';
      const inject = baseTag + shield;

      if (/<head\b[^>]*>/i.test(html)) {
        html = html.replace(/<head\b([^>]*)>/i, (_m, attrs) => `<head${attrs}>${inject}`);
      } else if (/<html\b[^>]*>/i.test(html)) {
        html = html.replace(/<html\b([^>]*)>/i, (_m, attrs) => `<html${attrs}><head>${inject}</head>`);
      } else {
        html = inject + html;
      }
      body = new TextEncoder().encode(html);
      outHeaders.set('Content-Type', 'text/html; charset=utf-8');
    }

    return new Response(body, { status: upstream.status, headers: outHeaders });
  } catch (err) {
    return json(
      { error: 'fetch failed', detail: String((err && err.message) || err) },
      502
    );
  }
}
