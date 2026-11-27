import assert from 'node:assert/strict';
import test from 'node:test';
import { TechBoutiqueStore } from '../backend/src/infrastructure/persistence/techboutique.store.ts';

function superadmin(store: TechBoutiqueStore) {
  const u = store.staffUsers.find((s) => s.role === 'SUPERADMIN' && s.active)!;
  const { passwordHash: _omit, ...pub } = u;
  return pub;
}

// ============================================================================
// M00 — Membership / contexte
// ============================================================================

// ST-M00-001: create membership under an organization
test('ST-M00-001: create membership under organization', () => {
  const store = new TechBoutiqueStore(':memory:');
  const sa = superadmin(store);
  const exploitant = store.createExploitant(sa, { name: 'Org Test', code: 'ORG-' + Math.random().toString(36).slice(2, 7).toUpperCase() });
  assert.equal(exploitant.ok, true);
  if (!exploitant.ok) return;

  const result = store.createMembership(sa, {
    userId: 'user-1',
    organizationId: exploitant.exploitant.id,
    role: 'ADMIN',
    status: 'ACTIVE',
  });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.membership.status, 'ACTIVE');
  assert.equal(result.membership.organizationId, exploitant.exploitant.id);
});

// ST-M00-002: reject membership for unknown organization
test('ST-M00-002: membership rejected for unknown organization', () => {
  const store = new TechBoutiqueStore(':memory:');
  const sa = superadmin(store);
  const result = store.createMembership(sa, {
    userId: 'user-1',
    organizationId: 'org-unknown',
    role: 'ADMIN',
  });
  assert.equal(result.ok, false);
});

// ST-M00-003: reject membership for unknown boutique
test('ST-M00-003: membership rejected for unknown boutique', () => {
  const store = new TechBoutiqueStore(':memory:');
  const sa = superadmin(store);
  const exploitant = store.createExploitant(sa, { name: 'Org Test', code: 'ORG-' + Math.random().toString(36).slice(2, 7).toUpperCase() });
  if (!exploitant.ok) return;
  const result = store.createMembership(sa, {
    userId: 'user-1',
    organizationId: exploitant.exploitant.id,
    boutiqueId: 'store-unknown',
    role: 'ADMIN',
  });
  assert.equal(result.ok, false);
});

// ST-M00-004: revoked membership resolves as unavailable
test('ST-M00-004: revoked membership resolves unavailable', () => {
  const store = new TechBoutiqueStore(':memory:');
  const sa = superadmin(store);
  const exploitant = store.createExploitant(sa, { name: 'Org Test', code: 'ORG-' + Math.random().toString(36).slice(2, 7).toUpperCase() });
  if (!exploitant.ok) return;
  const created = store.createMembership(sa, {
    userId: 'user-1',
    organizationId: exploitant.exploitant.id,
    role: 'ADMIN',
    status: 'ACTIVE',
  });
  assert.equal(created.ok, true);
  if (!created.ok) return;

  store.updateMembershipStatus(sa, created.membership.id, 'REVOKED');
  const contexts = store.resolveContexts('user-1');
  assert.equal(contexts.length, 1);
  assert.equal(contexts[0].available, false);
  assert.equal(contexts[0].reason, 'MEMBERSHIP_REVOKED');
});

// ST-M00-005: expired membership resolves unavailable
test('ST-M00-005: expired membership resolves unavailable', () => {
  const store = new TechBoutiqueStore(':memory:');
  const sa = superadmin(store);
  const exploitant = store.createExploitant(sa, { name: 'Org Test', code: 'ORG-' + Math.random().toString(36).slice(2, 7).toUpperCase() });
  if (!exploitant.ok) return;
  store.createMembership(sa, {
    userId: 'user-2',
    organizationId: exploitant.exploitant.id,
    role: 'CASHIER',
    status: 'ACTIVE',
    validUntil: '2000-01-01T00:00:00.000Z',
  });
  const contexts = store.resolveContexts('user-2');
  assert.equal(contexts.length, 1);
  assert.equal(contexts[0].available, false);
  assert.equal(contexts[0].reason, 'MEMBERSHIP_EXPIRED');
});

// ST-M00-006: contexts are scoped to the requesting user only
test('ST-M00-006: contexts scoped per user', () => {
  const store = new TechBoutiqueStore(':memory:');
  const sa = superadmin(store);
  const exploitant = store.createExploitant(sa, { name: 'Org Test', code: 'ORG-' + Math.random().toString(36).slice(2, 7).toUpperCase() });
  if (!exploitant.ok) return;
  store.createMembership(sa, {
    userId: 'user-A',
    organizationId: exploitant.exploitant.id,
    role: 'ADMIN',
    status: 'ACTIVE',
  });
  assert.equal(store.resolveContexts('user-A').length, 1);
  assert.equal(store.resolveContexts('user-B').length, 0);
  assert.equal(store.listMemberships('user-B').length, 0);
});

// ST-M00-007: active membership with future start is unavailable
test('ST-M00-007: membership not yet started is unavailable', () => {
  const store = new TechBoutiqueStore(':memory:');
  const sa = superadmin(store);
  const exploitant = store.createExploitant(sa, { name: 'Org Test', code: 'ORG-' + Math.random().toString(36).slice(2, 7).toUpperCase() });
  if (!exploitant.ok) return;
  store.createMembership(sa, {
    userId: 'user-3',
    organizationId: exploitant.exploitant.id,
    role: 'ADMIN',
    status: 'ACTIVE',
    validFrom: '2999-01-01T00:00:00.000Z',
  });
  const contexts = store.resolveContexts('user-3');
  assert.equal(contexts[0].available, false);
  assert.equal(contexts[0].reason, 'MEMBERSHIP_NOT_STARTED');
});

// ST-M00-008: sessions list excludes revoked, revoke-others keeps current
test('ST-M00-008: session revocation scoped to owner', () => {
  const store = new TechBoutiqueStore(':memory:');
  const user = store.staffUsers.find((s) => s.active)!;
  const s1 = store.createStaffSession(user, 'Device A', '10.0.0.1');
  const s2 = store.createStaffSession(user, 'Device B', '10.0.0.2');
  assert.equal(store.listStaffSessions(user.id).length, 2);

  const other = store.staffUsers.find((s) => s.active && s.id !== user.id);
  if (other) {
    const denied = store.revokeOwnSession(other.id, s1.id);
    assert.equal(denied.ok, false);
  }

  const revoked = store.revokeAllStaffSessions(user.id, s2.id);
  assert.equal(revoked, 1);
  const remaining = store.listStaffSessions(user.id);
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0].id, s2.id);
});

// ST-M00-009: preferences are per-user and non-financial
test('ST-M00-009: preferences scoped per user', () => {
  const store = new TechBoutiqueStore(':memory:');
  store.updatePreferences('user-A', { locale: 'fr', timezone: 'Indian/Antananarivo' });
  assert.equal((store.getPreferences('user-A') as any).locale, 'fr');
  assert.deepEqual(store.getPreferences('user-B'), {});
});