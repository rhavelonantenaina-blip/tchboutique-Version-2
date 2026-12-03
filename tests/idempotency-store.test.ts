import assert from 'node:assert/strict';
import test from 'node:test';
import { IdempotencyStore } from '../backend/src/modules/legacy/idempotency-store.ts';

test('idempotency results are scoped to an actor, endpoint and request payload', () => {
  const store = new IdempotencyStore({ now: () => 1_000 });
  const original = { actorId: 'staff-a', method: 'POST', path: '/products/1/media', key: 'retry-1', body: { name: 'one' } };
  store.record(original, 201, { id: 'media-1' });

  assert.deepEqual(store.lookup(original), { kind: 'replay', status: 201, body: { id: 'media-1' } });
  assert.deepEqual(store.lookup({ ...original, actorId: 'staff-b' }), { kind: 'miss' });
  assert.deepEqual(store.lookup({ ...original, path: '/products/2/media' }), { kind: 'miss' });
  assert.deepEqual(store.lookup({ ...original, body: { name: 'different' } }), { kind: 'conflict' });
});

test('idempotency entries expire and the store remains bounded', () => {
  let now = 0;
  const store = new IdempotencyStore({ now: () => now, ttlMs: 10, maxEntries: 2 });
  const request = (key: string) => ({ actorId: 'staff-a', method: 'POST', path: '/products/1/media', key, body: {} });
  store.record(request('one'), 201, { key: 'one' });
  store.record(request('two'), 201, { key: 'two' });
  store.record(request('three'), 201, { key: 'three' });
  assert.deepEqual(store.lookup(request('one')), { kind: 'miss' });

  now = 11;
  assert.deepEqual(store.lookup(request('two')), { kind: 'miss' });
  assert.equal(store.size, 0);
});
