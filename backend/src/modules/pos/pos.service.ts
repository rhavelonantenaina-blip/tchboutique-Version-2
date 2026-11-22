import { Inject, Injectable } from '@nestjs/common';
import type { PaymentMethod } from '../../../../shared/types.ts';
import { StoreRepository } from '../../infrastructure/persistence/store.repository.ts';
import type { AuthenticatedRequest } from '../../legacy/security/security.ts';

@Injectable()
export class PosService {
  constructor(@Inject(StoreRepository) private readonly storeRepository: StoreRepository) {}

  listSessions(req: AuthenticatedRequest) {
    return { sessions: this.storeRepository.listPosSessions(req.staffUser!) };
  }

  openSession(req: AuthenticatedRequest, input: { storeId?: string; openingFloat?: number }) {
    const result = this.storeRepository.runAtomic(() =>
      this.storeRepository.openPosSession(req.staffUser!, {
        storeId: input?.storeId,
        openingFloat: input?.openingFloat,
      }),
    );
    if (!result.ok) return { ok: false as const, error: result.error, status: 409 };
    return { ok: true as const, session: result.session, status: 201 };
  }

  closeSession(req: AuthenticatedRequest, sessionId: string, closingFloat?: number) {
    const result = this.storeRepository.runAtomic(() =>
      this.storeRepository.closePosSession(req.staffUser!, sessionId, closingFloat),
    );
    if (!result.ok) return { ok: false as const, error: result.error, status: 409 };
    return { ok: true as const, session: result.session, status: 200 };
  }

  recordSale(
    req: AuthenticatedRequest,
    input: {
      sessionId?: string;
      idempotencyKey?: string;
      paymentMethod?: string;
      customerId?: string;
      customerName?: string;
      customerPhone?: string;
      items?: Array<{ variantId?: string; quantity?: number }>;
    },
  ) {
    const paymentMethod: PaymentMethod =
      input?.paymentMethod === 'cash' ||
      input?.paymentMethod === 'card' ||
      input?.paymentMethod === 'credit' ||
      input?.paymentMethod === 'mobile_money'
        ? input.paymentMethod
        : 'cash';
    const result = this.storeRepository.runAtomic(() =>
      this.storeRepository.recordPosSale(req.staffUser!, {
        sessionId: String(input?.sessionId ?? ''),
        idempotencyKey: String(input?.idempotencyKey ?? ''),
        paymentMethod,
        customerId: input?.customerId,
        customerName: input?.customerName,
        customerPhone: input?.customerPhone,
        items: Array.isArray(input?.items)
          ? input.items.map((i) => ({ variantId: String(i?.variantId ?? ''), quantity: Number(i?.quantity ?? 0) }))
          : [],
      }),
    );
    if (!result.ok) return { ok: false as const, error: result.error, status: 400 };
    return { ok: true as const, result, status: result.deduplicated ? 200 : 201 };
  }

  refundOrder(req: AuthenticatedRequest, orderId: string, reason: string) {
    const result = this.storeRepository.runAtomic(() =>
      this.storeRepository.refundOrder(req.staffUser!, orderId, reason),
    );
    if (!result.ok) return { ok: false as const, error: result.error, status: 400 };
    return { ok: true as const, order: result.order, status: 200 };
  }
}