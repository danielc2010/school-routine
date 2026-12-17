// Minimal static file server for trying the app on your computer (no packages needed).
//   npm start            -> http://localhost:8080
//   npm start -- --lan   -> also reachable from a phone on the same Wi-Fi

import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const PORT = Number(process.env.PORT) || 8080;
const LAN = process.argv.includes('--lan');
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png',
};

// Canvas relay (local testing only). Browsers can't call the Canvas API from another site,
// so the page can ask this server to make the call instead. Read-only (GET), Canvas API
// paths only, never to local/private addresses. The token is passed through and never
// stored or logged.
const PRIVATE_HOST = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|\[|0\.)/i;

async function canvasRelay(req, res) {
  const send = (status, body) => {
    res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(body));
  };
  if (req.method !== 'GET') return send(405, { error: 'GET only' });
  const token = req.headers['x-canvas-token'];
  let target;
  try { target = new URL(new URL(req.url, 'http://x').searchParams.get('url')); } catch { return send(400, { error: 'bad url' }); }
  if (target.protocol !== 'https:' || PRIVATE_HOST.test(target.hostname) || !target.pathname.startsWith('/api/v1/')) {
    return send(400, { error: 'only https Canvas API addresses' });
  }
  if (!token) return send(400, { error: 'no token' });
  try {
    const r = await fetch(target, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' }, redirect: 'manual' });
    const headers = { 'Content-Type': r.headers.get('content-type') || 'application/json', 'Cache-Control': 'no-store' };
    if (r.headers.get('link')) headers.Link = r.headers.get('link');
    res.writeHead(r.status, headers);
    res.end(Buffer.from(await r.arrayBuffer()));
  } catch (e) {
    send(502, { error: `could not reach Canvas: ${e.cause?.code || e.message}` });
  }
}

createServer(async (req, res) => {
  if (req.url.startsWith('/canvas-relay?')) return canvasRelay(req, res);
  try {
    let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path.endsWith('/')) path += 'index.html';
    const file = normalize(join(ROOT, path));
    if (!file.startsWith(ROOT + sep) || /[\\/]\.(git|github)[\\/]/.test(file)) throw new Error('forbidden');
    if (!(await stat(file)).isFile()) throw new Error('not a file');
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(await readFile(file));
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
  }
}).listen(PORT, LAN ? '0.0.0.0' : '127.0.0.1', () => {
  console.log(`Daily Routine: http://localhost:${PORT}`);
  if (LAN) {
    for (const nets of Object.values(networkInterfaces())) {
      for (const n of nets || []) if (n.family === 'IPv4' && !n.internal) console.log(`  on your phone: http://${n.address}:${PORT}`);
    }
  }
});
