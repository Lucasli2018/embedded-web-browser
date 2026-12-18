import assert from 'node:assert/strict';
import http from 'node:http';
import { onRequest } from '../functions/api/proxy.js';

async function call(url, method = 'GET', body, headers = {}) {
  const req = new Request(
    'http://localhost:8788/api/proxy?url=' + encodeURIComponent(url),
    { method, body, headers }
  );
  return onRequest({ request: req });
}

// Missing url parameter
let res = await call('');
assert.equal(res.status, 400, 'missing url should be 400');

// Unsupported protocol
res = await call('javascript:alert(1)');
assert.equal(res.status, 400, 'javascript: should be rejected');

// Self-proxy guard
res = await call('http://localhost:8788/api/proxy?url=x');
assert.equal(res.status, 400, 'self proxy should be rejected');

// Method guard
res = await call('https://example.com', 'OPTIONS');
assert.equal(res.status, 405, 'OPTIONS should be 405');

// POST body forwarding against a local echo server
const echo = http.createServer((req, res) => {
  let data = '';
  req.on('data', (chunk) => { data += chunk; });
  req.on('end', () => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ method: req.method, body: data }));
  });
});
await new Promise((done) => echo.listen(0, '127.0.0.1', done));
const echoPort = echo.address().port;
try {
  res = await call(`http://127.0.0.1:${echoPort}/echo`, 'POST', 'hello=world');
  assert.equal(res.status, 200, 'POST echo should be 200');
  const payload = await res.json();
  assert.equal(payload.method, 'POST', 'method preserved');
  assert.equal(payload.body, 'hello=world', 'body preserved');
} finally {
  echo.close();
}

// Document requests get a friendly HTML error page instead of raw JSON
res = await call('', 'GET', undefined, { Accept: 'text/html' });
assert.equal(res.status, 400);
assert.match(await res.text(), /无法加载该网页/, 'HTML error page rendered');

// Anti-bot page gets replaced with an actionable notice
const blocked = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end('<!doctype html><html><body><h1>Unusual traffic detected</h1></body></html>');
});
await new Promise((done) => blocked.listen(0, '127.0.0.1', done));
try {
  const port = blocked.address().port;
  res = await call(`http://127.0.0.1:${port}/`);
  assert.equal(res.status, 200);
  const page = await res.text();
  assert.match(page, /目标站点拒绝了本次访问/, 'anti-bot page replaced');
} finally {
  blocked.close();
}

// Real site (requires network)
res = await call('https://example.com');
assert.equal(res.status, 200, 'example.com should be 200');
const html = await res.text();
assert.match(html, /<base href="https:\/\/example\.com\/?"/, 'base tag injected');
assert.match(html, /Object\.defineProperty/, 'frame-busting shield injected');
assert.ok(!/x-frame-options/i.test(JSON.stringify([...res.headers])), 'X-Frame-Options stripped');

console.log('proxy tests: ALL PASS');
