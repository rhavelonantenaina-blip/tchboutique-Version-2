import { Injectable } from '@nestjs/common';
import type { PublicStaffUser, StaffSessionRecord, StaffUser } from '../../../../shared/types.ts';
import { dbStore } from './techboutique.store.ts';

/**
 * Infrastructure boundary for the current durable store implementation.
 * Feature services depend on this class instead of a process-global variable.
 */
@Injectable()
export class StoreRepository {
  get snapshot() {
    return dbStore.getPublicSnapshot();
  }

  get databaseMode(): string {
    return dbStore.databaseMode;
  }

  trackSearch(query: string, resultsCount: number): void {
    dbStore.trackSearchEvent(query, resultsCount);
  }

  findActiveStaffByEmail(email: string): StaffUser | null {
    return dbStore.staffUsers.find((user) => user.email.toLowerCase() === email && user.active) ?? null;
  }

  createStaffSession(user: StaffUser, deviceLabel: string, ipAddress: string): StaffSessionRecord {
    return dbStore.createStaffSession(user, deviceLabel, ipAddress);
  }

  getPublicStaffUser(id: string): PublicStaffUser | null {
    return dbStore.getPublicUserById(id);
  }

  resolveStaffSession(userId: string, sessionId?: string): boolean {
    return dbStore.resolveStaffSession(userId, sessionId);
  }

  revokeStaffSession(sessionId?: string): void {
    dbStore.revokeStaffSession(sessionId);
  }

  listManagedStaffUsers(actor: Parameters<typeof dbStore.listManagedStaffUsers>[0]) {
    return dbStore.listManagedStaffUsers(actor);
  }

  createManagedStaffUser(actor: Parameters<typeof dbStore.createManagedStaffUser>[0], input: Parameters<typeof dbStore.createManagedStaffUser>[1]) {
    return dbStore.createManagedStaffUser(actor, input);
  }

  reserveCartStock(cartSessionKey: string, items: { variantId: string; quantity: number }[]) {
    return dbStore.reserveCartStock(cartSessionKey, items);
  }

  confirmPayment(input: Parameters<typeof dbStore.confirmPayment>[0]) {
    return dbStore.confirmPayment(input);
  }

  createOrder(input: Parameters<typeof dbStore.createOrder>[0]) {
    return dbStore.createOrder(input);
  }

  resolveClientSession(clientId: string, sessionId?: string) {
    return dbStore.resolveClientSession(clientId, sessionId);
  }

  listPosSessions(actor: Parameters<typeof dbStore.listPosSessions>[0]) {
    return dbStore.listPosSessions(actor);
  }

  openPosSession(actor: Parameters<typeof dbStore.openPosSession>[0], input: Parameters<typeof dbStore.openPosSession>[1]) {
    return dbStore.openPosSession(actor, input);
  }

  closePosSession(actor: Parameters<typeof dbStore.closePosSession>[0], sessionId: string, closingFloat?: number) {
    return dbStore.closePosSession(actor, sessionId, closingFloat);
  }

  recordPosSale(actor: Parameters<typeof dbStore.recordPosSale>[0], input: Parameters<typeof dbStore.recordPosSale>[1]) {
    return dbStore.recordPosSale(actor, input);
  }

  refundOrder(actor: Parameters<typeof dbStore.refundOrder>[0], orderId: string, reason: string) {
    return dbStore.refundOrder(actor, orderId, reason);
  }

  handlePaymentWebhook(input: Parameters<typeof dbStore.handlePaymentWebhook>[0]) {
    return dbStore.handlePaymentWebhook(input);
  }

  /**
   * Runs a mutating operation atomically: snapshots the working store, runs the
   * operation, and restores the snapshot if it throws (rollback semantics).
   * Use for critical write paths (order, payment, POS, refund, stock).
   */
  runAtomic<T>(fn: () => T): T {
    return dbStore.runAtomic(fn);
  }

  listPaymentDestinations(actor: Parameters<typeof dbStore.listPaymentDestinations>[0], storeId?: string) {
    return dbStore.listPaymentDestinations(actor, storeId);
  }

  upsertPaymentDestination(actor: Parameters<typeof dbStore.upsertPaymentDestination>[0], input: Parameters<typeof dbStore.upsertPaymentDestination>[1]) {
    return dbStore.upsertPaymentDestination(actor, input);
  }

  deactivatePaymentDestination(actor: Parameters<typeof dbStore.deactivatePaymentDestination>[0], id: string) {
    return dbStore.deactivatePaymentDestination(actor, id);
  }

  listSubscriptions(actor: Parameters<typeof dbStore.listSubscriptions>[0]) {
    return dbStore.listSubscriptions(actor);
  }

  upsertSubscription(actor: Parameters<typeof dbStore.upsertSubscription>[0], input: Parameters<typeof dbStore.upsertSubscription>[1]) {
    return dbStore.upsertSubscription(actor, input);
  }
}
