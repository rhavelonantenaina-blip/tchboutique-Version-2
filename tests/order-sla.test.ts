import assert from 'node:assert/strict';
import test from 'node:test';
import { getOrderSla } from '../shared/order-operations.ts';
import type { Order, Store } from '../shared/types.ts';

const store = { id: 'store-1', name: 'Boutique', city: 'Antananarivo' } as Store;
const baseOrder = (status: Order['status']): Order => ({
  id: 'ord-1', orderNumber: 'CMD-1', idempotencyKey: 'idem', customerId: 'customer', customerName: 'Client', customerPhone: '000',
  deliveryMethod: 'delivery', deliveryAddress: 'Analakely, Antananarivo', items: [],
  storeAllocations: [{ storeId: store.id, storeName: store.name, subtotal: 0, status, itemsCount: 0 }],
  totalAmount: 0, paymentStatus: 'paid', status, source: 'marketplace', createdAt: '2026-12-03T08:00:00.000Z',
});

test('SLA confirms in one hour then prepares in two hours from confirmation', () => {
  const now = new Date('2026-12-03T09:30:00.000Z');
  assert.equal(getOrderSla(baseOrder('pending'), [store], now).state, 'breached');
  const confirmed = { ...baseOrder('confirmed'), operationalTimestamps: { confirmedAt: '2026-12-03T09:00:00.000Z' } };
  assert.equal(getOrderSla(confirmed, [store], now).remainingMinutes, 90);
});

test('SLA uses one hour locally and twenty-four hours outside the store region after dispatch', () => {
  const now = new Date('2026-12-03T10:30:00.000Z');
  const local = { ...baseOrder('ready'), operationalTimestamps: { readyAt: '2026-12-03T10:00:00.000Z' } };
  const remote = { ...local, deliveryAddress: 'Toamasina, Atsinanana' };
  assert.equal(getOrderSla(local, [store], now).targetMinutes, 60);
  assert.equal(getOrderSla(remote, [store], now).targetMinutes, 24 * 60);
});
