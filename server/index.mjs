/**
 * Self-hostable single-container E2EE Sync & Status-Link Server for Thaiyal Kanakku.
 * Uses pure Node.js built-ins (zero external npm dependencies required inside container).
 *
 * Endpoints:
 *   GET  /health                     -> health check
 *   GET  /api/events?since=<seq>     -> fetch opaque encrypted sync envelopes (Bearer token required)
 *   POST /api/events                 -> push opaque encrypted sync envelopes (idempotent by id)
 *   POST /api/status-links           -> publish expiring customer status snapshot (no PII except order stage/dates/balance)
 *   DELETE /api/status-links/:token  -> revoke status link immediately
 *   GET  /status/:token              -> customer status HTML/JSON page (strict CSP, X-Robots-Tag: noindex, rate-limited)
 */
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const PORT = Number(process.env.PORT || 8787);
const DATA_DIR = process.env.DATA_DIR || path.resolve(process.cwd(), 'server', 'data');
const SYNC_TOKEN = process.env.SYNC_API_TOKEN || '';
const RATE_LIMIT_MAX = 60;
const RATE_LIMIT_WINDOW_MS = 60_000;

fs.mkdirSync(DATA_DIR, { recursive: true });
const EVENTS_FILE = path.join(DATA_DIR, 'events.jsonl');
const LINKS_FILE = path.join(DATA_DIR, 'status-links.json');

const events = new Map();
let seqCounter = 0;

if (fs.existsSync(EVENTS_FILE)) {
  const lines = fs.readFileSync(EVENTS_FILE, 'utf8').split('\n').filter(Boolean);
  for (const line of lines) {
    try {
      const rec = JSON.parse(line);
      if (rec?.id) {
        events.set(rec.id, rec);
        seqCounter = Math.max(seqCounter, rec.seq || 0);
      }
    } catch {
      // skip corrupted line
    }
  }
}

let statusLinks = {};
if (fs.existsSync(LINKS_FILE)) {
  try {
    statusLinks = JSON.parse(fs.readFileSync(LINKS_FILE, 'utf8'));
  } catch {
    statusLinks = {};
  }
}

function saveLinks() {
  fs.writeFileSync(LINKS_FILE, JSON.stringify(statusLinks, null, 2), 'utf8');
}

function hashToken(raw) {
  return crypto.createHash('sha256').update(String(raw)).digest('hex');
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Simple in-memory rate limiter per client IP
const buckets = new Map();
function allowRequest(ip) {
  const now = Date.now();
  const entry = buckets.get(ip);
  if (!entry || now - entry.resetAt > RATE_LIMIT_WINDOW_MS) {
    buckets.set(ip, { count: 1, resetAt: now });
    return true;
  }
  entry.count++;
  return entry.count <= RATE_LIMIT_MAX;
}

function setSecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'"
  );
}

function sendJson(res, status, data) {
  setSecurityHeaders(res);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

function readJsonBody(req, maxBytes = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function isAuthorized(req) {
  if (!SYNC_TOKEN) return true; // Local LAN mode when no token is set (document recommendation to set SYNC_API_TOKEN!)
  const auth = req.headers.authorization || '';
  const expected = `Bearer ${SYNC_TOKEN}`;
  if (auth.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(auth), Buffer.from(expected));
}

export function createSyncServer() {
  return http.createServer(async (req, res) => {
    const ip = req.socket.remoteAddress || 'unknown';
    if (!allowRequest(ip)) {
      return sendJson(res, 429, { error: 'Rate limit exceeded' });
    }

    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

    if (req.method === 'GET' && url.pathname === '/health') {
      return sendJson(res, 200, { ok: true, events: events.size, seq: seqCounter });
    }

    if (url.pathname.startsWith('/api/')) {
      if (!isAuthorized(req)) {
        return sendJson(res, 401, { error: 'Unauthorized' });
      }
    }

    if (req.method === 'GET' && url.pathname === '/api/events') {
      const since = Number(url.searchParams.get('since') || '0');
      const items = Array.from(events.values())
        .filter((e) => e.seq > since)
        .sort((a, b) => a.seq - b.seq);
      return sendJson(res, 200, { events: items, latestSeq: seqCounter });
    }

    if (req.method === 'POST' && url.pathname === '/api/events') {
      try {
        const body = await readJsonBody(req);
        const incoming = Array.isArray(body.events) ? body.events : [];
        let accepted = 0;
        let duplicates = 0;
        for (const ev of incoming) {
          if (!ev || typeof ev.id !== 'string' || !ev.envelope) continue;
          if (events.has(ev.id)) {
            duplicates++;
            continue;
          }
          const rec = {
            id: ev.id,
            seq: ++seqCounter,
            envelope: ev.envelope, // Opaque E2EE ciphertext — server cannot read order/customer data
            receivedAt: new Date().toISOString(),
          };
          events.set(ev.id, rec);
          fs.appendFileSync(EVENTS_FILE, `${JSON.stringify(rec)}\n`, 'utf8');
          accepted++;
        }
        return sendJson(res, 200, { ok: true, accepted, duplicates, latestSeq: seqCounter });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    if (req.method === 'POST' && url.pathname === '/api/status-links') {
      try {
        const body = await readJsonBody(req);
        const { token, snapshot, expiresAt } = body;
        if (!token || String(token).length < 24 || !snapshot) {
          return sendJson(res, 400, { error: 'High-entropy token (>=24 chars) and snapshot required' });
        }
        const h = hashToken(token);
        statusLinks[h] = {
          shopName: String(snapshot.shopName || '').slice(0, 100),
          orderNumber: String(snapshot.orderNumber || '').slice(0, 40),
          stageLabel: String(snapshot.stageLabel || '').slice(0, 60),
          trialDate: String(snapshot.trialDate || '').slice(0, 30),
          deliveryDate: String(snapshot.deliveryDate || '').slice(0, 30),
          balanceFormatted: String(snapshot.balanceFormatted || '').slice(0, 40),
          expiresAt: expiresAt || new Date(Date.now() + 30 * 86400_000).toISOString(),
          revoked: false,
          accessCount: 0,
        };
        saveLinks();
        return sendJson(res, 201, { ok: true });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    if (req.method === 'DELETE' && url.pathname.startsWith('/api/status-links/')) {
      const token = url.pathname.slice('/api/status-links/'.length);
      const h = hashToken(token);
      if (statusLinks[h]) {
        statusLinks[h].revoked = true;
        saveLinks();
      }
      return sendJson(res, 200, { ok: true });
    }

    if (req.method === 'GET' && url.pathname.startsWith('/status/')) {
      const token = decodeURIComponent(url.pathname.slice('/status/'.length));
      const h = hashToken(token);
      const rec = statusLinks[h];
      if (!rec || rec.revoked || new Date(rec.expiresAt).getTime() < Date.now()) {
        setSecurityHeaders(res);
        res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end('<!doctype html><meta charset="utf-8"><title>Link Unavailable</title><body style="font-family:sans-serif;padding:2rem;text-align:center"><h2>Status link expired or revoked</h2></body>');
      }
      rec.accessCount = (rec.accessCount || 0) + 1;
      saveLinks();

      if ((req.headers.accept || '').includes('application/json')) {
        return sendJson(res, 200, {
          shopName: rec.shopName,
          orderNumber: rec.orderNumber,
          stageLabel: rec.stageLabel,
          trialDate: rec.trialDate,
          deliveryDate: rec.deliveryDate,
          balanceFormatted: rec.balanceFormatted,
        });
      }

      setSecurityHeaders(res);
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>Order ${escapeHtml(rec.orderNumber)}</title>
<style>
  body{margin:0;background:#FAF7F2;color:#1C1B22;font-family:system-ui,sans-serif;display:flex;justify-content:center;padding:24px}
  .card{max-width:420px;width:100%;background:#fff;border:1px solid #E7DFD3;border-radius:16px;padding:24px;box-shadow:0 2px 12px rgba(28,27,34,.05)}
  h1{font-size:20px;margin:0 0 4px;color:#8B2635}
  .row{display:flex;justify-content:space-between;padding:10px 0;border-bottom:1px dashed #E7DFD3;font-size:15px}
  .note{font-size:12px;color:#6B665F;margin-top:16px}
</style>
</head>
<body>
  <main class="card">
    <h1>${escapeHtml(rec.shopName)}</h1>
    <div class="row"><span>Order</span><strong>${escapeHtml(rec.orderNumber)}</strong></div>
    <div class="row"><span>Stage</span><strong>${escapeHtml(rec.stageLabel)}</strong></div>
    <div class="row"><span>Trial</span><strong>${escapeHtml(rec.trialDate || '-')}</strong></div>
    <div class="row"><span>Delivery</span><strong>${escapeHtml(rec.deliveryDate)}</strong></div>
    <div class="row"><span>Balance</span><strong>${escapeHtml(rec.balanceFormatted)}</strong></div>
    <p class="note">Read-only order status. No account needed. Ask the shop if you have any questions.</p>
  </main>
</body>
</html>`);
    }

    return sendJson(res, 404, { error: 'Not found' });
  });
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}`) {
  const server = createSyncServer();
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Thaiyal Kanakku E2EE Sync Server listening on :${PORT}`);
  });
}
