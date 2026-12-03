import type { Order, Store } from './types.ts';

export type OrderSlaStage = 'confirmation' | 'preparation' | 'expedition' | 'complete';
export type OrderSlaState = 'on_track' | 'at_risk' | 'breached' | 'not_applicable';

export interface OrderSla {
  stage: OrderSlaStage;
  state: OrderSlaState;
  startedAt?: string;
  deadlineAt?: string;
  remainingMinutes?: number;
  targetMinutes?: number;
  remote?: boolean;
}

const MINUTE = 60_000;

function normalized(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('fr-FR');
}

function isLocalDelivery(order: Order, stores: Store[]): boolean {
  if (order.deliveryMethod !== 'delivery') return true;
  const address = normalized(order.deliveryAddress);
  return order.storeAllocations.some((allocation) => {
    const city = stores.find((store) => store.id === allocation.storeId)?.city;
    return Boolean(city && address.includes(normalized(city)));
  });
}

function activeSla(stage: OrderSlaStage, startedAt: string, targetMinutes: number, now: Date, remote?: boolean): OrderSla {
  const start = new Date(startedAt).getTime();
  if (!Number.isFinite(start)) return { stage, state: 'not_applicable' };
  const remainingMinutes = Math.floor((start + targetMinutes * MINUTE - now.getTime()) / MINUTE);
  const state: OrderSlaState = remainingMinutes < 0
    ? 'breached'
    : remainingMinutes <= Math.ceil(targetMinutes * 0.25)
      ? 'at_risk'
      : 'on_track';
  return {
    stage,
    state,
    startedAt,
    deadlineAt: new Date(start + targetMinutes * MINUTE).toISOString(),
    remainingMinutes,
    targetMinutes,
    remote,
  };
}

/**
 * Politique opérationnelle: confirmation sous 1 h, préparation sous 2 h après
 * confirmation, puis expédition/livraison sous 1 h dans la ville de la boutique
 * ou sous 24 h hors région.
 */
export function getOrderSla(order: Order, stores: Store[], now = new Date()): OrderSla {
  if (order.status === 'completed' || order.status === 'cancelled' || order.status === 'refunded') {
    return { stage: 'complete', state: 'not_applicable' };
  }
  if (order.status === 'pending') {
    return activeSla('confirmation', order.createdAt, 60, now);
  }
  if (order.status === 'confirmed' || order.status === 'preparing') {
    return activeSla('preparation', order.operationalTimestamps?.confirmedAt ?? order.createdAt, 120, now);
  }

  const local = isLocalDelivery(order, stores);
  return activeSla(
    'expedition',
    order.operationalTimestamps?.readyAt ?? order.operationalTimestamps?.preparingAt ?? order.createdAt,
    local ? 60 : 24 * 60,
    now,
    !local,
  );
}
