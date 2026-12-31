import { describe, expect, it } from 'vitest';
import { createSyncServer } from './index.mjs';

describe('Self-hostable E2EE sync & status link server', () => {
  it('stores opaque events idempotently and serves revocable status links with strict headers', async () => {
    const server = createSyncServer();
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    const base = `http://127.0.0.1:${addr.port}`;

    try {
      const health = await fetch(`${base}/health`).then((r) => r.json());
      expect(health.ok).toBe(true);

      const ev = { id: `ev_test_${Date.now()}`, envelope: { v: 1, alg: 'AES-256-GCM', iv: 'a', ct: 'b' } };
      const push1 = await fetch(`${base}/api/events`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ events: [ev] }),
      }).then((r) => r.json());
      expect(push1.accepted).toBe(1);

      const push2 = await fetch(`${base}/api/events`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ events: [ev] }),
      }).then((r) => r.json());
      expect(push2.accepted).toBe(0);
      expect(push2.duplicates).toBe(1);

      const token = 'a'.repeat(32) + Date.now();
      const created = await fetch(`${base}/api/status-links`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token,
          snapshot: {
            shopName: 'Demo Shop <script>alert(1)</script>',
            orderNumber: 'TK-1001',
            stageLabel: 'Ready',
            deliveryDate: '2026-12-25',
            balanceFormatted: '₹200',
          },
          expiresAt: new Date(Date.now() + 86400_000).toISOString(),
        }),
      });
      expect(created.status).toBe(201);

      const view = await fetch(`${base}/status/${token}`);
      expect(view.status).toBe(200);
      expect(view.headers.get('x-robots-tag')).toContain('noindex');
      expect(view.headers.get('content-security-policy')).toContain("default-src 'none'");
      const html = await view.text();
      expect(html).not.toContain('<script>');
      expect(html).toContain('&lt;script&gt;');

      // Revoke link
      await fetch(`${base}/api/status-links/${token}`, { method: 'DELETE' });
      const revoked = await fetch(`${base}/status/${token}`);
      expect(revoked.status).toBe(404);
    } finally {
      server.close();
    }
  });
});
