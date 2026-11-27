import assert from 'node:assert/strict';
import test from 'node:test';
import type { PublicStaffUser, StaffRole } from '../shared/types.ts';
import { TechBoutiqueStore } from '../backend/src/infrastructure/persistence/techboutique.store.ts';

type StaffAdministrationStore = TechBoutiqueStore & {
  listManagedStaffUsers(actor: PublicStaffUser): PublicStaffUser[];
  createManagedStaffUser(
    actor: PublicStaffUser,
    input: { name: string; email: string; password: string; role: StaffRole; storeIds: string[] },
  ): { ok: true; user: PublicStaffUser } | { ok: false; error: string };
  provisionSuperadmin(input: {
    email?: unknown;
    password?: unknown;
    name?: unknown;
  }): { ok: true; user: PublicStaffUser; mode: 'created' | 'reset' } | { ok: false; error: string };
};

function publicUser(store: TechBoutiqueStore, role: StaffRole): PublicStaffUser {
  const user = store.staffUsers.find((candidate) => candidate.role === role && candidate.active);
  assert.ok(user, `seeded ${role} user required`);
  const { passwordHash: _passwordHash, ...safe } = user;
  return safe;
}

test('only a superadmin can create a boutique administrator', () => {
  const store = new TechBoutiqueStore(':memory:') as StaffAdministrationStore;
  const superadmin = publicUser(store, 'SUPERADMIN');
  const admin = publicUser(store, 'ADMIN');
  const storeId = store.stores[0]!.id;

  const denied = store.createManagedStaffUser(admin, {
    name: 'Admin interdit',
    email: 'forbidden.admin@example.mg',
    password: 'MotDePasse2026!',
    role: 'ADMIN',
    storeIds: [storeId],
  });
  assert.equal(denied.ok, false);

  const created = store.createManagedStaffUser(superadmin, {
    name: 'Nouvel administrateur',
    email: 'admin.boutique@example.mg',
    password: 'MotDePasse2026!',
    role: 'ADMIN',
    storeIds: [storeId],
  });
  assert.equal(created.ok, true);
  if (!created.ok) return;
  assert.equal(created.user.role, 'ADMIN');
  assert.equal('passwordHash' in created.user, false);
});

test('the dashboard cannot create or expose superadmin accounts', () => {
  const store = new TechBoutiqueStore(':memory:') as StaffAdministrationStore;
  const superadmin = publicUser(store, 'SUPERADMIN');
  const admin = publicUser(store, 'ADMIN');

  const forbidden = store.createManagedStaffUser(superadmin, {
    name: 'Second superadmin',
    email: 'second.superadmin@example.mg',
    password: 'MotDePasse2026!',
    role: 'SUPERADMIN',
    storeIds: store.stores.map((entry) => entry.id),
  });
  assert.equal(forbidden.ok, false);

  const adminVisibleUsers = store.listManagedStaffUsers(admin);
  assert.equal(adminVisibleUsers.some((user) => user.role === 'SUPERADMIN'), false);
});

test('the superadmin only creates ADMIN accounts, never manager or cashier', () => {
  const store = new TechBoutiqueStore(':memory:') as StaffAdministrationStore;
  const superadmin = publicUser(store, 'SUPERADMIN');
  const storeId = store.stores[0]!.id;

  const managerDenied = store.createManagedStaffUser(superadmin, {
    name: 'Manager interdit',
    email: 'manager.denied@example.mg',
    password: 'MotDePasse2026!',
    role: 'MANAGER',
    storeIds: [storeId],
  });
  assert.equal(managerDenied.ok, false);

  const cashierDenied = store.createManagedStaffUser(superadmin, {
    name: 'Caissier interdit',
    email: 'cashier.denied@example.mg',
    password: 'MotDePasse2026!',
    role: 'CASHIER',
    storeIds: [storeId],
  });
  assert.equal(cashierDenied.ok, false);

  // But the superadmin can create the boutique ADMIN.
  const adminCreated = store.createManagedStaffUser(superadmin, {
    name: 'Admin autorisé',
    email: 'admin.allowed@example.mg',
    password: 'MotDePasse2026!',
    role: 'ADMIN',
    storeIds: [storeId],
  });
  assert.equal(adminCreated.ok, true);

  // And that ADMIN can in turn create a MANAGER for its own store.
  if (!adminCreated.ok) return;
  const managerByAdmin = store.createManagedStaffUser(adminCreated.user, {
    name: 'Manager créé par admin',
    email: 'manager.byadmin@example.mg',
    password: 'MotDePasse2026!',
    role: 'MANAGER',
    storeIds: [storeId],
  });
  assert.equal(managerByAdmin.ok, true);
});

test('production requires explicit superadmin bootstrap credentials on an empty database', () => {
  const saved = {
    nodeEnv: process.env.NODE_ENV,
    email: process.env.BOOTSTRAP_SUPERADMIN_EMAIL,
    password: process.env.BOOTSTRAP_SUPERADMIN_PASSWORD,
    name: process.env.BOOTSTRAP_SUPERADMIN_NAME,
  };
  try {
    process.env.NODE_ENV = 'production';
    delete process.env.BOOTSTRAP_SUPERADMIN_EMAIL;
    delete process.env.BOOTSTRAP_SUPERADMIN_PASSWORD;
    delete process.env.BOOTSTRAP_SUPERADMIN_NAME;
    assert.throws(() => new TechBoutiqueStore(':memory:'), /BOOTSTRAP_SUPERADMIN/);
  } finally {
    if (saved.nodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = saved.nodeEnv;
    if (saved.email === undefined) delete process.env.BOOTSTRAP_SUPERADMIN_EMAIL;
    else process.env.BOOTSTRAP_SUPERADMIN_EMAIL = saved.email;
    if (saved.password === undefined) delete process.env.BOOTSTRAP_SUPERADMIN_PASSWORD;
    else process.env.BOOTSTRAP_SUPERADMIN_PASSWORD = saved.password;
    if (saved.name === undefined) delete process.env.BOOTSTRAP_SUPERADMIN_NAME;
    else process.env.BOOTSTRAP_SUPERADMIN_NAME = saved.name;
  }
});

test('provisionSuperadmin creates a single superadmin and never exposes the password hash', () => {
  const store = new TechBoutiqueStore(':memory:') as StaffAdministrationStore;
  // The dev seed already has a SUPERADMIN; provisioning should reset it, not duplicate.
  const result = store.provisionSuperadmin({
    email: 'owner.provision@example.mg',
    password: 'ProvisionSecret2026!',
    name: 'Owner Provision',
  });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.mode, 'reset');
  assert.equal(result.user.email, 'owner.provision@example.mg');
  assert.equal(result.user.role, 'SUPERADMIN');
  assert.equal('passwordHash' in result.user, false);

  const superadmins = store.staffUsers.filter((u) => u.role === 'SUPERADMIN');
  assert.equal(superadmins.length, 1, 'only one superadmin must exist after provisioning');
});

test('provisionSuperadmin rejects a weak or short password', () => {
  const store = new TechBoutiqueStore(':memory:') as StaffAdministrationStore;
  // Passes the generic 8-char strength check but is shorter than the 12-char superadmin minimum.
  const tooShort = store.provisionSuperadmin({ email: 'owner@example.mg', password: 'abc12345' });
  assert.equal(tooShort.ok, false);
  if (tooShort.ok) return;
  assert.match(tooShort.error, /12 caractères/);

  const weak = store.provisionSuperadmin({ email: 'owner@example.mg', password: 'onlyletterslongenough' });
  assert.equal(weak.ok, false);
});
