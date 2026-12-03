import assert from 'node:assert/strict';
import test from 'node:test';
import { PostgresPersistence } from '../backend/src/infrastructure/persistence/postgres.persistence.ts';
import type { PersistedStoreState } from '../backend/src/infrastructure/persistence/sqlite.persistence.ts';
import { TechBoutiqueStore } from '../backend/src/infrastructure/persistence/techboutique.store.ts';

function withEnvironment<T>(values: Record<string, string | undefined>, fn: () => T): T {
  const previous = Object.fromEntries(
    Object.keys(values).map((key) => [key, process.env[key]]),
  );
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  try {
    return fn();
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

test('production defaults to no seed data and creates only the bootstrap superadmin', () => {
  withEnvironment({
    NODE_ENV: 'production',
    SEED_MODE: undefined,
    BOOTSTRAP_SUPERADMIN_EMAIL: 'owner@example.test',
    BOOTSTRAP_SUPERADMIN_PASSWORD: 'UniquePassword2026!',
    BOOTSTRAP_SUPERADMIN_NAME: 'Production Owner',
  }, () => {
    const store = new TechBoutiqueStore(':memory:');

    assert.deepEqual(store.staffUsers.map((user) => user.role), ['SUPERADMIN']);
    assert.equal(store.stores.length, 0);
    assert.equal(store.categories.length, 0);
    assert.equal(store.products.length, 0);
    assert.equal(store.customers.length, 0);
    assert.equal(store.promoCampaigns.length, 0);
  });
});

test('production rejects explicit mock seed mode', () => {
  withEnvironment({ NODE_ENV: 'production', SEED_MODE: 'mock' }, () => {
    assert.throws(() => new TechBoutiqueStore(':memory:'), /SEED_MODE=mock est interdit en production/);
  });
});

test('empty PostgreSQL in production is initialized without catalogue fixtures', async () => {
  const keys = [
    'NODE_ENV',
    'SEED_MODE',
    'BOOTSTRAP_SUPERADMIN_EMAIL',
    'BOOTSTRAP_SUPERADMIN_PASSWORD',
    'BOOTSTRAP_SUPERADMIN_NAME',
  ];
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  Object.assign(process.env, {
    NODE_ENV: 'production',
    SEED_MODE: 'none',
    BOOTSTRAP_SUPERADMIN_EMAIL: 'owner@example.test',
    BOOTSTRAP_SUPERADMIN_PASSWORD: 'UniquePassword2026!',
    BOOTSTRAP_SUPERADMIN_NAME: 'Production Owner',
  });
  let persisted: PersistedStoreState | undefined;

  try {
    const store = new TechBoutiqueStore(undefined, { postgresOnly: true });
    const persistence = {
      initialize: async () => {},
      loadState: async () => null,
      saveState: async (state: PersistedStoreState) => { persisted = state; },
    } as unknown as PostgresPersistence;

    await store.attachPostgres(persistence);
    assert.ok(persisted);
    assert.deepEqual(persisted.staffUsers.map((user) => user.role), ['SUPERADMIN']);
    assert.equal(persisted.stores.length, 0);
    assert.equal(persisted.categories.length, 0);
    assert.equal(persisted.products.length, 0);
    assert.equal(persisted.promoCampaigns.length, 0);
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
