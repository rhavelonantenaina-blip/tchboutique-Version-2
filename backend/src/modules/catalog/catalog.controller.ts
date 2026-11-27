import { Controller, Get, Inject, Query, UseGuards } from '@nestjs/common';
import { CatalogQueryDto } from './dto/catalog-query.dto.ts';
import { CatalogService } from './catalog.service.ts';
import { StaffAuthGuard } from '../auth/guards/staff.guard.ts';
import { requireStaffPermissions } from '../auth/guards/staff.guard.ts';
import type { Permission } from '../../../../shared/types.ts';

@Controller('api/v1')
export class CatalogController {
  constructor(@Inject(CatalogService) private readonly catalogService: CatalogService) {}

  @Get('health')
  getHealth() {
    return this.catalogService.getHealth();
  }

  @Get('public/snapshot')
  getSnapshot() {
    return this.catalogService.getSnapshot();
  }

  @Get('public/catalog')
  getCatalog(@Query() query: CatalogQueryDto) {
    return this.catalogService.search(query);
  }

  // --- Routes internes produit (protégées) ---

  @UseGuards(StaffAuthGuard)
  @UseGuards(requireStaffPermissions('product.read' as Permission))
  @Get('staff/catalog/summary')
  getCatalogSummary() {
    const snapshot = this.catalogService.getSnapshot();
    return {
      stores: snapshot.stores.length,
      categories: snapshot.categories.length,
      products: snapshot.products.length,
      variants: snapshot.variants.length,
    };
  }
}
