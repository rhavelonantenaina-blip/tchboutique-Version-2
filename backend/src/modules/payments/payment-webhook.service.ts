import crypto from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { StoreRepository } from '../../infrastructure/persistence/store.repository.ts';
import { normalizeWebhookPayload } from './webhook-adapters.ts';

export type WebhookProvider = 'mvola' | 'orange_money' | 'airtel_money' | 'card';

function timingSafeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

@Injectable()
export class PaymentWebhookService {
  constructor(@Inject(StoreRepository) private readonly storeRepository: StoreRepository) {}

  /**
   * Verifies the HMAC signature of an incoming provider callback, then records
   * the payment. Returns a normalized result for the controller to map to HTTP.
   */
  handle(provider: WebhookProvider, rawBody: string, headers: Record<string, string | undefined>) {
    const secret = this.secretForProvider(provider);
    if (!secret) {
      return { ok: false as const, error: 'Webhook provider non configuré.', status: 503 };
    }

    const signature = this.readSignature(headers, provider);
    if (!signature || !this.verifySignature(rawBody, signature, secret, provider)) {
      return { ok: false as const, error: 'Signature webhook invalide.', status: 401 };
    }

    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(rawBody) as Record<string, unknown>;
    } catch {
      return { ok: false as const, error: 'Corps webhook illisible.', status: 400 };
    }

    const normalized = normalizeWebhookPayload(provider, payload);
    if (!normalized) {
      return { ok: false as const, error: 'Payload webhook incomplet.', status: 400 };
    }

    const result = this.storeRepository.runAtomic(() =>
      this.storeRepository.handlePaymentWebhook({
        provider,
        providerReference: normalized.providerReference,
        orderId: normalized.orderId,
        amount: normalized.amount,
        method: normalized.method,
        status: normalized.status,
        signatureValid: true,
      }),
    );
    if (!result.ok) return { ok: false as const, error: result.error, status: 400 };
    return {
      ok: true as const,
      accepted: result.accepted,
      deduplicated: result.deduplicated,
      order: result.order,
      payment: result.payment,
      status: 200,
    };
  }

  private secretForProvider(provider: WebhookProvider): string | undefined {
    const map: Record<WebhookProvider, string | undefined> = {
      mvola: process.env.MVOLA_WEBHOOK_SECRET,
      orange_money: process.env.ORANGE_MONEY_WEBHOOK_SECRET,
      airtel_money: process.env.AIRTEL_MONEY_WEBHOOK_SECRET,
      card: process.env.CARD_WEBHOOK_SECRET,
    };
    return map[provider]?.trim() || undefined;
  }

  private readSignature(headers: Record<string, string | undefined>, provider: WebhookProvider): string | undefined {
    // Provider-specific signature headers
    switch (provider) {
      case 'mvola':
        return headers['x-mvola-signature'] ?? headers['x-webhook-signature'];
      case 'orange_money':
        return headers['x-orange-signature'] ?? headers['x-webhook-signature'];
      case 'airtel_money':
        return headers['x-airtel-signature'] ?? headers['x-webhook-signature'];
      case 'card':
        return headers['stripe-signature'] ?? headers['x-webhook-signature'];
      default:
        return headers['x-webhook-signature'];
    }
  }

  private verifySignature(rawBody: string, signature: string, secret: string, provider: WebhookProvider): boolean {
    // Supports "sha256=<hex>" (Stripe-style) and bare hex HMAC.
    const provided = signature.includes('=') ? signature.slice(signature.indexOf('=') + 1) : signature;
    const expected = crypto.createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
    return timingSafeEqualString(provided.trim(), expected);
  }
}