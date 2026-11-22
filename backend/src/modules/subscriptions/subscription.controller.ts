import { Body, Controller, Get, Inject, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import type { AuthenticatedRequest } from '../../legacy/security/security.ts';
import { StaffAuthGuard, requireStaffPermissions } from '../auth/guards/staff.guard.ts';
import { SubscriptionService } from './subscription.service.ts';

const SubscriptionGuard = requireStaffPermissions('subscriptions.manage');

@Controller('api/v1/subscriptions')
@UseGuards(StaffAuthGuard, SubscriptionGuard)
export class SubscriptionController {
  constructor(@Inject(SubscriptionService) private readonly subscriptions: SubscriptionService) {}

  @Get()
  list(@Req() request: AuthenticatedRequest) {
    return this.subscriptions.list(request);
  }

  @Post()
  upsert(
    @Req() request: AuthenticatedRequest,
    @Body() body: {
      id?: string;
      storeId?: string;
      plan?: string;
      monthlyFee?: number;
      status?: string;
      renewalDate?: string;
      billingNote?: string;
    },
    @Res() response: Response,
  ): void {
    const result = this.subscriptions.upsert(request, body ?? {});
    if (!result.ok) {
      response.status(result.status).json({ error: result.error });
      return;
    }
    response.status(result.status).json({ subscription: result.subscription });
  }
}