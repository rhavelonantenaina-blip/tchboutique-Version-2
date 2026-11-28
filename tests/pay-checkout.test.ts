import assert from 'node:assert/strict';
import test from 'node:test';
import { TechBoutiqueStore } from '../backend/src/infrastructure/persistence/techboutique.store.ts';

function superadmin(store: TechBoutiqueStore) {
  const u = store.staffUsers.find((s) => s.role === 'SUPERADMIN' && s.active)!;
  const { passwordHash: _omit, ...pub } = u;
  return pub;
}

// PAY-01/02: panier global → une commande par boutique (idempotent)
test('PAY-01: checkout groupé crée une commande par boutique', () => {
  const store = new TechBoutiqueStore(':memory:');
  const client = store.clientAccounts[0];
  const p1 = store.products[0];
  const p2 = store.products.find((p) => p.storeId !== p1.storeId)!;
  const items = [
    { storeId: p1.storeId, productId: p1.id, quantity: 1 },
    { storeId: p2.storeId, productId: p2.id, quantity: 2 },
  ];
  const r1 = store.confirmCheckout({ clientId: client.customerId, customerName: client.name, customerPhone: client.phone ?? '', items, idempotencyKey: 'k1' });
  assert.equal(r1.ok, true);
  if (!r1.ok) return;
  assert.equal(r1.orders.length, 2);
  const replay = store.confirmCheckout({ clientId: client.customerId, customerName: client.name, customerPhone: '', items, idempotencyKey: 'k1' });
  assert.equal(replay.ok && replay.orders.length, 2, 'idempotent: pas de doublon');
});

// PAY-04/05: tentative → déclaration → revue confirmée
test('PAY-04/05: payment attempt declare then confirm', () => {
  const store = new TechBoutiqueStore(':memory:');
  const sa = superadmin(store);
  const client = store.clientAccounts[0];
  const p = store.products[0];
  const c = store.confirmCheckout({ clientId: client.customerId, customerName: client.name, customerPhone: '', items: [{ storeId: p.storeId, productId: p.id, quantity: 1 }] });
  assert.equal(c.ok, true);
  if (!c.ok) return;
  const order = c.orders[0];
  const att = store.createPaymentAttempt(client.customerId, order.id, 'mvola');
  assert.equal(att.ok, true);
  if (!att.ok) return;
  const decl = store.declarePayment(client.customerId, att.attempt.id, 'MV-REF-1');
  assert.equal(decl.ok, true);
  const rev = store.reviewPayment(sa, att.attempt.id, true, 'Vérifié');
  assert.equal(rev.ok, true);
  assert.equal(rev.ok && rev.attempt.status, 'CONFIRMED');
  const orderAfter = store.listClientOrders(client.customerId).find((o) => o.id === order.id);
  assert.equal(orderAfter?.paymentStatus, 'paid');
});

// PAY-05: refus motivé
test('PAY-05: reject requires motif', () => {
  const store = new TechBoutiqueStore(':memory:');
  const sa = superadmin(store);
  const client = store.clientAccounts[0];
  const p = store.products[0];
  const c = store.confirmCheckout({ clientId: client.customerId, customerName: client.name, customerPhone: '', items: [{ storeId: p.storeId, productId: p.id, quantity: 1 }] });
  if (!c.ok) return;
  const att = store.createPaymentAttempt(client.customerId, c.orders[0].id, 'card');
  if (!att.ok) return;
  store.declarePayment(client.customerId, att.attempt.id, 'X');
  const noMotif = store.reviewPayment(sa, att.attempt.id, false, '');
  assert.equal(noMotif.ok, false);
});