import assert from 'node:assert/strict';
import test from 'node:test';
import { TechBoutiqueStore } from '../backend/src/infrastructure/persistence/techboutique.store.ts';

function staff(store: TechBoutiqueStore, role: string) {
  const u = store.staffUsers.find((s) => s.role === role && s.active)!;
  const { passwordHash: _omit, ...pub } = u;
  return pub;
}

// ST-MEDIA-001: admin upload + client download gated by payment
test('ST-MEDIA-001: upload admin and download requires verified payment', async () => {
  const store = new TechBoutiqueStore(':memory:');
  const admin = staff(store, 'ADMIN');
  const storeId = admin.storeIds[0];
  const client = store.clientAccounts[0];

  const up = await store.addMediaAsset(admin, {
    storeId,
    productId: 'prod-secure-x',
    type: 'PDF',
    title: 'Guide',
    fileName: 'guide.pdf',
    mimeType: 'application/pdf',
    contentBase64: Buffer.from('%PDF-1.4 hello').toString('base64'),
    requiresPayment: true,
  });
  assert.equal(up.ok, true);
  if (!up.ok) return;

  // Pas de commande payée couvrant ce produit → refus (402)
  const denied = store.getMediaForDownload(client.id, up.asset.id);
  assert.equal(denied.ok, false);
  assert.equal((denied as { status?: number }).status, 402);

  // Commande payée contenant le produit → autorisé
  store.orders.push({
    id: 'o-1',
    customerId: client.customerId,
    paymentStatus: 'paid',
    storeAllocations: [] as never,
    items: [{ productId: 'prod-secure-x' }] as never,
  } as never);
  const ok = store.getMediaForDownload(client.id, up.asset.id);
  assert.equal(ok.ok, true);
});

// ST-MEDIA-002: list omits private content
test('ST-MEDIA-002: list does not expose file content', async () => {
  const store = new TechBoutiqueStore(':memory:');
  const admin = staff(store, 'ADMIN');
  await store.addMediaAsset(admin, { storeId: admin.storeIds[0], type: 'PDF', title: 'V', fileName: 'v.pdf', mimeType: 'application/pdf', contentBase64: Buffer.from('%PDF-1.4 x').toString('base64') });
  const list = store.listMediaAssets();
  assert.ok(list.length >= 1);
  assert.equal((list[0] as unknown as { contentBase64?: string }).contentBase64, undefined);
});