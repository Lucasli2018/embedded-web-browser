// Zero-dependency local preview server that emulates Cloudflare Pages Functions.
// Usage: node test/dev-server.mjs [port]
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { onRequest } from '../functions/api/proxy.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.argv[2] || 8788);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

http
  .createServer(async (req, res) => {
    const u = new URL(req.url, 'http://localhost');

    if (u.pathname === '/api/proxy') {
      try {
        const upstream = await onRequest({
          request: new Request('http://localhost' + req.url, {
            method: req.method,
            headers: req.headers,
          }),
        });
        const headers = {};
        upstream.headers.forEach((v, k) => {
          headers[k] = v;
        });
        res.writeHead(upstream.status, headers);
        res.end(Buffer.from(await upstream.arrayBuffer()));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'text/plain' });
        res.end(String(err));
      }
      return;
    }

    const rel = u.pathname === '/' ? '/index.html' : u.pathname;
    const clean = path.normalize(decodeURIComponent(rel)).replace(/^([/\\]|\.\.[/\\])+/, '');
    const file = path.join(ROOT, clean);
    if (!file.startsWith(ROOT)) {
      res.writeHead(403).end('forbidden');
      return;
    }
    try {
      const data = await fs.readFile(file);
      res.writeHead(200, {
        'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
        'Cache-Control': 'no-store',
      });
      res.end(data);
    } catch {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('not found');
    }
  })
  .listen(PORT, () => console.log(`preview: http://localhost:${PORT}`));
