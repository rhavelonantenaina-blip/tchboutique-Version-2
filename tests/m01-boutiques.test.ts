import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import type { AddressInfo } from 'node:net';
import { TechBoutiqueStore } from '../backend/src/infrastructure/persistence/techboutique.store.ts';
import { createApiApp } from '../backend/src/legacy/api/legacy-api.router.ts';

function superadmin(store: TechBoutiqueStore) {
  const u = store.staffUsers.find((s) => s.role === 'SUPERADMIN' && s.active)!;
  const { passwordHash: _omit, ...pub } = u;
  return pub;
}

// ST-M01-013: création valide → BROUILLON
test('ST-M01-013: create boutique BROUILLON', () => {
  const store = new TechBoutiqueStore(':memory:');
  const sa = superadmin(store);
  const res = store.createBoutique(sa, { name: 'Boutique Test', code: 'BTQ-TEST-1' });
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.equal(res.store.lifecycle, 'BROUILLON');
});

// ST-M01-015: code dupliqué refusé
test('ST-M01-015: duplicate code rejected', () => {
  const store = new TechBoutiqueStore(':memory:');
  const sa = superadmin(store);
  store.createBoutique(sa, { name: 'A', code: 'DUP-1' });
  const res = store.createBoutique(sa, { name: 'B', code: 'DUP-1' });
  assert.equal(res.ok, false);
});

test('ST-M01: superadmin can create boutique and edit its public about details', async () => {
  const server = http.createServer(createApiApp());
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;

  try {
    const login = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'superadmin@techboutique.mg', password: 'SuperAdmin2026!' }),
    });
    assert.equal(login.status, 200);
    const { token } = await login.json() as { token: string };
    const auth = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

    const create = await fetch(`${baseUrl}/platform/boutiques`, {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({ name: 'Boutique API', code: `API-${Date.now()}`, city: 'Antananarivo' }),
    });
    assert.equal(create.status, 201);
    const { boutique } = await create.json() as { boutique: { id: string } };

    const update = await fetch(`${baseUrl}/platform/boutiques/${boutique.id}`, {
      method: 'PATCH',
      headers: auth,
      body: JSON.stringify({
        description: 'Boutique de démonstration éditoriale.',
        specialty: 'Équipement informatique',
        phone: '+261 34 00 00 00',
        openingHours: 'Lun-Sam, 9h-18h',
      }),
    });
    assert.equal(update.status, 200);
    const updated = await update.json() as { boutique: { description: string; specialty: string; phone: string; openingHours: string } };
    assert.equal(updated.boutique.description, 'Boutique de démonstration éditoriale.');
    assert.equal(updated.boutique.specialty, 'Équipement informatique');
    assert.equal(updated.boutique.phone, '+261 34 00 00 00');
    assert.equal(updated.boutique.openingHours, 'Lun-Sam, 9h-18h');

    const superadminEmployeeAttempt = await fetch(`${baseUrl}/users`, {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({
        name: 'Employé refusé',
        email: `superadmin-employee-${Date.now()}@example.mg`,
        password: 'MotDePasse2026!',
        role: 'CASHIER',
      }),
    });
    assert.equal(superadminEmployeeAttempt.status, 403);

    const adminLogin = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin.technova@techboutique.mg', password: 'AdminNova2026!' }),
    });
    assert.equal(adminLogin.status, 200);
    const { token: adminToken } = await adminLogin.json() as { token: string };
    const adminAuth = { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' };
    const employeeCreate = await fetch(`${baseUrl}/users`, {
      method: 'POST',
      headers: adminAuth,
      body: JSON.stringify({
        name: 'Employé autorisé',
        email: `admin-employee-${Date.now()}@example.mg`,
        password: 'MotDePasse2026!',
        role: 'CASHIER',
      }),
    });
    assert.equal(employeeCreate.status, 201);
    const { user: employee } = await employeeCreate.json() as { user: { id: string } };

    const employeePromotion = await fetch(`${baseUrl}/users/${employee.id}`, {
      method: 'PATCH',
      headers: adminAuth,
      body: JSON.stringify({ role: 'ADMIN' }),
    });
    assert.equal(employeePromotion.status, 403);

    const adminEditOtherStore = await fetch(`${baseUrl}/users/usr-admin-modastyle`, {
      method: 'PATCH',
      headers: adminAuth,
      body: JSON.stringify({ active: false }),
    });
    assert.equal(adminEditOtherStore.status, 403);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

test('only superadmin can create or update boutique details', () => {
  const store = new TechBoutiqueStore(':memory:');
  const sa = superadmin(store);
  const adminUser = store.staffUsers.find((user) => user.role === 'ADMIN' && user.active)!;
  const { passwordHash: _omit, ...admin } = adminUser;
  assert.equal(store.createBoutique(admin, { name: 'Création interdite', code: 'ABOUT-FORBIDDEN' }).ok, false);
  const boutique = store.createBoutique(sa, { name: 'Fiche protégée', code: 'ABOUT-LOCKED' });
  assert.equal(boutique.ok, true);
  if (!boutique.ok) return;

  const result = store.updateBoutique(admin, boutique.store.id, { description: 'Modification non autorisée.' });
  assert.equal(result.ok, false);
});

// ST-M01-055: motif obligatoire pour transition
test('ST-M01-055: transition requires motif', () => {
  const store = new TechBoutiqueStore(':memory:');
  const sa = superadmin(store);
  const b = store.createBoutique(sa, { name: 'M', code: 'MOTIF-1' });
  if (!b.ok) return;
  const res = store.transitionBoutique(sa, b.store.id, 'activate', '');
  assert.equal(res.ok, false);
});

// ST-M01-036/038: activation puis suspension
test('ST-M01-036/038: activate then suspend', () => {
  const store = new TechBoutiqueStore(':memory:');
  const sa = superadmin(store);
  const b = store.createBoutique(sa, { name: 'C', code: 'LIFE-1' });
  if (!b.ok) return;
  const act = store.transitionBoutique(sa, b.store.id, 'activate', 'Prête');
  assert.equal(act.ok, true);
  assert.equal(act.ok && act.store.lifecycle, 'ACTIVE');
  const susp = store.transitionBoutique(sa, b.store.id, 'suspend', 'Impayé');
  assert.equal(susp.ok, true);
  assert.equal(susp.ok && susp.store.lifecycle, 'SUSPENDUE');
});

// ST-M01-044: ACTIVE → ARCHIVEE directe refusée
test('ST-M01-044: direct ACTIVE→ARCHIVEE refused', () => {
  const store = new TechBoutiqueStore(':memory:');
  const sa = superadmin(store);
  const b = store.createBoutique(sa, { name: 'D', code: 'ARC-1' });
  if (!b.ok) return;
  store.transitionBoutique(sa, b.store.id, 'activate', 'ok');
  const res = store.transitionBoutique(sa, b.store.id, 'archive', 'clôture');
  assert.equal(res.ok, false);
});

// ST-M01-023: invitation Admin → membership INVITED + token
test('ST-M01-023: admin invitation creates membership', () => {
  const store = new TechBoutiqueStore(':memory:');
  const sa = superadmin(store);
  const b = store.createBoutique(sa, { name: 'E', code: 'INV-1' });
  if (!b.ok) return;
  const inv = store.inviteBoutiqueAdmin(sa, b.store.id, { name: 'Admin E', email: 'admin.e@example.com' });
  assert.equal(inv.ok, true);
  if (!inv.ok) return;
  assert.ok(inv.invitationToken.length > 0);
  const mem = store.memberships.find((m) => m.userId === inv.userId);
  assert.equal(mem?.status, 'INVITED');
});