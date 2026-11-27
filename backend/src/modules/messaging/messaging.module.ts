import { Module } from '@nestjs/common';
import { StoreRepository } from '../../infrastructure/persistence/store.repository.ts';
import { MessagingController } from './messaging.controller.ts';
import { MessagingService } from './messaging.service.ts';

@Module({
  controllers: [MessagingController],
  providers: [MessagingService, StoreRepository],
})
export class MessagingModule {}