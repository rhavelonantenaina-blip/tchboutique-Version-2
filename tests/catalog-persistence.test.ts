import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import type { PublicStaffUser } from '../shared/types.ts';
import { TechBoutiqueStore } from '../backend/src/infrastructure/persistence/techboutique.store.ts';

function superadmin(store: TechBoutiqueStore): PublicStaffUser {
  const u = store.staffUsers.find((s) => s.role === 'SUPERADMIN' && s.active)!;
  const { passwordHash: _omit, ...pub } = u;
  return pub;
}

test('enriched catalog entities persist across SQLite restarts', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-entities-'));
  const dbPath = path.join(tmpDir, 'techboutique.sqlite');

  let productId = '';
  let variantId = '';
  let storeId = '';

  try {
    const store = new TechBoutiqueStore(dbPath);
    const actor = superadmin(store);

    const created = store.createProduct(actor, {
      product: {
        storeId: store.stores[0]!.id,
        categoryId: store.categories.find((c) => c.status === 'active')!.id,
        name: 'Produit Persistance',
        sku: 'PERSIST-1',
        reference: 'REF-PERSIST-1',
        type: 'physical',
        price: 2000,
        description: 'Description',
        costPrice: 1200,
      },
      initialStock: 10,
    });
    assert.equal(created.ok, true);
    if (!created.ok) return;
    productId = created.product.id;
    variantId = created.variants[0]!.id;
    storeId = created.product.storeId;

    store.addProductMedia(actor, { productId, kind: 'image', url: 'https://x/p.png' });
    store.upsertSupplierProduct(actor, { productId, supplierName: 'Frs X', purchasePrice: 1200 });
    store.addInventoryLocation(actor, { storeId, name: 'Dépôt', code: 'DEP-1', kind: 'warehouse' });
    store.addStockLot(actor, { productId, variantId, kind: 'serial', code: 'SN-XYZ' });
    store.updateProductPrice(actor, productId, 'price', 2500, 'Ajustement');
    store.upsertPublication(actor, { productId, channel: 'web', storeId, published: true });

    store.db!.close();

    // Reload from disk.
    const reloaded = new TechBoutiqueStore(dbPath);
    assert.equal(reloaded.productMedia.length, 1, 'media persisted');
    assert.equal(reloaded.supplierProducts.length, 1, 'supplier persisted');
    assert.equal(reloaded.inventoryLocations.length, 1, 'location persisted');
    assert.equal(reloaded.stockLots.length, 1, 'lot persisted');
    assert.equal(reloaded.priceHistory.length, 1, 'price history persisted');
    assert.equal(reloaded.publications.length, 1, 'publication persisted');

    const reloadedProduct = reloaded.products.find((p) => p.id === productId)!;
    assert.ok(reloadedProduct, 'product still present');
    assert.equal(reloadedProduct.costPrice, 1200, 'cost price persisted');
    assert.equal(reloadedProduct.price, 2500, 'updated price persisted');

    reloaded.db!.close();
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
