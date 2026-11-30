import assert from 'node:assert/strict';
import test from 'node:test';
import api from '../netlify/functions/api.mts';

test('Netlify forwards API requests to Nest and returns web responses', async () => {
  const previousDriver = process.env.DB_DRIVER;
  process.env.DB_DRIVER = 'sqlite';

  const request = (path: string, init?: RequestInit) =>
    api(new Request(`https://example.test/api/v1${path}`, init), { ip: '127.0.0.1' });

  try {
    const health = await request('/health');
    assert.equal(health.status, 200);
    assert.equal((await health.json()).service, 'techboutique-nest-api');

    const catalog = await request('/public/catalog?pageSize=1');
    assert.equal(catalog.status, 200);
    assert.equal((await catalog.json()).items.length, 1);

    const validation = await request('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    assert.equal(validation.status, 400);

    const preflight = await request('/auth/login', { method: 'OPTIONS' });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.body, null);

    const head = await request('/health', { method: 'HEAD' });
    assert.equal(head.status, 200);
    assert.equal(head.body, null);

    assert.equal((await request('/inconnue')).status, 404);
  } finally {
    if (previousDriver === undefined) delete process.env.DB_DRIVER;
    else process.env.DB_DRIVER = previousDriver;
  }
});
