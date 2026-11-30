import assert from 'node:assert/strict';
import test from 'node:test';
import { TechBoutiqueStore } from '../backend/src/infrastructure/persistence/techboutique.store.ts';
import type { PostgresPersistence } from '../backend/src/infrastructure/persistence/postgres.persistence.ts';

test('PostgreSQL-only mode never creates a local SQLite persistence', () => {
  const store = new TechBoutiqueStore(undefined, { postgresOnly: true });
  assert.equal(store.db, null);
  assert.equal(store.databaseMode, 'postgres-pending');
});

test('PostgreSQL-only mode persists its initial state to PostgreSQL, not SQLite', async () => {
  let writes = 0;
  const store = new TechBoutiqueStore(undefined, { postgresOnly: true });
    const remote = {
      initialize: async () => {},
      loadState: async () => null,
      saveState: async () => { writes++; },
      getOrCreateSessionSecret: async () => 'a'.repeat(48),
      close: async () => {},
    } as unknown as PostgresPersistence;

  await store.attachPostgres(remote);
  assert.equal(writes, 1);
  assert.equal(store.databaseMode, 'postgres');
  await store.closeRemote();
});

test('attaching existing PostgreSQL state does not rewrite it', async () => {
  const store = new TechBoutiqueStore(':memory:');
  let writes = 0;
  const remote = {
    initialize: async () => {},
    loadState: async () => (store as any).buildPersistedState(),
    saveState: async () => { writes++; },
    close: async () => {},
  } as unknown as PostgresPersistence;
  await store.attachPostgres(remote);
  assert.equal(writes, 0);
  await store.closeRemote();
});

test('a failed initial PostgreSQL write makes attachment fail', async () => {
  const store = new TechBoutiqueStore(':memory:');
  const remote = {
    initialize: async () => {},
    loadState: async () => null,
    saveState: async () => { throw new Error('write failed'); },
    close: async () => {},
  } as unknown as PostgresPersistence;
  await assert.rejects(store.attachPostgres(remote), /write failed/);
});
