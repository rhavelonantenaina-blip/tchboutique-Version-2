import { Module } from '@nestjs/common';
import { StoreRepository } from '../../infrastructure/persistence/store.repository.ts';
import { CheckoutController } from './checkout.controller.ts';
import { CheckoutService } from './checkout.service.ts';

@Module({
  controllers: [CheckoutController],
  providers: [CheckoutService, StoreRepository],
})
export class CheckoutModule {}
