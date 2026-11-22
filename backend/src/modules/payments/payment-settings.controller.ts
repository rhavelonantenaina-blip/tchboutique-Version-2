import { Body, Controller, Delete, Get, Inject, Param, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import type { AuthenticatedRequest } from '../../legacy/security/security.ts';
import { StaffAuthGuard, requireStaffPermissions } from '../auth/guards/staff.guard.ts';
import { PaymentSettingsService } from './payment-settings.service.ts';

const PaymentSettingsGuard = requireStaffPermissions('settings.edit');

@Controller('api/v1/payment-destinations')
@UseGuards(StaffAuthGuard, PaymentSettingsGuard)
export class PaymentSettingsController {
  constructor(@Inject(PaymentSettingsService) private readonly settings: PaymentSettingsService) {}

  @Get()
  list(@Req() request: AuthenticatedRequest, @Query('storeId') storeId?: string) {
    return this.settings.list(request, storeId);
  }

  @Post()
  upsert(
    @Req() request: AuthenticatedRequest,
    @Body() body: {
      id?: string;
      storeId?: string;
      method?: string;
      label?: string;
      accountIdentifier?: string;
      accountHolderName?: string;
      provider?: string;
      active?: boolean;
    },
    @Res() response: Response,
  ): void {
    const result = this.settings.upsert(request, body ?? {});
    if (!result.ok) {
      response.status(result.status).json({ error: result.error });
      return;
    }
    response.status(result.status).json({ destination: result.destination });
  }

  @Delete(':id')
  deactivate(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
    @Res() response: Response,
  ): void {
    const result = this.settings.deactivate(request, id);
    if (!result.ok) {
      response.status(result.status).json({ error: result.error });
      return;
    }
    response.status(result.status).json({ destination: result.destination });
  }
}