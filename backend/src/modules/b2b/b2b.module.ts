import { Module } from '@nestjs/common';
import { StoreRepository } from '../../infrastructure/persistence/store.repository.ts';
import { B2bPricingService } from './pricing.service.ts';
import { B2bPricingController } from './pricing.controller.ts';
import { B2bApprovalService } from './approval.service.ts';
import { B2bApprovalController } from './approval.controller.ts';

@Module({
  controllers: [B2bPricingController, B2bApprovalController],
  providers: [B2bPricingService, B2bApprovalService, StoreRepository],
  exports: [B2bPricingService, B2bApprovalService],
})
export class B2bModule {}