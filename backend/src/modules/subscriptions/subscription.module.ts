import { Module } from '@nestjs/common';
import { StoreRepository } from '../../infrastructure/persistence/store.repository.ts';
import { SubscriptionController } from './subscription.controller.ts';
import { SubscriptionService } from './subscription.service.ts';

@Module({
  controllers: [SubscriptionController],
  providers: [SubscriptionService, StoreRepository],
})
export class SubscriptionModule {}