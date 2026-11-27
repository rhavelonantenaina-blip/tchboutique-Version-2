import { Controller, Post, Body, UseGuards, Req, BadRequestException } from '@nestjs/common';
import { B2bPricingService } from './pricing.service.ts';
import { ResolvePriceDto } from './dto/resolve-price.dto.ts';
import { ResolvePriceResponse } from './dto/resolve-price.dto.ts';
import { StaffAuthGuard } from '../auth/guards/staff.guard.ts';
import { requireStaffPermissions } from '../auth/guards/staff.guard.ts';
import type { Permission } from '../../../../shared/types.ts';
import type { PublicStaffUser } from '../../../../shared/types.ts';
import type { AuthenticatedRequest } from '../../legacy/security/security.ts';

/**
 * Contrôleur de pricing B2B.
 *
 * Routes protégées par :
 *  - StaffAuthGuard (authentification session + CSRF)
 *  - requireStaffPermissions('product.price.read')
 */
@Controller('api/v1/b2b/pricing')
export class B2bPricingController {
  constructor(private readonly pricingService: B2bPricingService) {}

  @Post('resolve')
  @UseGuards(StaffAuthGuard)
  @UseGuards(requireStaffPermissions('product.price.read' as Permission))
  async resolve(
    @Body() dto: ResolvePriceDto,
    @Req() req: AuthenticatedRequest & { staffUser: PublicStaffUser }
  ): Promise<ResolvePriceResponse> {
    const actor = {
      userId: req.staffUser.id,
      role: req.staffUser.role,
      storeId: req.staffUser.storeIds?.[0] ?? undefined,
    };

    try {
      return await this.pricingService.resolveCustomerPrice(dto, actor);
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      throw error;
    }
  }
}