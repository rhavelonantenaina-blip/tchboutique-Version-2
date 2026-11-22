import assert from 'node:assert/strict';
import test from 'node:test';
import { TechBoutiqueStore } from '../backend/src/infrastructure/persistence/techboutique.store.ts';

function superadmin(store: TechBoutiqueStore) {
  const u = store.staffUsers.find((s) => s.role === 'SUPERADMIN' && s.active)!;
  const { passwordHash: _omit, ...pub } = u;
  return pub;
}

function adminForStore(store: TechBoutiqueStore, storeId: string) {
  const u = store.staffUsers.find((s) => s.role === 'ADMIN' && s.active && s.storeIds.includes(storeId))!;
  const { passwordHash: _omit, ...pub } = u;
  return pub;
}

test('payment destinations: admin can configure, others cannot see other stores', () => {
  const store = new TechBoutiqueStore(':memory:');
  const admin = adminForStore(store, 'store-technova');

  const created = store.upsertPaymentDestination(admin, {
    storeId: 'store-technova',
    method: 'mobile_money',
    label: 'MVola TechNova',
    accountIdentifier: '+261340000001',
    accountHolderName: 'TechNova SARL',
  });
  assert.equal(created.ok, true);
  if (!created.ok) return;
  assert.equal(created.destination.method, 'mobile_money');
  assert.equal(created.destination.active, true);

  // Cannot create for a store they don't manage.
  const forbidden = store.upsertPaymentDestination(admin, {
    storeId: 'store-modastyle',
    method: 'card',
    label: 'Carte ModaStyle',
    accountIdentifier: 'PSP-123',
  });
  assert.equal(forbidden.ok, false);

  const list = store.listPaymentDestinations(admin);
  assert.ok(list.some((d) => d.id === created.destination.id));
  assert.ok(list.every((d) => d.storeId === 'store-technova' || admin.storeIds.includes(d.storeId)));

  const deactivated = store.deactivatePaymentDestination(admin, created.destination.id);
  assert.equal(deactivated.ok, true);
  if (!deactivated.ok) return;
  assert.equal(deactivated.destination.active, false);
});

test('subscriptions: only superadmin can create and manage', () => {
  const store = new TechBoutiqueStore(':memory:');
  const sa = superadmin(store);
  const admin = adminForStore(store, 'store-technova');

  // Admin cannot list.
  assert.deepEqual(store.listSubscriptions(admin), []);

  // Admin cannot upsert.
  const denied = store.upsertSubscription(admin, {
    storeId: 'store-technova',
    plan: 'pro',
    status: 'active',
    renewalDate: '2027-01-01',
  });
  assert.equal(denied.ok, false);

  // Superadmin creates/updates for a store.
  const target = store.stores[0];
  const existing = store.subscriptions.find((sub) => sub.storeId === target.id);
  assert.ok(existing, 'seeded subscription exists');
  const created = store.upsertSubscription(sa, {
    id: existing?.id,
    storeId: target.id,
    plan: 'enterprise',
    monthlyFee: 320000,
    status: 'active',
    renewalDate: '2027-01-01',
  });
  assert.equal(created.ok, true);
  if (!created.ok) return;
  assert.equal(created.subscription.plan, 'enterprise');
  assert.equal(created.subscription.monthlyFee, 320000);

  // Superadmin lists all.
  assert.ok(store.listSubscriptions(sa).length >= 6);
});

test('runAtomic rolls back payment destination + subscription on failure', () => {
  const store = new TechBoutiqueStore(':memory:');
  const sa = superadmin(store);
  const before = store.paymentDestinations.length;

  assert.throws(() =>
    store.runAtomic(() => {
      store.upsertPaymentDestination(sa, {
        storeId: 'store-technova',
        method: 'card',
        label: 'Rollback test',
        accountIdentifier: 'X',
      });
      throw new Error('forced');
    }),
  );
  assert.equal(store.paymentDestinations.length, before, 'payment destination rolled back');

  assert.throws(() =>
    store.runAtomic(() => {
      store.upsertSubscription(sa, {
        storeId: store.stores[0].id,
        plan: 'pro',
        status: 'active',
        renewalDate: '2027-01-01',
      });
      throw new Error('forced');
    }),
  );
});