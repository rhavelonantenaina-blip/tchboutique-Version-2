import { Module } from '@nestjs/common';
import { StoreRepository } from '../../infrastructure/persistence/store.repository.ts';
import { PosController } from './pos.controller.ts';
import { PosService } from './pos.service.ts';

@Module({
  controllers: [PosController],
  providers: [PosService, StoreRepository],
})
export class PosModule {}