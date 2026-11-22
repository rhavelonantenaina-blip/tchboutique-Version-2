import { Inject, Injectable } from '@nestjs/common';
import type { PaymentMethod } from '../../../../shared/types.ts';
import type { AuthenticatedRequest } from '../../legacy/security/security.ts';
import { StoreRepository } from '../../infrastructure/persistence/store.repository.ts';

@Injectable()
export class PaymentSettingsService {
  constructor(@Inject(StoreRepository) private readonly storeRepository: StoreRepository) {}

  list(req: AuthenticatedRequest, storeId?: string) {
    return { destinations: this.storeRepository.listPaymentDestinations(req.staffUser!, storeId) };
  }

  upsert(
    req: AuthenticatedRequest,
    input: {
      id?: string;
      storeId?: string;
      method?: string;
      label?: string;
      accountIdentifier?: string;
      accountHolderName?: string;
      provider?: string;
      active?: boolean;
    },
  ) {
    const method: PaymentMethod =
      input?.method === 'cash' || input?.method === 'card' || input?.method === 'credit' || input?.method === 'mobile_money'
        ? input.method
        : 'mobile_money';
    const result = this.storeRepository.runAtomic(() =>
      this.storeRepository.upsertPaymentDestination(req.staffUser!, {
        id: input?.id,
        storeId: String(input?.storeId ?? ''),
        method,
        label: String(input?.label ?? ''),
        accountIdentifier: String(input?.accountIdentifier ?? ''),
        accountHolderName: input?.accountHolderName,
        provider: input?.provider,
        active: input?.active,
      }),
    );
    if (!result.ok) return { ok: false as const, error: result.error, status: 403 };
    return { ok: true as const, destination: result.destination, status: input?.id ? 200 : 201 };
  }

  deactivate(req: AuthenticatedRequest, id: string) {
    const result = this.storeRepository.runAtomic(() =>
      this.storeRepository.deactivatePaymentDestination(req.staffUser!, id),
    );
    if (!result.ok) return { ok: false as const, error: result.error, status: 403 };
    return { ok: true as const, destination: result.destination, status: 200 };
  }
}