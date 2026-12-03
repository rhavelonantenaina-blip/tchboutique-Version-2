import assert from 'node:assert/strict';
import test from 'node:test';
import { TechBoutiqueStore } from '../backend/src/infrastructure/persistence/techboutique.store.ts';

test('creates one immutable-event shipment per store when an order is ready for dispatch', () => {
  const store = new TechBoutiqueStore(':memory:');
  const actor = store.getPublicUserById('usr-admin-technova')!;
  const order = store.orders.find((candidate) => candidate.id === 'ord-seed-1000')!;
  order.deliveryAddress = 'Analakely, Antananarivo';

  const zones = store.setDeliveryZones(actor, 'store-technova', [
    { id: 'tana-local', name: 'Antananarivo', city: 'Antananarivo', serviceMinutes: 60, active: true },
    { id: 'regions', name: 'Régions', region: 'Madagascar', serviceMinutes: 1440, active: true, fallback: true },
  ]);
  assert.equal(zones.ok, true);
  assert.equal(store.updateOrderStatus(actor, order.id, 'preparing').ok, true);
  assert.equal(store.updateOrderStatus(actor, order.id, 'ready').ok, true);

  assert.equal(order.shipments?.length, order.storeAllocations.length);
  const shipment = order.shipments!.find((candidate) => candidate.storeId === 'store-technova')!;
  assert.equal(shipment.status, 'ready_for_dispatch');
  assert.equal(shipment.zoneId, 'tana-local');
  assert.equal(shipment.events.length, 1);

  const handedOff = store.updateShipmentStatus(actor, shipment.id, 'handed_to_carrier', { carrierName: 'Transport local' });
  assert.equal(handedOff.ok, true);
  assert.equal(handedOff.shipment.events.length, 2);
  assert.equal(handedOff.shipment.events[0]!.status, 'ready_for_dispatch');
  assert.equal(handedOff.shipment.events[1]!.status, 'handed_to_carrier');
  assert.equal(order.status, 'ready', 'shipment status does not overwrite fulfillment status');
});

test('rejects shipment updates outside the operator store scope and illegal transport jumps', () => {
  const store = new TechBoutiqueStore(':memory:');
  const owner = store.getPublicUserById('usr-admin-technova')!;
  const outsider = store.getPublicUserById('usr-admin-modastyle')!;
  const order = store.orders.find((candidate) => candidate.id === 'ord-seed-1000')!;
  assert.equal(store.updateOrderStatus(owner, order.id, 'preparing').ok, true);
  assert.equal(store.updateOrderStatus(owner, order.id, 'ready').ok, true);
  const shipment = order.shipments![0]!;

  assert.equal(store.updateShipmentStatus(outsider, shipment.id, 'handed_to_carrier').ok, false);
  assert.equal(store.updateShipmentStatus(owner, shipment.id, 'delivered').ok, false);
});
