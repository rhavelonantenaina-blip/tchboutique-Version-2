import assert from 'node:assert/strict';
import test from 'node:test';
import { TechBoutiqueStore } from '../backend/src/infrastructure/persistence/techboutique.store.ts';

test('operations staff can approve then refund an owned return request exactly once', () => {
  const store = new TechBoutiqueStore(':memory:');
  const actor = store.getPublicUserById('usr-admin-technova')!;
  const order = store.orders.find((candidate) => candidate.storeAllocations.some((allocation) => allocation.storeId === 'store-technova'))!;
  order.paymentStatus = 'paid';
  store.returnRequests.push({
    id: 'ret-operations-1', clientId: 'cli-1', orderId: order.id, orderNumber: order.orderNumber,
    itemSummary: 'Produit de test', reason: 'Produit non conforme', status: 'requested', createdAt: new Date().toISOString(),
  });

  assert.equal(store.listReturnRequests(actor).length, 1);
  assert.equal(store.decideReturnRequest(actor, 'ret-operations-1', 'approved', 'Retour validé').ok, true);
  const refunded = store.refundReturnRequest(actor, 'ret-operations-1', 'Avoir client');
  assert.equal(refunded.ok, true);
  assert.equal(store.returnRequests[0]!.status, 'refunded');
  assert.equal(store.orders.find((candidate) => candidate.id === order.id)!.paymentStatus, 'refunded');
  assert.equal(store.refundReturnRequest(actor, 'ret-operations-1', 'Une seconde fois').ok, false);
});

test('an unrelated store cannot view or decide another store return', () => {
  const store = new TechBoutiqueStore(':memory:');
  const owner = store.getPublicUserById('usr-admin-technova')!;
  const outsider = store.getPublicUserById('usr-admin-modastyle')!;
  const order = store.orders.find((candidate) => candidate.storeAllocations.some((allocation) => allocation.storeId === 'store-technova'))!;
  order.storeAllocations = order.storeAllocations.filter((allocation) => allocation.storeId === 'store-technova');
  store.returnRequests.push({ id: 'ret-operations-2', orderId: order.id, orderNumber: order.orderNumber, itemSummary: 'Produit', reason: 'Défectueux', status: 'requested', createdAt: new Date().toISOString() });

  assert.equal(store.listReturnRequests(owner).length, 1);
  assert.equal(store.listReturnRequests(outsider).length, 0);
  assert.equal(store.decideReturnRequest(outsider, 'ret-operations-2', 'rejected', 'Non autorisé').ok, false);
});

test('order operations require a linear fulfillment transition and allow cancellation before completion', () => {
  const store = new TechBoutiqueStore(':memory:');
  const actor = store.getPublicUserById('usr-superadmin')!;
  const order = store.orders.find((candidate) => candidate.id === 'ord-seed-1000')!;
  assert.equal(order.status, 'confirmed');

  assert.equal(store.updateOrderStatus(actor, order.id, 'completed').ok, false, 'cannot skip preparation and dispatch');
  assert.equal(store.updateOrderStatus(actor, order.id, 'preparing').ok, true);
  assert.equal(store.updateOrderStatus(actor, order.id, 'confirmed').ok, false, 'cannot move backwards');
  assert.equal(store.updateOrderStatus(actor, order.id, 'ready').ok, true);
  assert.equal(store.updateOrderStatus(actor, order.id, 'cancelled').ok, true, 'may cancel before delivery completion');
  assert.equal(store.updateOrderStatus(actor, order.id, 'preparing').ok, false, 'terminal cancellation cannot be reopened');
});
