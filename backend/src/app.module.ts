import { Module, MiddlewareConsumer, NestModule } from '@nestjs/common';
import { AuthModule } from './modules/auth/auth.module.ts';
import { CatalogModule } from './modules/catalog/catalog.module.ts';
import { CheckoutModule } from './modules/checkout/checkout.module.ts';
import { PosModule } from './modules/pos/pos.module.ts';
import { PaymentWebhookModule } from './modules/payments/payment-webhook.module.ts';
import { SubscriptionModule } from './modules/subscriptions/subscription.module.ts';
import { StaffUsersModule } from './modules/staff/staff-users.module.ts';
import { MessagingModule } from './modules/messaging/messaging.module.ts';
import { LegacyApiModule } from './modules/legacy/legacy-api.module.ts';
import { PublicRateLimitMiddleware } from './middleware/public-rate-limit.middleware.ts';

@Module({
  imports: [AuthModule, CatalogModule, CheckoutModule, PosModule, PaymentWebhookModule, SubscriptionModule, StaffUsersModule, MessagingModule, LegacyApiModule],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(PublicRateLimitMiddleware).forRoutes(
      'api/v1/public/{*path}',
      'api/v1/webhooks/{*path}',
    );
  }
}
