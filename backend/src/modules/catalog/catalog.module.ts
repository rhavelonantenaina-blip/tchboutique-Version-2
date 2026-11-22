import { Module } from '@nestjs/common';
import { StoreRepository } from '../../infrastructure/persistence/store.repository.ts';
import { CatalogController } from './catalog.controller.ts';
import { CatalogService } from './catalog.service.ts';

@Module({
  controllers: [CatalogController],
  providers: [CatalogService, StoreRepository],
})
export class CatalogModule {}
