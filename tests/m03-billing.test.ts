import assert from 'node:assert/strict';
import test from 'node:test';
import crypto from 'node:crypto';
import { TechBoutiqueStore } from '../backend/src/infrastructure/persistence/techboutique.store.ts';
import { convertCurrency } from '../shared/types.ts';

function superadmin(store: TechBoutiqueStore) {
  const u = store.staffUsers.find((s) => s.role === 'SUPERADMIN' && s.active)!;
  const { passwordHash: _omit, ...pub } = u;
  return pub;
}

function boutiqueAdmin(store: TechBoutiqueStore) {
  const user = store.staffUsers.find((candidate) => candidate.role === 'ADMIN' && candidate.active)!;
  const { passwordHash: _omit, ...pub } = user;
  return pub;
}

function sign(secret: string, raw: string) {
  return crypto.createHmac('sha256', secret).update(raw).digest('hex');
}

// ST-M03-010: webhook signé valide + anti-rejeu + signature invalide
test('ST-M03-010: signed webhook, replay, invalid signature', () => {
  const store = new TechBoutiqueStore(':memory:');
  const sa = superadmin(store);
  const storeId = store.stores[0].id;
  const inv = store.createInvoice({ storeId, storeName: store.stores[0].name, planLabel: 'Essentiel', amount: 19000, period: '2026-11' });
  const secret = 'demo-webhook-secret';
  const raw = JSON.stringify({ eventId: 'evt-1', invoiceId: inv.id, amount: 19000 });
  const sig = sign(secret, raw);

  const bad = store.handleBillingWebhook('stripe', 'evt-1', 'deadbeef', raw, secret);
  assert.equal(bad.ok, false);

  const ok = store.handleBillingWebhook('stripe', 'evt-1', sig, raw, secret);
  assert.equal(ok.ok, true);
  assert.equal(store.getInvoice(inv.id)?.status, 'PAYEE');

  const replay = store.handleBillingWebhook('stripe', 'evt-1', sig, raw, secret);
  assert.equal(replay.ok, true);
  assert.equal((replay as { duplicate?: boolean }).duplicate, true);
});

// ST-M05-016: import personnel preview vs commit
test('ST-M05-016: personnel import preview then commit', () => {
  const store = new TechBoutiqueStore(':memory:');
  const admin = boutiqueAdmin(store);
  const rows = [
    { name: 'A', email: 'a@x.mg', role: 'CASHIER' },
    { name: 'B', email: 'bad-email', role: 'CASHIER' },
    { name: 'C', email: 'c@x.mg', role: 'MANAGER' },
  ];
  assert.equal(store.importPersonnel(superadmin(store), rows, true).ok, false);

  const preview = store.importPersonnel(admin, rows, false);
  assert.equal(preview.ok, true);
  if (!preview.ok) return;
  assert.equal(preview.valid, 2);
  assert.equal(preview.created, 0);
  assert.equal(preview.errors.length, 1);

  const commit = store.importPersonnel(admin, rows, true);
  assert.equal(commit.ok, true);
  if (!commit.ok) return;
  assert.equal(commit.created, 2);
  const exported = store.exportPersonnel();
  assert.ok(exported.length >= 2);
});

// ST-M03-022: conversion multi-devises
test('ST-M03-022: currency conversion', () => {
  assert.equal(convertCurrency(19000, 'MGA', 'MGA'), 19000);
  assert.ok(convertCurrency(19000, 'MGA', 'EUR') < 10);
  assert.ok(convertCurrency(10, 'EUR', 'MGA') > 40000);
});