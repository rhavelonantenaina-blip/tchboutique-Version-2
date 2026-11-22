import type { PaymentMethod } from '../../../../shared/types.ts';
import type { WebhookProvider } from './payment-webhook.service.ts';

export interface NormalizedWebhookPayload {
  providerReference: string;
  orderId: string;
  amount: number;
  method: PaymentMethod;
  status: 'succeeded' | 'failed';
}

/**
 * Normalize webhook payload from different payment providers into a common format.
 * Each provider has its own JSON structure and field names.
 */
export function normalizeWebhookPayload(
  provider: WebhookProvider,
  payload: Record<string, unknown>,
): NormalizedWebhookPayload | null {
  switch (provider) {
    case 'mvola':
      return normalizeMvola(payload);
    case 'orange_money':
      return normalizeOrangeMoney(payload);
    case 'airtel_money':
      return normalizeAirtelMoney(payload);
    case 'card':
      return normalizeCard(payload);
    default:
      return null;
  }
}

/**
 * MVola (Madagascar) webhook format:
 * {
 *   "transactionId": "MRV...",
 *   "orderId": "uuid",
 *   "amount": 15000,
 *   "status": "SUCCESS" | "FAILED"
 * }
 */
function normalizeMvola(payload: Record<string, unknown>): NormalizedWebhookPayload | null {
  const transactionId = String(payload.transactionId ?? payload.trans_id ?? '').trim();
  const orderId = String(payload.orderId ?? payload.order_id ?? '').trim();
  const amount = Number(payload.amount ?? payload.value ?? 0);
  const rawStatus = String(payload.status ?? 'SUCCESS').toUpperCase();

  if (!transactionId || !orderId || !Number.isFinite(amount)) return null;

  return {
    providerReference: transactionId.slice(0, 120),
    orderId: orderId.slice(0, 80),
    amount,
    method: 'mobile_money',
    status: rawStatus === 'FAILED' || rawStatus === 'FAILURE' ? 'failed' : 'succeeded',
  };
}

/**
 * Orange Money webhook format:
 * {
 *   "txId": "AB...",
 *   "order_id": "uuid",
 *   "amount": 15000,
 *   "status": "SUCCESS" | "FAILED"
 * }
 */
function normalizeOrangeMoney(payload: Record<string, unknown>): NormalizedWebhookPayload | null {
  const txId = String(payload.txId ?? payload.tx_id ?? payload.obs_code ?? '').trim();
  const orderId = String(payload.order_id ?? payload.orderId ?? '').trim();
  const amount = Number(payload.amount ?? payload.value ?? 0);
  const rawStatus = String(payload.status ?? 'SUCCESS').toUpperCase();

  if (!txId || !orderId || !Number.isFinite(amount)) return null;

  return {
    providerReference: txId.slice(0, 120),
    orderId: orderId.slice(0, 80),
    amount,
    method: 'mobile_money',
    status: rawStatus === 'FAILED' || rawStatus === 'FAILURE' ? 'failed' : 'succeeded',
  };
}

/**
 * Airtel Money webhook format:
 * {
 *   "transaction": { "id": "...", "airtel_money_id": "..." },
 *   "orderId": "uuid",
 *   "amount": 15000,
 *   "status": "SUCCESS" | "FAILED"
 * }
 */
function normalizeAirtelMoney(payload: Record<string, unknown>): NormalizedWebhookPayload | null {
  const transaction = payload.transaction as Record<string, unknown> | undefined;
  const txId = String(
    payload.transactionId ??
    payload.trans_id ??
    transaction?.id ??
    transaction?.airtel_money_id ??
    '',
  ).trim();
  const orderId = String(payload.orderId ?? payload.order_id ?? '').trim();
  const amount = Number(payload.amount ?? payload.value ?? 0);
  const rawStatus = String(payload.status ?? 'SUCCESS').toUpperCase();

  if (!txId || !orderId || !Number.isFinite(amount)) return null;

  return {
    providerReference: txId.slice(0, 120),
    orderId: orderId.slice(0, 80),
    amount,
    method: 'mobile_money',
    status: rawStatus === 'FAILED' || rawStatus === 'FAILURE' ? 'failed' : 'succeeded',
  };
}

/**
 * Card payment (generic Stripe-style or custom PSP) webhook format:
 * {
 *   "id": "evt_...",
 *   "type": "payment_intent.succeeded",
 *   "data": {
 *     "object": {
 *       "id": "pi_...",
 *       "metadata": { "orderId": "uuid" },
 *       "amount": 15000,
 *       "currency": "mga"
 *     }
 *   }
 * }
 * Or simplified format:
 * {
 *   "providerReference": "pi_...",
 *   "orderId": "uuid",
 *   "amount": 15000,
 *   "status": "succeeded"
 * }
 */
function normalizeCard(payload: Record<string, unknown>): NormalizedWebhookPayload | null {
  // Stripe-style event structure
  const data = payload.data as Record<string, unknown> | undefined;
  const obj = data?.object as Record<string, unknown> | undefined;
  const metadata = obj?.metadata as Record<string, unknown> | undefined;

  // Simplified format
  const providerRef = String(
    payload.providerReference ??
    payload.reference ??
    payload.id ??
    obj?.id ??
    '',
  ).trim();
  const orderId = String(
    payload.orderId ??
    payload.order_id ??
    metadata?.orderId ??
    metadata?.order_id ??
    '',
  ).trim();
  const amount = Number(payload.amount ?? obj?.amount ?? 0);
  const rawStatus = String(payload.status ?? payload.type ?? 'succeeded').toLowerCase();

  if (!providerRef || !orderId || !Number.isFinite(amount)) return null;

  // Check for failed status in various formats
  const failedStatuses = ['failed', 'failure', 'payment_intent.payment_failed', 'charge.failed'];
  const status: 'succeeded' | 'failed' = failedStatuses.some((s) => rawStatus.includes(s)) ? 'failed' : 'succeeded';

  return {
    providerReference: providerRef.slice(0, 120),
    orderId: orderId.slice(0, 80),
    amount,
    method: 'card',
    status,
  };
}