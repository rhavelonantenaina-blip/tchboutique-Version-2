import { Controller, Get, Inject, Query } from '@nestjs/common';
import { CatalogQueryDto } from './dto/catalog-query.dto.ts';
import { CatalogService } from './catalog.service.ts';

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
}
