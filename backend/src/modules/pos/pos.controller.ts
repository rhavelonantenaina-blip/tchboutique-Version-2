import { Body, Controller, Get, Inject, Param, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import type { AuthenticatedRequest } from '../../legacy/security/security.ts';
import { StaffAuthGuard, requireStaffPermissions } from '../auth/guards/staff.guard.ts';
import { PosService } from './pos.service.ts';

const PosSellGuard = requireStaffPermissions('pos.sell');

@Controller('api/v1/pos')
@UseGuards(StaffAuthGuard, PosSellGuard)
export class PosController {
  constructor(@Inject(PosService) private readonly posService: PosService) {}

  @Get('sessions')
  listSessions(@Req() request: AuthenticatedRequest) {
    return this.posService.listSessions(request);
  }

  @Post('sessions')
  openSession(
    @Req() request: AuthenticatedRequest,
    @Body() body: { storeId?: string; openingFloat?: number },
    @Res() response: Response,
  ): void {
    const result = this.posService.openSession(request, body ?? {});
    if (!result.ok) {
      response.status(result.status).json({ error: result.error });
      return;
    }
    response.status(result.status).json({ session: result.session });
  }

  @Post('sessions/:id/close')
  closeSession(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { closingFloat?: number },
    @Res() response: Response,
  ): void {
    const result = this.posService.closeSession(request, id, body?.closingFloat);
    if (!result.ok) {
      response.status(result.status).json({ error: result.error });
      return;
    }
    response.status(result.status).json({ session: result.session });
  }

  @Post('sales')
  recordSale(
    @Req() request: AuthenticatedRequest,
    @Body() body: {
      sessionId?: string;
      idempotencyKey?: string;
      paymentMethod?: string;
      customerId?: string;
      customerName?: string;
      customerPhone?: string;
      items?: Array<{ variantId?: string; quantity?: number }>;
    },
    @Res() response: Response,
  ): void {
    const result = this.posService.recordSale(request, body ?? {});
    if (!result.ok) {
      response.status(result.status).json({ error: result.error });
      return;
    }
    response.status(result.status).json(result.result);
  }
}