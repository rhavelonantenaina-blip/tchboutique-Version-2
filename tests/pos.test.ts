import assert from 'node:assert/strict';
import test from 'node:test';
import { TechBoutiqueStore } from '../backend/src/infrastructure/persistence/techboutique.store.ts';

function cashierActor(store: TechBoutiqueStore) {
  const cashier = store.staffUsers.find((u) => u.role === 'CASHIER' && u.active);
  assert.ok(cashier, 'a cashier must be seeded');
  const { passwordHash: _omit, ...pub } = cashier;
  return pub;
}

function reservableVariant(store: TechBoutiqueStore, storeId?: string) {
  const snap = store.getPublicSnapshot();
  const stock = snap.stock.find((s) => s.available > 0 && (!storeId || s.storeId === storeId));
  assert.ok(stock, 'a reservable stock record must exist');
  return stock.variantId;
}

test('POS session lifecycle: open, record sale, close with totals', () => {
  const store = new TechBoutiqueStore(':memory:');
  const actor = cashierActor(store);
  // Pick a store with no pre-existing open session (seed opens one for store-technova).
  const storeId = actor.storeIds.find(
    (id) => !store.posSessions.some((s) => s.storeId === id && s.status === 'open'),
  );
  assert.ok(storeId, 'a store without an open session must exist');
  const targetStore = storeId!;

  const opened = store.openPosSession(actor, { storeId: targetStore, openingFloat: 50000 });
  assert.equal(opened.ok, true);
  if (!opened.ok) return;
  assert.equal(opened.session.status, 'open');
  assert.equal(opened.session.openingFloat, 50000);

  // A second open for the same store is rejected.
  const duplicate = store.openPosSession(actor, { storeId: targetStore, openingFloat: 0 });
  assert.equal(duplicate.ok, false);

  const variantId = reservableVariant(store, targetStore);
  const sale = store.recordPosSale(actor, {
    sessionId: opened.session.id,
    idempotencyKey: 'pos-sale-1',
    paymentMethod: 'cash',
    customerName: 'Client Comptoir',
    customerPhone: '+261340000010',
    items: [{ variantId, quantity: 2 }],
  });
  assert.equal(sale.ok, true);
  if (!sale.ok) return;
  assert.equal(sale.session.salesCount, 1);
  assert.equal(sale.session.totalCash, sale.order.totalAmount);
  assert.equal(sale.order.source, 'pos');
  assert.equal(sale.order.paymentStatus, 'paid');

  // Idempotent replay does not double-count.
  const replay = store.recordPosSale(actor, {
    sessionId: opened.session.id,
    idempotencyKey: 'pos-sale-1',
    paymentMethod: 'cash',
    items: [{ variantId, quantity: 2 }],
  });
  assert.equal(replay.ok, true);
  if (!replay.ok) return;
  assert.equal(replay.deduplicated, true);
  assert.equal(replay.session.salesCount, 1, 'dedup sale does not increment counter');

  const closed = store.closePosSession(actor, opened.session.id, 55000);
  assert.equal(closed.ok, true);
  if (!closed.ok) return;
  assert.equal(closed.session.status, 'closed');
  assert.equal(closed.session.closingFloat, 55000);

  // Selling into a closed session is rejected.
  const afterClose = store.recordPosSale(actor, {
    sessionId: opened.session.id,
    idempotencyKey: 'pos-sale-2',
    paymentMethod: 'cash',
    items: [{ variantId, quantity: 1 }],
  });
  assert.equal(afterClose.ok, false);
});

test('POS refund returns stock and flips order to refunded', () => {
  const store = new TechBoutiqueStore(':memory:');
  const actor = cashierActor(store);
  const storeId = actor.storeIds.find(
    (id) => !store.posSessions.some((s) => s.storeId === id && s.status === 'open'),
  )!;
  const opened = store.openPosSession(actor, { storeId, openingFloat: 0 });
  assert.equal(opened.ok, true);
  if (!opened.ok) return;

  const variantId = reservableVariant(store, storeId);
  const before = store.stock.find((s) => s.variantId === variantId)!.available;

  const sale = store.recordPosSale(actor, {
    sessionId: opened.session.id,
    idempotencyKey: 'pos-refund-sale',
    paymentMethod: 'card',
    items: [{ variantId, quantity: 1 }],
  });
  assert.equal(sale.ok, true);
  if (!sale.ok) return;
  const afterSale = store.stock.find((s) => s.variantId === variantId)!.available;
  assert.equal(afterSale, before - 1);

  const refunded = store.refundOrder(actor, sale.order.id, 'Retour client test');
  assert.equal(refunded.ok, true);
  if (!refunded.ok) return;
  assert.equal(refunded.order.status, 'refunded');
  assert.equal(refunded.order.paymentStatus, 'refunded');

  const afterRefund = store.stock.find((s) => s.variantId === variantId)!.available;
  assert.equal(afterRefund, before, 'refund restores stock to original level');
});