import assert from 'node:assert/strict';
import test from 'node:test';
import { resolvePostgresSsl } from '../backend/src/infrastructure/persistence/postgres.database.ts';

test('PostgreSQL URLs requiring TLS enable SSL even without PG_SSL', () => {
  assert.deepEqual(
    resolvePostgresSsl('postgres://user:password@host.example/postgres?sslmode=require', undefined),
    { rejectUnauthorized: false },
  );
});

test('an explicit PG_SSL setting takes precedence over the connection URL', () => {
  assert.equal(
    resolvePostgresSsl('postgres://user:password@host.example/postgres?sslmode=require', 'false'),
    false,
  );
  assert.deepEqual(resolvePostgresSsl('postgres://user:password@host.example/postgres', 'true'), { rejectUnauthorized: false });
});
