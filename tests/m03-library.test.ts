import assert from 'node:assert/strict';
import test from 'node:test';
import { TechBoutiqueStore } from '../backend/src/infrastructure/persistence/techboutique.store.ts';

function superadmin(store: TechBoutiqueStore) {
  const u = store.staffUsers.find((s) => s.role === 'SUPERADMIN' && s.active)!;
  const { passwordHash: _omit, ...pub } = u;
  return pub;
}

// BIB-01/02: entitlement après paiement confirmé + download gated
test('BIB-01: digital entitlement after confirmed payment + download gate', () => {
  const store = new TechBoutiqueStore(':memory:');
  const sa = superadmin(store);
  const client = store.clientAccounts[0];
  const p = store.products[0];
  (p as unknown as { type: string }).type = 'digital';

  const c = store.confirmCheckout({ clientId: client.customerId, customerName: client.name, customerPhone: '', items: [{ storeId: p.storeId, productId: p.id, quantity: 1 }] });
  assert.equal(c.ok, true);
  if (!c.ok) return;
  const order = c.orders[0];

  // Pas d'entitlement avant paiement
  assert.equal(store.listClientLibrary(client.customerId).length, 0);

  const att = store.createPaymentAttempt(client.customerId, order.id, 'mvola');
  assert.equal(att.ok, true);
  if (!att.ok) return;
  store.declarePayment(client.customerId, att.attempt.id, 'MV-1');
  store.reviewPayment(sa, att.attempt.id, true, 'ok');

  const lib = store.listClientLibrary(client.customerId);
  assert.equal(lib.length, 1);

  // Asset + download
  const asset = store.addDigitalAsset(sa, { boutiqueId: p.storeId, productId: p.id, title: 'Guide', type: 'PDF', fileName: 'g.pdf', mimeType: 'application/pdf', contentBase64: Buffer.from('%PDF-1.4 x').toString('base64') });
  assert.equal(asset.ok, true);
  if (!asset.ok) return;
  const dl = store.downloadDigitalAsset(client.customerId, asset.asset.id);
  assert.equal(dl.ok, true);

  // Un autre client ne peut pas télécharger
  const other = store.clientAccounts[1] ?? store.clientAccounts[0];
  const denied = store.downloadDigitalAsset(other.id === client.id ? 'ghost' : other.id, asset.asset.id);
  assert.equal(denied.ok, false);
});