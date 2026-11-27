import assert from 'node:assert/strict';
import test from 'node:test';
import { TechBoutiqueStore } from '../backend/src/infrastructure/persistence/techboutique.store.ts';

function superadmin(store: TechBoutiqueStore) {
  const u = store.staffUsers.find((s) => s.role === 'SUPERADMIN' && s.active)!;
  const { passwordHash: _omit, ...pub } = u;
  return pub;
}

// ST-M01-013: création valide → BROUILLON
test('ST-M01-013: create boutique BROUILLON', () => {
  const store = new TechBoutiqueStore(':memory:');
  const sa = superadmin(store);
  const res = store.createBoutique(sa, { name: 'Boutique Test', code: 'BTQ-TEST-1' });
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.equal(res.store.lifecycle, 'BROUILLON');
});

// ST-M01-015: code dupliqué refusé
test('ST-M01-015: duplicate code rejected', () => {
  const store = new TechBoutiqueStore(':memory:');
  const sa = superadmin(store);
  store.createBoutique(sa, { name: 'A', code: 'DUP-1' });
  const res = store.createBoutique(sa, { name: 'B', code: 'DUP-1' });
  assert.equal(res.ok, false);
});

// ST-M01-055: motif obligatoire pour transition
test('ST-M01-055: transition requires motif', () => {
  const store = new TechBoutiqueStore(':memory:');
  const sa = superadmin(store);
  const b = store.createBoutique(sa, { name: 'M', code: 'MOTIF-1' });
  if (!b.ok) return;
  const res = store.transitionBoutique(sa, b.store.id, 'activate', '');
  assert.equal(res.ok, false);
});

// ST-M01-036/038: activation puis suspension
test('ST-M01-036/038: activate then suspend', () => {
  const store = new TechBoutiqueStore(':memory:');
  const sa = superadmin(store);
  const b = store.createBoutique(sa, { name: 'C', code: 'LIFE-1' });
  if (!b.ok) return;
  const act = store.transitionBoutique(sa, b.store.id, 'activate', 'Prête');
  assert.equal(act.ok, true);
  assert.equal(act.ok && act.store.lifecycle, 'ACTIVE');
  const susp = store.transitionBoutique(sa, b.store.id, 'suspend', 'Impayé');
  assert.equal(susp.ok, true);
  assert.equal(susp.ok && susp.store.lifecycle, 'SUSPENDUE');
});

// ST-M01-044: ACTIVE → ARCHIVEE directe refusée
test('ST-M01-044: direct ACTIVE→ARCHIVEE refused', () => {
  const store = new TechBoutiqueStore(':memory:');
  const sa = superadmin(store);
  const b = store.createBoutique(sa, { name: 'D', code: 'ARC-1' });
  if (!b.ok) return;
  store.transitionBoutique(sa, b.store.id, 'activate', 'ok');
  const res = store.transitionBoutique(sa, b.store.id, 'archive', 'clôture');
  assert.equal(res.ok, false);
});

// ST-M01-023: invitation Admin → membership INVITED + token
test('ST-M01-023: admin invitation creates membership', () => {
  const store = new TechBoutiqueStore(':memory:');
  const sa = superadmin(store);
  const b = store.createBoutique(sa, { name: 'E', code: 'INV-1' });
  if (!b.ok) return;
  const inv = store.inviteBoutiqueAdmin(sa, b.store.id, { name: 'Admin E', email: 'admin.e@example.com' });
  assert.equal(inv.ok, true);
  if (!inv.ok) return;
  assert.ok(inv.invitationToken.length > 0);
  const mem = store.memberships.find((m) => m.userId === inv.userId);
  assert.equal(mem?.status, 'INVITED');
});