import assert from 'node:assert/strict';
import test from 'node:test';
import { TechBoutiqueStore } from '../backend/src/infrastructure/persistence/techboutique.store.ts';

function staff(store: TechBoutiqueStore, role: string) {
  const u = store.staffUsers.find((s) => s.role === role && s.active)!;
  const { passwordHash: _omit, ...pub } = u;
  return pub;
}

// ST-PAY-001: cashier → admin → owner chain, wrong order rejected
test('ST-PAY-001: payment validation chain cashier→admin→owner', () => {
  const store = new TechBoutiqueStore(':memory:');
  const cashier = staff(store, 'CASHIER');
  const admin = staff(store, 'ADMIN');
  const storeId = (cashier.storeIds[0] ?? admin.storeIds[0])!;
  const client = store.clientAccounts[0];

  const created = store.createPaymentRequest({ storeId, customerId: client.customerId, amount: 39000, method: 'MVOLA', reference: 'MV-123456' });
  assert.equal(created.ok, true);
  if (!created.ok) return;
  const id = created.payment.id;

  // Admin cannot approve before cashier verification.
  const tooEarly = store.approvePaymentByAdmin(admin, id);
  assert.equal(tooEarly.ok, false);

  assert.equal(store.verifyPaymentByCashier(cashier, id).ok, true);
  assert.equal(store.approvePaymentByAdmin(admin, id).ok, true);
  const final = store.approvePaymentByOwner(admin, id);
  assert.equal(final.ok, true);
  assert.equal(final.ok && final.payment.status, 'CONFIRMED');
});

// ST-PAY-002: reject requires reason
test('ST-PAY-002: reject requires motif', () => {
  const store = new TechBoutiqueStore(':memory:');
  const admin = staff(store, 'ADMIN');
  const storeId = admin.storeIds[0];
  const created = store.createPaymentRequest({ storeId, amount: 1000, method: 'CARD', reference: 'CARD-1' });
  assert.equal(created.ok, true);
  if (!created.ok) return;
  const noReason = store.rejectPayment(admin, created.payment.id, '');
  assert.equal(noReason.ok, false);
  const withReason = store.rejectPayment(admin, created.payment.id, 'Référence invalide');
  assert.equal(withReason.ok, true);
  assert.equal(withReason.ok && withReason.payment.status, 'REJECTED');
});

// ST-PAY-003: reference required
test('ST-PAY-003: reference obligatoire', () => {
  const store = new TechBoutiqueStore(':memory:');
  const res = store.createPaymentRequest({ storeId: store.stores[0].id, amount: 100, method: 'ORANGE_MONEY', reference: '' });
  assert.equal(res.ok, false);
});