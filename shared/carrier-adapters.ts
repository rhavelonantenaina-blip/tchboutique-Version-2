import type { ShipmentStatus } from './types.ts';

/**
 * Contrat minimal pour brancher un transporteur sans lui coupler le domaine
 * commande. Les connecteurs HTTP/webhook viendront implémenter ce mapping.
 */
export type CarrierKey = 'manual' | 'local_partner';

const MANUAL_STATUS_MAP: Record<string, ShipmentStatus> = {
  ready: 'ready_for_dispatch',
  handed_to_carrier: 'handed_to_carrier',
  accepted: 'handed_to_carrier',
  in_transit: 'in_transit',
  out_for_delivery: 'in_transit',
  delivered: 'delivered',
  delivery_failed: 'delivery_failed',
  cancelled: 'cancelled',
};

export function normalizeCarrierStatus(carrier: CarrierKey, providerStatus: string): ShipmentStatus | null {
  if (carrier !== 'manual' && carrier !== 'local_partner') return null;
  return MANUAL_STATUS_MAP[providerStatus.trim().toLowerCase()] ?? null;
}
