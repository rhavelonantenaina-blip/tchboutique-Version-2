import { Module } from '@nestjs/common';
import { StoreRepository } from '../../infrastructure/persistence/store.repository.ts';
import { PaymentWebhookController } from './payment-webhook.controller.ts';
import { PaymentWebhookService } from './payment-webhook.service.ts';
import { PaymentSettingsController } from './payment-settings.controller.ts';
import { PaymentSettingsService } from './payment-settings.service.ts';

@Module({
  controllers: [PaymentWebhookController, PaymentSettingsController],
  providers: [PaymentWebhookService, PaymentSettingsService, StoreRepository],
})
export class PaymentWebhookModule {}