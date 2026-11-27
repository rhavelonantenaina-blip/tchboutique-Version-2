import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import { createNestApplication } from '../backend/src/main.ts';

async function login(application: any, email: string, password: string): Promise<string> {
  const address = (application.getHttpServer().address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${address}`;
  const res = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const body = (await res.json()) as { token?: string; error?: string };
  assert.equal(res.status, 200, `login ${email}: ${JSON.stringify(body)}`);
  return body.token!;
}

async function request(
  application: any,
  token: string,
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  const address = (application.getHttpServer().address() as AddressInfo).port;
  return fetch(`http://127.0.0.1:${address}${path}`, {
    ...init,
    headers: { ...(init.headers ?? {}), Authorization: `Bearer ${token}` },
  });
}

test('subscriptions HTTP: superadmin lists & updates; admin forbidden', async () => {
  const application = await createNestApplication();
  try {
    await application.listen(0, '127.0.0.1');
    const saToken = await login(application, 'superadmin@techboutique.mg', 'SuperAdmin2026!');
    const adminToken = await login(application, 'admin.technova@techboutique.mg', 'AdminNova2026!');

    // ADMIN cannot list subscriptions.
    const adminList = await request(application, adminToken, '/api/v1/subscriptions');
    assert.equal(adminList.status, 403, 'admin list must be forbidden');

    // SUPERADMIN lists (>= 6 seeded stores).
    const saList = await request(application, saToken, '/api/v1/subscriptions');
    assert.equal(saList.status, 200);
    const listBody = (await saList.json()) as { subscriptions: Array<{ id: string; storeId: string; plan: string }> };
    assert.ok(listBody.subscriptions.length >= 6, 'seeded subscriptions present');

    // SUPERADMIN updates an existing subscription (tariff + renewal).
    const target = listBody.subscriptions[0];
    const updRes = await request(application, saToken, '/api/v1/subscriptions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: target.id,
        storeId: target.storeId,
        plan: target.plan,
        monthlyFee: 99000,
        status: 'active',
        renewalDate: '2027-06-30',
        billingNote: 'Paiement MVola - 99 000 Ar/mois',
      }),
    });
    assert.equal(updRes.status, 200);
    const updBody = (await updRes.json()) as { subscription: { monthlyFee: number; renewalDate: string; billingNote?: string } };
    assert.equal(updBody.subscription.monthlyFee, 99000);
    assert.equal(updBody.subscription.renewalDate, '2027-06-30');
    assert.equal(updBody.subscription.billingNote, 'Paiement MVola - 99 000 Ar/mois');

    // ADMIN cannot upsert.
    const updForbidden = await request(application, adminToken, '/api/v1/subscriptions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        storeId: listBody.subscriptions[0].storeId,
        plan: 'pro',
        monthlyFee: 150000,
        status: 'active',
        renewalDate: '2027-01-01',
      }),
    });
    assert.equal(updForbidden.status, 403, 'admin upsert must be forbidden');
  } finally {
    await application.close();
  }
});

test('payment destinations HTTP: admin configures own store, forbidden for others', async () => {
  const application = await createNestApplication();
  try {
    await application.listen(0, '127.0.0.1');
    const adminToken = await login(application, 'admin.technova@techboutique.mg', 'AdminNova2026!');
    const modastaToken = await login(application, 'admin.modastyle@techboutique.mg', 'AdminModa2026!');

    // Admin creates a destination for a store they manage (store-technova).
    const createRes = await request(application, adminToken, '/api/v1/payment-destinations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        storeId: 'store-technova',
        method: 'mobile_money',
        label: 'MVola TechNova',
        accountIdentifier: '+261340000001',
        accountHolderName: 'TechNova SARL',
      }),
    });
    assert.equal(createRes.status, 201, 'create own store destination');
    const createBody = (await createRes.json()) as { destination: { id: string; active: boolean; storeId: string } };
    assert.equal(createBody.destination.storeId, 'store-technova');
    assert.equal(createBody.destination.active, true);

    // Same admin cannot create for a store they don't manage (store-modastyle).
    const forbidden = await request(application, adminToken, '/api/v1/payment-destinations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        storeId: 'store-modastyle',
        method: 'card',
        label: 'Carte ModaStyle',
        accountIdentifier: 'PSP-123',
      }),
    });
    assert.equal(forbidden.status, 403, 'create other store destination forbidden');

    // List own store destinations includes the created one.
    const listRes = await request(application, adminToken, '/api/v1/payment-destinations?storeId=store-technova');
    assert.equal(listRes.status, 200);
    const listBody = (await listRes.json()) as { destinations: Array<{ id: string }> };
    assert.ok(listBody.destinations.some((d) => d.id === createBody.destination.id));

    // Other admin (modastyle) does not see technova destinations.
    const otherList = await request(application, modastaToken, '/api/v1/payment-destinations?storeId=store-technova');
    assert.equal(otherList.status, 200);
    const otherBody = (await otherList.json()) as { destinations: Array<{ id: string; storeId: string }> };
    assert.ok(!otherBody.destinations.some((d) => d.id === createBody.destination.id));

    // Deactivate the created destination.
    const deactRes = await request(application, adminToken, `/api/v1/payment-destinations/${createBody.destination.id}`, {
      method: 'DELETE',
    });
    assert.equal(deactRes.status, 200);
    const deactBody = (await deactRes.json()) as { destination: { active: boolean } };
    assert.equal(deactBody.destination.active, false);
  } finally {
    await application.close();
  }
});
