import assert from 'node:assert/strict';
import test from 'node:test';
import { TechBoutiqueStore } from '../backend/src/infrastructure/persistence/techboutique.store.ts';

function reservableVariant(store: TechBoutiqueStore) {
  const snap = store.getPublicSnapshot();
  const stock = snap.stock.find((s) => s.available > 0);
  assert.ok(stock, 'snapshot should expose at least one stock record');
  return stock.variantId;
}

test('runAtomic commits order + stock decrement in one step', () => {
  const store = new TechBoutiqueStore(':memory:');
  const variantId = reservableVariant(store);
  const before = store.stock.find((s) => s.variantId === variantId)!.available;

  const result = store.runAtomic(() =>
    store.createOrder({
      idempotencyKey: 'atomic-order-1',
      customerName: 'Client Atomic',
      customerPhone: '+261340000002',
      deliveryMethod: 'pickup',
      deliveryAddress: 'Antananarivo',
      source: 'marketplace',
      items: [{ variantId, quantity: 1 }],
    }),
  );

  assert.equal(result.ok, true);
  if (!result.ok) return;
  const after = store.stock.find((s) => s.variantId === variantId)!.available;
  assert.equal(after, before - 1, 'stock available decremented by quantity');
  assert.equal(
    store.orders.find((o) => o.id === result.order.id)?.id,
    result.order.id,
    'order persisted',
  );
});

test('runAtomic rolls back in-memory state when the callback throws', () => {
  const store = new TechBoutiqueStore(':memory:');
  const variantId = reservableVariant(store);
  const before = store.stock.find((s) => s.variantId === variantId)!.available;
  const ordersBefore = store.orders.length;

  assert.throws(() =>
    store.runAtomic(() => {
      store.createOrder({
        idempotencyKey: 'atomic-order-rollback',
        customerName: 'Client Rollback',
        customerPhone: '+261340000003',
        deliveryMethod: 'pickup',
        deliveryAddress: 'Antananarivo',
        source: 'marketplace',
        items: [{ variantId, quantity: 1 }],
      });
      throw new Error('forced failure after mutation');
    }),
  );

  const after = store.stock.find((s) => s.variantId === variantId)!.available;
  assert.equal(after, before, 'stock restored after rollback');
  assert.equal(store.orders.length, ordersBefore, 'no orphan order after rollback');
});

test('payment confirmation is idempotent and only flips order status once', () => {
  const store = new TechBoutiqueStore(':memory:');
  const variantId = reservableVariant(store);
  const order = store.createOrder({
    idempotencyKey: 'atomic-pay-order',
    customerName: 'Client Paiement',
    customerPhone: '+261340000004',
    deliveryMethod: 'pickup',
    deliveryAddress: 'Antananarivo',
    source: 'marketplace',
    items: [{ variantId, quantity: 1 }],
  });
  assert.equal(order.ok, true);
  if (!order.ok) return;

  const first = store.confirmPayment({
    orderId: order.order.id,
    idempotencyKey: 'atomic-pay-1',
    method: 'mobile_money',
    amount: order.order.totalAmount,
  });
  assert.equal(first.ok, true);
  assert.equal(first.ok && first.deduplicated, false);

  const second = store.confirmPayment({
    orderId: order.order.id,
    idempotencyKey: 'atomic-pay-1',
    method: 'mobile_money',
    amount: order.order.totalAmount,
  });
  assert.equal(second.ok, true);
  assert.equal(second.ok && second.deduplicated, true, 'duplicate payment is deduplicated');

  const persisted = store.orders.find((o) => o.id === order.order.id);
  assert.equal(persisted?.paymentStatus, 'paid');
});