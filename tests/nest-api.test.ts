import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import { createNestApplication } from '../backend/src/main.ts';

test('NestJS serves the frontend, catalog, and legacy API boundaries', async () => {
  const application = await createNestApplication({ serveFrontend: true });
  try {
    await application.listen(0, '127.0.0.1');
    const address = application.getHttpServer().address() as AddressInfo;
    const frontend = await fetch(`http://127.0.0.1:${address.port}/`);
    assert.equal(frontend.status, 200);
    assert.match(await frontend.text(), /TechBoutique/);

    const response = await fetch(`http://127.0.0.1:${address.port}/api/v1/health`);
    const health = (await response.json()) as { ok: boolean; service: string; products: number };

    assert.equal(response.status, 200);
    assert.equal(health.ok, true);
    assert.equal(health.service, 'techboutique-nest-api');
    assert.equal(health.products, 140);

    const snapshotResponse = await fetch(`http://127.0.0.1:${address.port}/api/v1/public/snapshot`);
    const snapshot = (await snapshotResponse.json()) as {
      variants: Array<{ id: string }>;
      stock: Array<{ variantId: string; available: number }>;
    };
    const reservable = snapshot.stock.find((stock) => stock.available > 0)!;
    const reservation = await fetch(`http://127.0.0.1:${address.port}/api/v1/public/cart/reserve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cartSessionKey: 'nest-checkout-test', items: [{ variantId: reservable.variantId, quantity: 1 }] }),
    });
    assert.equal(reservation.status, 200);

    const orderResponse = await fetch(`http://127.0.0.1:${address.port}/api/v1/public/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        idempotencyKey: 'nest-checkout-order-1',
        cartSessionKey: 'nest-checkout-test',
        customerName: 'Client Nest',
        customerPhone: '+261340000001',
        deliveryMethod: 'delivery',
        deliveryAddress: 'Antananarivo',
        items: [{ variantId: reservable.variantId, quantity: 1 }],
      }),
    });
    assert.equal(orderResponse.status, 201);
    const createdOrder = (await orderResponse.json()) as { order: { id: string; totalAmount: number } };

    // Payment confirmation via public endpoint is disabled; payments must go through
    // signed webhooks or cash-on-delivery (set at order creation time).
    const publicPaymentAttempt = await fetch(`http://127.0.0.1:${address.port}/api/v1/public/payments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderId: createdOrder.order.id, amount: createdOrder.order.totalAmount }),
    });
    assert.equal(publicPaymentAttempt.status, 404, 'Public payment endpoint must be disabled');

    const legacyLogin = await fetch(`http://127.0.0.1:${address.port}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'caissier@techboutique.mg', password: 'Caissier2026!' }),
    });
    assert.equal(legacyLogin.status, 200);
    const login = (await legacyLogin.json()) as { token: string; user: { email: string } };
    assert.equal(login.user.email, 'caissier@techboutique.mg');

    const currentUser = await fetch(`http://127.0.0.1:${address.port}/api/v1/auth/me`, {
      headers: { Authorization: `Bearer ${login.token}` },
    });
    assert.equal(currentUser.status, 200);

    const logout = await fetch(`http://127.0.0.1:${address.port}/api/v1/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${login.token}` },
    });
    assert.equal(logout.status, 200);

    const revokedSession = await fetch(`http://127.0.0.1:${address.port}/api/v1/auth/me`, {
      headers: { Authorization: `Bearer ${login.token}` },
    });
    assert.equal(revokedSession.status, 401);
  } finally {
    await application.close();
  }
});

test('NestJS preserves raw webhook bytes and throttles public checkout writes', async () => {
  const previousSecret = process.env.MVOLA_WEBHOOK_SECRET;
  process.env.MVOLA_WEBHOOK_SECRET = 'test-webhook-secret';
  const application = await createNestApplication();
  try {
    await application.listen(0, '127.0.0.1');
    const address = application.getHttpServer().address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${address.port}`;

    const rawPayload = '{\n  "transactionId": "raw-body-proof",\n  "orderId": "missing-order",\n  "amount": 1,\n  "status": "SUCCESS"\n}';
    const signature = crypto.createHmac('sha256', process.env.MVOLA_WEBHOOK_SECRET).update(rawPayload, 'utf8').digest('hex');
    const webhook = await fetch(`${baseUrl}/api/v1/webhooks/payments/mvola`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Mvola-Signature': `sha256=${signature}`,
      },
      body: rawPayload,
    });
    assert.equal(webhook.status, 400, 'a valid raw signature reaches business validation instead of failing at HMAC');

    let lastStatus = 0;
    for (let requestNumber = 0; requestNumber < 41; requestNumber += 1) {
      const response = await fetch(`${baseUrl}/api/v1/public/cart/reserve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cartSessionKey: `rate-limit-${requestNumber}`, items: [] }),
      });
      lastStatus = response.status;
    }
    assert.equal(lastStatus, 429);
  } finally {
    await application.close();
    if (previousSecret === undefined) delete process.env.MVOLA_WEBHOOK_SECRET;
    else process.env.MVOLA_WEBHOOK_SECRET = previousSecret;
  }
});
