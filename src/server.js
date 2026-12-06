// Tiny zero-dependency web server for the Kantoi! demo.
//   npm start  →  http://localhost:8787   (HOST=0.0.0.0 to expose it on your network)
// Only three fixed files/routes are served — there is no generic static handler, so no path traversal.
import './env.js';
import { createServer } from 'node:http';
import { readFileSync, realpathSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { runPipeline } from './pipeline.js';
import { isOnline } from './serv.js';
import { MODELS } from './models.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
export const MAX_BODY_BYTES = 64 * 1024; // the message is cut to 4000 chars anyway; 中文 is 3 bytes/char
const MAX_INFLIGHT = Number(process.env.KANTOI_MAX_INFLIGHT) || 8; // each check can cost SERV credits

const SECURITY_HEADERS = {
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'x-frame-options': 'DENY',
};
// The page's one inline <script> is allowed by its hash, so injected markup could never run script.
const scriptHashes = (html) => [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`).join(' ');
const csp = (html) => `default-src 'none'; script-src ${scriptHashes(html) || "'none'"}; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`;

const send = (res, code, body, type = 'application/json; charset=utf-8', extra = {}) => {
  if (res.headersSent) return;
  const payload = typeof body === 'string' ? body : JSON.stringify(body, (k, v) => (k === '_meta' ? undefined : v));
  res.writeHead(code, { 'content-type': type, 'content-length': Buffer.byteLength(payload), ...SECURITY_HEADERS, ...extra });
  res.end(payload);
};

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

// Collect raw bytes (not string +=, which corrupts multi-byte UTF-8 split across chunks) with a byte cap.
function readBody(req, limit = MAX_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    const declared = Number(req.headers['content-length']);
    if (declared > limit) { req.resume(); return reject(new HttpError(413, `body larger than ${limit} bytes`)); }
    const chunks = [];
    let size = 0;
    let done = false;
    req.on('data', (c) => {
      if (done) return;
      size += c.length;
      if (size > limit) { done = true; chunks.length = 0; req.resume(); reject(new HttpError(413, `body larger than ${limit} bytes`)); return; }
      chunks.push(c);
    });
    req.on('end', () => { if (!done) { done = true; resolve(Buffer.concat(chunks).toString('utf8')); } });
    req.on('error', (e) => { if (!done) { done = true; reject(e); } });
  });
}

let inflight = 0;
const INDEX = () => readFileSync(join(root, 'public', 'index.html'), 'utf8');
const SAMPLES = () => readFileSync(join(root, 'samples', 'samples.json'), 'utf8');

export const server = createServer(async (req, res) => {
  try {
    let url;
    try { url = new URL(req.url, 'http://localhost'); } catch { throw new HttpError(400, 'bad url'); }
    const path = url.pathname;
    const get = req.method === 'GET' || req.method === 'HEAD';

    if (path === '/' || path === '/index.html') {
      if (!get) throw new HttpError(405, 'method not allowed');
      const html = INDEX();
      return send(res, 200, html, 'text/html; charset=utf-8', { 'content-security-policy': csp(html) });
    }
    if (path === '/api/samples') {
      if (!get) throw new HttpError(405, 'method not allowed');
      return send(res, 200, SAMPLES());
    }
    if (path === '/api/status') {
      if (!get) throw new HttpError(405, 'method not allowed');
      return send(res, 200, { mode: isOnline() ? 'LIVE (SERV)' : 'OFFLINE MOCK', models: MODELS });
    }
    if (path === '/api/check') {
      if (req.method !== 'POST') throw new HttpError(405, 'use POST');
      // JSON only: also stops other web pages from firing "simple" cross-site form posts at a local server
      if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) throw new HttpError(415, 'content-type must be application/json');
      const raw = await readBody(req);
      let body;
      try { body = raw.trim() ? JSON.parse(raw) : {}; } catch { throw new HttpError(400, 'body is not valid JSON'); }
      if (!body || typeof body !== 'object' || Array.isArray(body)) throw new HttpError(400, 'body must be a JSON object');
      if (body.message != null && typeof body.message !== 'string') throw new HttpError(400, 'message must be a string');
      const message = (body.message || '').trim();
      if (!message) throw new HttpError(400, 'message is required');
      if (inflight >= MAX_INFLIGHT) throw new HttpError(429, 'too many checks running, try again in a moment');
      inflight++;
      try {
        const result = await runPipeline(message, { situation: body.situation, includeBalas: body.includeBalas !== false });
        return send(res, 200, result);
      } finally {
        inflight--;
      }
    }
    throw new HttpError(404, 'not found');
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    if (status === 500) console.error('[kantoi] request failed:', e);
    const extra = status === 405 ? { allow: 'GET, HEAD, POST' } : status === 413 ? { connection: 'close' } : {};
    send(res, status, { error: status === 500 ? 'internal error' : e.message }, 'application/json; charset=utf-8', extra);
    if (status === 413) res.on('finish', () => req.socket?.destroy()); // stop reading an oversized upload
  }
});

export function start({ port = process.env.PORT ?? 8787, host = process.env.HOST || '127.0.0.1' } = {}) {
  const p = Number(port);
  if (!Number.isInteger(p) || p < 0 || p > 65535) throw new Error(`PORT must be an integer 0-65535, got "${port}"`);
  server.on('error', (e) => {
    console.error(e.code === 'EADDRINUSE' ? `Port ${p} is already in use. Try PORT=${p + 1} npm start` : e);
    process.exit(1);
  });
  server.listen(p, host, () => {
    const { port: actual } = server.address();
    console.log(`Kantoi! demo → http://${host === '0.0.0.0' || host === '::' ? 'localhost' : host}:${actual}  (${isOnline() ? 'LIVE SERV' : 'OFFLINE MOCK — set SERV_API_KEY for live'})`);
  });
  return server;
}

const isMain = (() => {
  try { return Boolean(process.argv[1]) && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)); } catch { return false; }
})();
if (isMain) {
  try { start(); } catch (e) { console.error(e.message); process.exit(1); }
}
