import { Module } from '@nestjs/common';
import { StoreRepository } from '../../infrastructure/persistence/store.repository.ts';
import { StaffUsersController } from './staff-users.controller.ts';
import { StaffUsersService } from './staff-users.service.ts';

@Module({
  controllers: [StaffUsersController],
  providers: [StaffUsersService, StoreRepository],
})
export class StaffUsersModule {}
