import * as webpush from 'web-push';
import type { PushSubscription } from '../../../../shared/types.ts';
import type { StoreRepository } from '../../infrastructure/persistence/store.repository.ts';

const VAPID_SUBJECT = 'mailto:push@techboutique.mg';

let vapidKeys: { publicKey: string; privateKey: string } | null = null;

function ensureVapidKeys(): { publicKey: string; privateKey: string } {
  if (vapidKeys) return vapidKeys;
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (publicKey && privateKey) {
    vapidKeys = { publicKey, privateKey };
  } else {
    vapidKeys = webpush.generateVAPIDKeys();
    // eslint-disable-next-line no-console
    console.warn(
      '[Push] VAPID keys generated at startup. Set VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY env vars for production stability.',
    );
  }
  return vapidKeys;
}

export function getVapidPublicKey(): string {
  return ensureVapidKeys().publicKey;
}

export interface PushResult {
  endpoint: string;
  ok: boolean;
  status?: number;
  error?: string;
}

/**
 * Envoie une notification push à toutes les souscriptions d'un membre du staff.
 * Les souscriptions expirées (410 Gone / 404) sont nettoyées automatiquement.
 */
export async function sendPushToUser(
  storeRepository: Pick<StoreRepository, 'getPushSubscriptionsForUser' | 'removePushSubscriptionByEndpoint'>,
  staffUserId: string,
  payload: { title: string; body: string; url?: string; icon?: string },
): Promise<PushResult[]> {
  const keys = ensureVapidKeys();
  const subs = storeRepository.getPushSubscriptionsForUser(staffUserId);
  const results: PushResult[] = [];
  const toRemove: string[] = [];

  for (const sub of subs) {
    try {
      const details = webpush.generateRequestDetails(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        JSON.stringify(payload),
        { vapidDetails: { subject: VAPID_SUBJECT, publicKey: keys.publicKey, privateKey: keys.privateKey } },
      );
      const res = await fetch(details.endpoint, {
        method: 'POST',
        headers: details.headers,
        body: details.body,
      });
      results.push({ endpoint: sub.endpoint, ok: res.ok, status: res.status });
      if (res.status === 410 || res.status === 404) {
        toRemove.push(sub.endpoint);
      }
    } catch (err) {
      results.push({ endpoint: sub.endpoint, ok: false, error: String(err) });
    }
  }

  // Nettoie les souscriptions expirées.
  for (const endpoint of toRemove) {
    try {
      storeRepository.removePushSubscriptionByEndpoint(endpoint);
    } catch {
      // Ignore cleanup errors.
    }
  }

  return results;
}
