import assert from 'node:assert/strict';
import test from 'node:test';
import { TechBoutiqueStore } from '../backend/src/infrastructure/persistence/techboutique.store.ts';

function staff(store: TechBoutiqueStore, role: string) {
  const u = store.staffUsers.find((s) => s.role === role && s.active)!;
  const { passwordHash: _omit, ...pub } = u;
  return pub;
}

// ST-M06-DEL: délégation subset + effective + admin→admin refusé
test('ST-M06-DEL: delegation subset and effective rights', () => {
  const store = new TechBoutiqueStore(':memory:');
  const admin = staff(store, 'ADMIN');
  const cashier = staff(store, 'CASHIER');
  const otherAdmin = store.staffUsers.find((s) => s.role === 'ADMIN' && s.active && s.id !== admin.id)!;

  const ends = new Date(Date.now() + 3600_000).toISOString();
  const ok = store.createDelegation(admin, { boutiqueId: admin.storeIds[0] ?? '', granteeId: cashier.id, permissions: ['pos.sell'], endsAt: ends, reason: 'test' });
  assert.equal(ok.ok, true);
  assert.ok(store.effectivePermissions(cashier.id).includes('pos.sell'));

  const tooMuch = store.createDelegation(admin, { boutiqueId: admin.storeIds[0] ?? '', granteeId: cashier.id, permissions: ['stores.manage'], endsAt: ends, reason: 'x' });
  assert.equal(tooMuch.ok, false);

  const adminToAdmin = store.createDelegation(admin, { boutiqueId: admin.storeIds[0] ?? '', granteeId: otherAdmin.id, permissions: ['pos.sell'], endsAt: ends, reason: 'x' });
  assert.equal(adminToAdmin.ok, false);
});