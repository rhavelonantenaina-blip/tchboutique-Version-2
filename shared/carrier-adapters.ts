import type { ShipmentStatus } from './types.ts';

/**
 * Contrat minimal pour brancher un transporteur sans lui coupler le domaine
 * commande. Les connecteurs HTTP/webhook viendront implémenter ce mapping.
 */
export type CarrierKey = 'manual' | 'local_partner' | 'mada_connect';

export interface MadaConnectConfig {
  baseUrl: string;
  apiToken: string;
}

export function resolveMadaConnectConfig(env: Record<string, string | undefined> = process.env): MadaConnectConfig | null {
  const baseUrl = env.TB_MADACONNECT_API_URL?.trim().replace(/\/$/, '');
  const apiToken = env.TB_MADACONNECT_API_TOKEN?.trim();
  if (!baseUrl || !apiToken) return null;
  try {
    if (new URL(baseUrl).protocol !== 'https:') return null;
  } catch {
    return null;
  }
  return { baseUrl, apiToken };
}

export function buildMadaConnectShipmentPayload(input: {
  trackingNumber: string;
  externalReference: string;
  recipientName: string;
  recipientPhone: string;
  destination: string;
}) {
  return {
    reference: input.trackingNumber,
    merchant_reference: input.externalReference,
    recipient: { name: input.recipientName, phone: input.recipientPhone, address: input.destination },
  };
}

const MANUAL_STATUS_MAP: Record<string, ShipmentStatus> = {
  ready: 'ready_for_dispatch',
  handed_to_carrier: 'handed_to_carrier',
  picked_up: 'handed_to_carrier',
  accepted: 'handed_to_carrier',
  in_transit: 'in_transit',
  out_for_delivery: 'in_transit',
  delivered: 'delivered',
  delivery_failed: 'delivery_failed',
  cancelled: 'cancelled',
};

export function normalizeCarrierStatus(carrier: CarrierKey, providerStatus: string): ShipmentStatus | null {
  if (carrier !== 'manual' && carrier !== 'local_partner' && carrier !== 'mada_connect') return null;
  return MANUAL_STATUS_MAP[providerStatus.trim().toLowerCase()] ?? null;
}
