import { Inject, Injectable } from '@nestjs/common';
import type { AuthenticatedRequest } from '../../legacy/security/security.ts';
import { StoreRepository } from '../../infrastructure/persistence/store.repository.ts';

@Injectable()
export class StaffUsersService {
  constructor(@Inject(StoreRepository) private readonly storeRepository: StoreRepository) {}

  list(request: AuthenticatedRequest) {
    return { users: this.storeRepository.listManagedStaffUsers(request.staffUser!) };
  }

  async create(request: AuthenticatedRequest, input: Record<string, unknown>) {
    const result = this.storeRepository.runAtomic(() => this.storeRepository.createManagedStaffUser(request.staffUser!, input));
    if (!result.ok) return result;
    try {
      await this.storeRepository.flushRemoteSync();
      return result;
    } catch {
      return { ok: false as const, status: 503, error: 'Création non confirmée : la base de données est indisponible.' };
    }
  }
}
