// Cloudflare Pages Function: /api/proxy
// Server-side fetch bypasses CORS and X-Frame-Options restrictions.

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';

const FORWARD_HEADERS = [
  'accept', 'accept-language', 'content-type',
  'range', 'if-none-match', 'if-modified-since',
];

// Client-hint headers cannot be set by the browser-side Service Worker,
// so supply a consistent modern Chrome fingerprint at the edge.
const CLIENT_HINTS = {
  'sec-ch-ua': '"Chromium";v="143", "Not A(Brand";v="99", "Google Chrome";v="143"',
  'sec-ch-ua-mobile': '?0',
  'sec-ch-ua-platform': '"Windows"',
  'upgrade-insecure-requests': '1',
};

// Some sites (notably Google) return an anti-bot page to edge/datacenter IPs.
// Replace it with an actionable explanation instead of a confusing error page.
const BLOCK_PAGE_PATTERN =
  /\/sorry\/|unusual traffic|automated queries|异常问题|异常流量|自动查询|此网页用于验证|百度安全验证|拖动滑块匹配曲线/i;
const BLOCK_PAGE_NOTICE = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>目标站点限制了本次访问</title>
<style>
 body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f4f6fa;color:#1b2434;font:14px/1.7 -apple-system,"Microsoft YaHei",sans-serif}
 .card{max-width:520px;padding:38px 42px;border:1px solid #e2e7f0;border-radius:18px;background:#fff;box-shadow:0 12px 40px rgba(20,30,60,.08);text-align:center}
 .icon{width:52px;height:52px;margin:0 auto 16px;border-radius:16px;background:#eef2ff;color:#4f46e5;display:grid;place-items:center;font-size:26px;font-weight:700}
 h1{margin:0 0 10px;font-size:20px}
 p{margin:8px 0;color:#5a6779}
 a{display:inline-block;margin-top:18px;padding:10px 22px;border-radius:9px;background:#4f46e5;color:#fff;text-decoration:none}
 a:hover{background:#4338ca}
</style></head><body><div class="card">
 <div class="icon">!</div>
 <h1>目标站点拒绝了本次访问</h1>
 <p>该站点对 Cloudflare 边缘节点的自动请求有风控限制，属于站点自身策略，与本工具无关。</p>
 <p>建议：在地址栏直接输入关键词，工具会用 Bing 搜索，结果同样完整。</p>
 <a href="https://www.bing.com">打开 Bing 搜索</a>
</div></body></html>`;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
    },
  });
}

function htmlErrorPage(error, detail) {
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>无法加载网页</title>
<style>
 body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f4f6fa;color:#1b2434;font:14px/1.7 -apple-system,"Microsoft YaHei",sans-serif}
 .card{max-width:520px;padding:36px 40px;border:1px solid #e2e7f0;border-radius:18px;background:#fff;box-shadow:0 12px 40px rgba(20,30,60,.08);text-align:center}
 .icon{width:52px;height:52px;margin:0 auto 16px;border-radius:16px;background:#fff1f2;color:#e5484d;display:grid;place-items:center;font-size:26px;font-weight:700}
 h1{margin:0 0 10px;font-size:20px}
 p{margin:8px 0;color:#5a6779;word-break:break-all}
 small{color:#93a0b3}
</style></head><body><div class="card">
 <div class="icon">!</div>
 <h1>无法加载该网页</h1>
 <p>${escapeAttr(error || '目标站点暂时不可用')}</p>
 ${detail ? `<small>${escapeAttr(detail)}</small>` : ''}
 <p>建议稍后重试，或直接在地址栏输入关键词用 Bing 搜索。</p>
</div></body></html>`;
}

function fail(data, status, wantsHtml) {
  if (!wantsHtml) return json(data, status);
  return new Response(htmlErrorPage(data.error, data.detail), {
    status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'no-store',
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
  const wantsHtml = /text\/html/i.test(request.headers.get('accept') || '');
  if (!ALLOWED_METHODS.includes(request.method)) {
    return fail({ error: 'method not allowed' }, 405, wantsHtml);
  }

  const incoming = new URL(request.url);
  const raw = incoming.searchParams.get('url');
  if (!raw) return fail({ error: 'missing url parameter' }, 400, wantsHtml);

  let target;
  try {
    target = new URL(raw);
  } catch {
    return fail({ error: 'invalid url' }, 400, wantsHtml);
  }
  if (target.protocol !== 'http:' && target.protocol !== 'https:') {
    return fail({ error: 'unsupported protocol' }, 400, wantsHtml);
  }
  // Block proxying ourselves to avoid infinite recursion.
  if (target.host === incoming.host) {
    return fail({ error: 'self proxy not allowed' }, 400, wantsHtml);
  }

  const upstreamHeaders = new Headers();
  upstreamHeaders.set('User-Agent', BROWSER_UA);
  upstreamHeaders.set('Accept-Language', 'zh-CN,zh;q=0.9,en;q=0.8');
  FORWARD_HEADERS.forEach((k) => {
    const v = request.headers.get(k);
    if (v) upstreamHeaders.set(k, v);
  });
  Object.entries(CLIENT_HINTS).forEach(([k, v]) => upstreamHeaders.set(k, v));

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

      if (BLOCK_PAGE_PATTERN.test(html) || /\/sorry\//i.test(finalHref)) {
        html = BLOCK_PAGE_NOTICE;
      }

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
    return fail(
      { error: 'fetch failed', detail: String((err && err.message) || err) },
      502,
      wantsHtml
    );
  }
}
