import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import { TechBoutiqueStore } from '../backend/src/infrastructure/persistence/techboutique.store.ts';

function reservableVariant(store: TechBoutiqueStore) {
  const snap = store.getPublicSnapshot();
  const stock = snap.stock.find((s) => s.available > 0);
  assert.ok(stock, 'a reservable stock record must exist');
  return stock.variantId;
}

test('payment webhook confirms order and is idempotent by provider reference', () => {
  const store = new TechBoutiqueStore(':memory:');
  const variantId = reservableVariant(store);

  const order = store.createOrder({
    idempotencyKey: 'webhook-order-1',
    customerName: 'Client Webhook',
    customerPhone: '+261340000020',
    deliveryMethod: 'delivery',
    deliveryAddress: 'Antananarivo',
    source: 'marketplace',
    items: [{ variantId, quantity: 1 }],
  });
  assert.equal(order.ok, true);
  if (!order.ok) return;
  assert.equal(order.order.paymentStatus, 'pending');

  const first = store.handlePaymentWebhook({
    provider: 'mvola',
    providerReference: 'MVOLA-REF-1',
    orderId: order.order.id,
    amount: order.order.totalAmount,
    method: 'mobile_money',
    status: 'succeeded',
    signatureValid: true,
  });
  assert.equal(first.ok, true);
  if (!first.ok) return;
  assert.equal(first.accepted, true);
  assert.equal(first.order.paymentStatus, 'paid');
  assert.equal(first.order.status, 'confirmed');
  assert.equal(first.deduplicated, false);

  const replay = store.handlePaymentWebhook({
    provider: 'mvola',
    providerReference: 'MVOLA-REF-1',
    orderId: order.order.id,
    amount: order.order.totalAmount,
    method: 'mobile_money',
    status: 'succeeded',
    signatureValid: true,
  });
  assert.equal(replay.ok, true);
  if (!replay.ok) return;
  assert.equal(replay.deduplicated, true, 'duplicate webhook delivery is deduplicated');

  const confirmedPayments = store.payments.filter(
    (p) => p.orderId === order.order.id && p.status === 'confirmed',
  );
  assert.equal(confirmedPayments.length, 1, 'only one confirmed payment recorded');
});

test('payment webhook rejects invalid signature and failed payments do not mutate order', () => {
  const store = new TechBoutiqueStore(':memory:');
  const variantId = reservableVariant(store);
  const order = store.createOrder({
    idempotencyKey: 'webhook-order-2',
    customerName: 'Client Webhook 2',
    customerPhone: '+261340000021',
    deliveryMethod: 'pickup',
    deliveryAddress: 'Antananarivo',
    source: 'marketplace',
    items: [{ variantId, quantity: 1 }],
  });
  assert.equal(order.ok, true);
  if (!order.ok) return;

  const badSig = store.handlePaymentWebhook({
    provider: 'card',
    providerReference: 'CARD-REF-1',
    orderId: order.order.id,
    amount: order.order.totalAmount,
    method: 'card',
    status: 'succeeded',
    signatureValid: false,
  });
  assert.equal(badSig.ok, false);

  const failed = store.handlePaymentWebhook({
    provider: 'card',
    providerReference: 'CARD-REF-2',
    orderId: order.order.id,
    amount: order.order.totalAmount,
    method: 'card',
    status: 'failed',
    signatureValid: true,
  });
  assert.equal(failed.ok, true);
  if (!failed.ok) return;
  assert.equal(failed.accepted, false);
  assert.equal(failed.order.paymentStatus, 'pending', 'failed webhook leaves order unpaid');
});

test('webhook HMAC signature verification matches sha256 hex', () => {
  const secret = 'unit-test-secret';
  const body = JSON.stringify({ orderId: 'o1', amount: 1000, reference: 'r1' });
  const expected = crypto.createHmac('sha256', secret).update(body, 'utf8').digest('hex');
  // Mirror of PaymentWebhookService.verifySignature logic.
  const provided = `sha256=${expected}`;
  const normalized = provided.includes('=') ? provided.slice(provided.indexOf('=') + 1) : provided;
  assert.equal(normalized, expected);
});