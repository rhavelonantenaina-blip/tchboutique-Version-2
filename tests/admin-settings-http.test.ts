import assert from 'node:assert/strict';
import test from 'node:test';
import { TechBoutiqueStore } from '../backend/src/infrastructure/persistence/techboutique.store.ts';

function staff(store: TechBoutiqueStore, role: string) {
  const u = store.staffUsers.find((s) => s.role === role && s.active)!;
  const { passwordHash: _omit, ...pub } = u;
  return pub;
}

// Équivalent store du test HTTP "subscriptions" (déterministe)
test('subscriptions store: superadmin lists & updates; admin forbidden', () => {
  const store = new TechBoutiqueStore(':memory:');
  const sa = staff(store, 'SUPERADMIN');
  const admin = staff(store, 'ADMIN');

  // ADMIN ne peut pas lister (retourne []).
  const adminList = store.listSubscriptions(admin);
  assert.equal(adminList.length, 0, 'admin list must be empty');

  // SUPERADMIN liste (>= 6 boutiques seedées).
  const list = store.listSubscriptions(sa);
  assert.ok(list.length >= 6, 'seeded subscriptions present');

  // Mise à jour tarif + renouvellement.
  const target = list[0];
  const upd = store.upsertSubscription(sa, {
    id: target.id,
    storeId: target.storeId,
    plan: target.plan,
    monthlyFee: 99000,
    status: 'active',
    renewalDate: '2027-06-30',
    billingNote: 'Paiement MVola - 99 000 Ar/mois',
  });
  assert.equal(upd.ok, true);
  if (!upd.ok) return;
  assert.equal(upd.subscription.monthlyFee, 99000);
  assert.equal(upd.subscription.renewalDate, '2027-06-30');
  assert.equal(upd.subscription.billingNote, 'Paiement MVola - 99 000 Ar/mois');
});

// Équivalent store du test HTTP "payment destinations"
test('payment methods store: admin own store, forbidden for others', () => {
  const store = new TechBoutiqueStore(':memory:');
  const admin = staff(store, 'ADMIN'); // storeIds[0] = technova
  const ownStore = admin.storeIds[0];
  const otherStore = store.stores.find((s) => s.id !== ownStore)!.id;

  const create = store.upsertPaymentMethod(admin, ownStore, { method: 'mobile_money', label: 'MVola', accountIdentifier: '+261340000001', accountHolderName: 'TechNova' });
  assert.equal(create.ok, true);
  if (!create.ok) return;
  assert.equal(create.method.storeId, ownStore);

  const forbidden = store.upsertPaymentMethod(admin, otherStore, { method: 'card', label: 'Carte', accountIdentifier: 'PSP-1' });
  assert.equal(forbidden.ok, false, 'other store forbidden');

  const list = store.listPaymentMethods(ownStore);
  assert.ok(list.some((m) => m.id === create.method.id));

  const del = store.deletePaymentMethod(admin, ownStore, 'mobile_money');
  assert.equal(del.ok, true);
});