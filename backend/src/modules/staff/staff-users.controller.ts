import { Body, Controller, Get, Inject, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import type { AuthenticatedRequest } from '../../legacy/security/security.ts';
import { StaffAuthGuard, requireStaffPermissions } from '../auth/guards/staff.guard.ts';
import { StaffUsersService } from './staff-users.service.ts';

const UsersManageGuard = requireStaffPermissions('users.manage');

@Controller('api/v1/users')
@UseGuards(StaffAuthGuard, UsersManageGuard)
export class StaffUsersController {
  constructor(@Inject(StaffUsersService) private readonly users: StaffUsersService) {}

  @Get()
  list(@Req() request: AuthenticatedRequest) {
    return this.users.list(request);
  }

  @Post()
  async create(@Req() request: AuthenticatedRequest, @Body() body: Record<string, unknown>, @Res() response: Response): Promise<void> {
    const result = await this.users.create(request, body ?? {});
    if (!result.ok) {
      response.status('status' in result ? result.status : 403).json({ error: result.error });
      return;
    }
    response.status(201).json({ user: result.user });
  }
}
