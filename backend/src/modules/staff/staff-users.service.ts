import { Inject, Injectable } from '@nestjs/common';
import type { AuthenticatedRequest } from '../../legacy/security/security.ts';
import { StoreRepository } from '../../infrastructure/persistence/store.repository.ts';

@Injectable()
export class StaffUsersService {
  constructor(@Inject(StoreRepository) private readonly storeRepository: StoreRepository) {}

  list(request: AuthenticatedRequest) {
    return { users: this.storeRepository.listManagedStaffUsers(request.staffUser!) };
  }

  create(request: AuthenticatedRequest, input: Record<string, unknown>) {
    return this.storeRepository.runAtomic(() => this.storeRepository.createManagedStaffUser(request.staffUser!, input));
  }
}
