import assert from 'node:assert/strict';
import test from 'node:test';
import { TechBoutiqueStore } from '../backend/src/infrastructure/persistence/techboutique.store.ts';

function superadmin(store: TechBoutiqueStore) {
  const u = store.staffUsers.find((s) => s.role === 'SUPERADMIN' && s.active)!;
  const { passwordHash: _omit, ...pub } = u;
  return pub;
}

// ST-CV-002: create channel + duplicate code rejected (real store)
test('ST-CV-002: create channel and reject duplicate code', () => {
  const store = new TechBoutiqueStore(':memory:');
  const sa = superadmin(store);
  const created = store.createSalesChannel(sa, { code: 'WEB', name: 'Boutique en ligne', type: 'WEB' });
  assert.equal(created.ok, true);
  const dup = store.createSalesChannel(sa, { code: 'WEB', name: 'Doublon', type: 'WEB' });
  assert.equal(dup.ok, false);
});

// ST-CV-010/019: status transitions + version increment (real store)
test('ST-CV-010: channel lifecycle ACTIVE→SUSPENDED→ARCHIVED with version', () => {
  const store = new TechBoutiqueStore(':memory:');
  const sa = superadmin(store);
  const created = store.createSalesChannel(sa, { code: 'POS', name: 'Caisse', type: 'POS' });
  assert.equal(created.ok, true);
  if (!created.ok) return;
  const v1 = created.channel.version ?? 1;

  const susp = store.setSalesChannelStatus(sa, created.channel.id, 'SUSPENDED');
  assert.equal(susp.ok, true);
  assert.equal(susp.ok && susp.channel.status, 'SUSPENDED');
  assert.ok(susp.ok && (susp.channel.version ?? 0) > v1);

  const arch = store.setSalesChannelStatus(sa, created.channel.id, 'ARCHIVED');
  assert.equal(arch.ok, true);
  assert.equal(arch.ok && arch.channel.status, 'ARCHIVED');
});

// ST-CV-003: unknown channel status change rejected
test('ST-CV-003: status change on unknown channel rejected', () => {
  const store = new TechBoutiqueStore(':memory:');
  const sa = superadmin(store);
  const res = store.setSalesChannelStatus(sa, 'does-not-exist', 'ACTIVE');
  assert.equal(res.ok, false);
});

// ST-CV-039: list reflects created channel
test('ST-CV-039: listSalesChannels returns created channel', () => {
  const store = new TechBoutiqueStore(':memory:');
  const sa = superadmin(store);
  store.createSalesChannel(sa, { code: 'B2B', name: 'Pro', type: 'B2B' });
  const list = store.listSalesChannels(sa);
  assert.ok(list.some((c) => c.code === 'B2B'));
});