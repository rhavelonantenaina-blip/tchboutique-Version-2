import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeCarrierStatus } from '../shared/carrier-adapters.ts';
import { TechBoutiqueStore } from '../backend/src/infrastructure/persistence/techboutique.store.ts';

function readyShipment(store: TechBoutiqueStore) {
  const actor = store.getPublicUserById('usr-admin-technova')!;
  const order = store.orders.find((candidate) => candidate.id === 'ord-seed-1000')!;
  assert.equal(store.updateOrderStatus(actor, order.id, 'preparing').ok, true);
  assert.equal(store.updateOrderStatus(actor, order.id, 'ready').ok, true);
  return { actor, order, shipment: order.shipments!.find((candidate) => candidate.storeId === 'store-technova')! };
}

test('surfaces SLA breaches and requires an auditable proof before delivery completion', () => {
  const store = new TechBoutiqueStore(':memory:');
  const { actor, shipment } = readyShipment(store);
  shipment.expectedDeliveryAt = '2026-01-01T10:00:00.000Z';

  const alerts = store.listShipmentSlaAlerts(actor, new Date('2026-01-01T11:00:00.000Z'));
  assert.equal(alerts.some((alert) => alert.shipmentId === shipment.id && alert.state === 'breached'), true);

  assert.equal(store.updateShipmentStatus(actor, shipment.id, 'handed_to_carrier').ok, true);
  assert.equal(store.updateShipmentStatus(actor, shipment.id, 'in_transit').ok, true);
  assert.equal(store.updateShipmentStatus(actor, shipment.id, 'delivered').ok, false);
  const delivered = store.updateShipmentStatus(actor, shipment.id, 'delivered', {
    proof: { type: 'signature', reference: 'Signature client reçue' },
  });
  assert.equal(delivered.ok, true);
  assert.equal(delivered.shipment.deliveryProof?.type, 'signature');
});

test('normalizes carrier updates without coupling the workflow to a provider', () => {
  assert.equal(normalizeCarrierStatus('manual', 'out_for_delivery'), 'in_transit');
  assert.equal(normalizeCarrierStatus('manual', 'delivered'), 'delivered');
  assert.equal(normalizeCarrierStatus('manual', 'unexpected'), null);
});

test('requires receipt of a shipment-linked return before refunding it', () => {
  const store = new TechBoutiqueStore(':memory:');
  const { actor, order, shipment } = readyShipment(store);
  order.paymentStatus = 'paid';
  store.returnRequests.push({
    id: 'ret-shipment-linked', orderId: order.id, orderNumber: order.orderNumber,
    itemSummary: 'Produit test', reason: 'Retour à contrôler', status: 'requested', shipmentId: shipment.id, createdAt: new Date().toISOString(),
  });
  assert.equal(store.decideReturnRequest(actor, 'ret-shipment-linked', 'approved', 'Retour accepté').ok, true);
  assert.equal(store.refundReturnRequest(actor, 'ret-shipment-linked', 'Colis non reçu').ok, false);
  assert.equal(store.markReturnShipmentReceived(actor, 'ret-shipment-linked').ok, true);
  assert.equal(store.refundReturnRequest(actor, 'ret-shipment-linked', 'Colis reçu').ok, true);
});
