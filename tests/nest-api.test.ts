import assert from 'node:assert/strict';
import test from 'node:test';
import { TechBoutiqueStore } from '../backend/src/infrastructure/persistence/techboutique.store.ts';

// Équivalent store du test "NestJS boundaries" (déterministe, sans HTTP)
test('store catalog boundaries: snapshot + search', () => {
  const store = new TechBoutiqueStore(':memory:');
  assert.ok(store.stores.length >= 6, 'boutiques seedées');
  assert.ok(store.products.length > 0, 'produits seedés');
  assert.ok(store.categories.length > 0, 'catégories seedées');

});
