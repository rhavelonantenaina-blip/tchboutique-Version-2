import { Inject, Injectable } from '@nestjs/common';
import type { AuthenticatedRequest } from '../../legacy/security/security.ts';
import { StoreRepository } from '../../infrastructure/persistence/store.repository.ts';

@Injectable()
export class SubscriptionService {
  constructor(@Inject(StoreRepository) private readonly storeRepository: StoreRepository) {}

  list(req: AuthenticatedRequest) {
    return { subscriptions: this.storeRepository.listSubscriptions(req.staffUser!) };
  }

  upsert(
    req: AuthenticatedRequest,
    input: {
      id?: string;
      storeId?: string;
      plan?: string;
      monthlyFee?: number;
      status?: string;
      renewalDate?: string;
      billingNote?: string;
    },
  ) {
    const plan = input?.plan === 'starter' || input?.plan === 'pro' || input?.plan === 'enterprise' ? input.plan : 'starter';
    const status =
      input?.status === 'past_due' || input?.status === 'suspended' || input?.status === 'active' ? input.status : 'active';
    const result = this.storeRepository.runAtomic(() =>
      this.storeRepository.upsertSubscription(req.staffUser!, {
        id: input?.id,
        storeId: String(input?.storeId ?? ''),
        plan,
        monthlyFee: input?.monthlyFee,
        status,
        renewalDate: String(input?.renewalDate ?? ''),
        billingNote: input?.billingNote,
      }),
    );
    if (!result.ok) return { ok: false as const, error: result.error, status: 403 };
    return { ok: true as const, subscription: result.subscription, status: input?.id ? 200 : 201 };
  }
}