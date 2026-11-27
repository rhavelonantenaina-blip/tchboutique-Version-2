import assert from 'node:assert/strict';
import test from 'node:test';
import type { PublicStaffUser } from '../shared/types.ts';
import { TechBoutiqueStore } from '../backend/src/infrastructure/persistence/techboutique.store.ts';

function superadmin(store: TechBoutiqueStore): PublicStaffUser {
  const u = store.staffUsers.find((s) => s.role === 'SUPERADMIN' && s.active)!;
  const { passwordHash: _omit, ...pub } = u;
  return pub;
}

test('transfer requires a distinct, authorized target store', () => {
  const store = new TechBoutiqueStore(':memory:');
  const actor = superadmin(store);

  // Create a physical product with stock in the first store.
  const storeId = store.stores[0]!.id;
  const created = store.createProduct(actor, {
    product: {
      storeId,
      categoryId: store.categories[0]!.id,
      name: 'Produit Transfert',
      sku: 'TRF-001',
      reference: 'REF-TRF-001',
      type: 'physical',
      price: 1000,
    },
    initialStock: 20,
  });
  assert.equal(created.ok, true);
  if (!created.ok) return;
  const variantId = created.variants[0]!.id;
  const sourceStock = store.stock.find((s) => s.variantId === variantId)!;
  const startAvailable = sourceStock.available;

  // Missing target store → rejected.
  const noTarget = store.recordStockMovement(actor, {
    variantId,
    type: 'transfer',
    quantity: 5,
    reference: 'TRF-A',
    note: '',
  });
  assert.equal(noTarget.ok, false);
  if (!noTarget.ok) assert.match(noTarget.error, /destination/);

  // Same store as source → rejected.
  const sameStore = store.recordStockMovement(actor, {
    variantId,
    type: 'transfer',
    quantity: 5,
    reference: 'TRF-A',
    note: '',
    targetStoreId: storeId,
  });
  assert.equal(sameStore.ok, false);

  // Source stock unchanged after failed attempts.
  assert.equal(store.stock.find((s) => s.variantId === variantId)!.available, startAvailable);
});

test('transfer creates two linked movements and moves stock to destination', () => {
  const store = new TechBoutiqueStore(':memory:');
  const actor = superadmin(store);

  const sourceStoreId = store.stores[0]!.id;
  const targetStoreId = store.stores[1]!.id;
  const created = store.createProduct(actor, {
    product: {
      storeId: sourceStoreId,
      categoryId: store.categories[0]!.id,
      name: 'Produit Transfert 2',
      sku: 'TRF-002',
      reference: 'REF-TRF-002',
      type: 'physical',
      price: 1000,
    },
    initialStock: 20,
  });
  assert.equal(created.ok, true);
  if (!created.ok) return;
  const variantId = created.variants[0]!.id;

  const sourceBefore = store.stock.find((s) => s.variantId === variantId && s.storeId === sourceStoreId)!.available;
  const result = store.recordStockMovement(actor, {
    variantId,
    type: 'transfer',
    quantity: 8,
    reference: 'TRF-900',
    note: 'Reapprovisionnement',
    targetStoreId,
  });
  assert.equal(result.ok, true);
  if (!result.ok) return;

  // Two linked movements returned.
  assert.ok(result.transferMovements);
  assert.equal(result.transferMovements!.length, 2);
  const [out, inbound] = result.transferMovements!;
  assert.equal(out.storeId, sourceStoreId);
  assert.equal(inbound.storeId, targetStoreId);
  assert.equal(out.transferGroupId, inbound.transferGroupId, 'both legs share a transfer group');
  assert.equal(out.transferFromStoreId, sourceStoreId);

  // Source debited, destination credited.
  const sourceAfter = store.stock.find((s) => s.variantId === variantId && s.storeId === sourceStoreId)!.available;
  const destAfter = store.stock.find((s) => s.variantId === variantId && s.storeId === targetStoreId)!.available;
  assert.equal(sourceAfter, sourceBefore - 8);
  assert.equal(destAfter, 8);
});

test('transfer rejects insufficient stock atomically', () => {
  const store = new TechBoutiqueStore(':memory:');
  const actor = superadmin(store);
  const sourceStoreId = store.stores[0]!.id;
  const targetStoreId = store.stores[1]!.id;

  const created = store.createProduct(actor, {
    product: {
      storeId: sourceStoreId,
      categoryId: store.categories[0]!.id,
      name: 'Produit Transfert 3',
      sku: 'TRF-003',
      reference: 'REF-TRF-003',
      type: 'physical',
      price: 1000,
    },
    initialStock: 3,
  });
  assert.equal(created.ok, true);
  if (!created.ok) return;
  const variantId = created.variants[0]!.id;

  const result = store.recordStockMovement(actor, {
    variantId,
    type: 'transfer',
    quantity: 10,
    reference: 'TRF-ERR',
    note: '',
    targetStoreId,
  });
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.match(result.error, /insuffisant/i);

  // Destination stock must not have been created.
  assert.equal(store.stock.some((s) => s.variantId === variantId && s.storeId === targetStoreId), false);
});