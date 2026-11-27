import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import { createApiApp } from '../backend/src/legacy/api/legacy-api.router.ts';

async function startTestServer() {
  const app = createApiApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}/api/v1`;
  return { server, baseUrl };
}

// ============================================================================
// HTTP Tests — Product API (basic health & public endpoints)
// ============================================================================

test('HTTP: health & public snapshot include products', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    // Health
    const healthRes = await fetch(`${baseUrl}/health`);
    assert.equal(healthRes.status, 200);
    const health = (await healthRes.json()) as { ok: boolean; products: number };
    assert.equal(health.ok, true);
    assert.ok(health.products > 0);

    // Public snapshot
    const snapRes = await fetch(`${baseUrl}/public/snapshot`);
    assert.equal(snapRes.status, 200);
    const snap = (await snapRes.json()) as {
      products: Array<{ id: string }>;
      variants: Array<{ id: string }>;
    };
    assert.ok(snap.products.length > 0);
    assert.ok(snap.variants.length > 0);
  } finally {
    server.close();
  }
});

test('HTTP: products endpoint requires staff auth', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const res = await fetch(`${baseUrl}/products`);
    assert.equal(res.status, 401);
  } finally {
    server.close();
  }
});