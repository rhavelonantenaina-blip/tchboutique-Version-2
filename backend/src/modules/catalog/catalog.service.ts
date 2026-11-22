import { Inject, Injectable } from '@nestjs/common';
import { searchCatalog } from '../../../../shared/rules.ts';
import type { SeasonalTag } from '../../../../shared/types.ts';
import { StoreRepository } from '../../infrastructure/persistence/store.repository.ts';
import type { CatalogQueryDto } from './dto/catalog-query.dto.ts';

@Injectable()
export class CatalogService {
  constructor(@Inject(StoreRepository) private readonly storeRepository: StoreRepository) {}

  getHealth() {
    const snapshot = this.storeRepository.snapshot;
    return {
      ok: true,
      service: 'techboutique-nest-api',
      version: snapshot.version,
      stores: snapshot.stores.length,
      categories: snapshot.categories.length,
      products: snapshot.products.length,
      variants: snapshot.variants.length,
      databaseMode: this.storeRepository.databaseMode,
    };
  }

  getSnapshot() {
    return this.storeRepository.snapshot;
  }

  search(query: CatalogQueryDto) {
    const snapshot = this.storeRepository.snapshot;
    const seasonalTag: SeasonalTag | undefined = ['rentree', 'fetes', 'soldes', 'local'].includes(query.seasonal ?? '')
      ? query.seasonal as SeasonalTag
      : undefined;
    const sort = ['relevance', 'newest', 'price_asc', 'price_desc', 'best_selling', 'top_rated'].includes(query.sort ?? '')
      ? query.sort as 'relevance' | 'newest' | 'price_asc' | 'price_desc' | 'best_selling' | 'top_rated'
      : 'relevance';
    const result = searchCatalog(snapshot, {
      query: query.q,
      categorySlug: query.category,
      storeSlug: query.store,
      city: query.city,
      fastDeliveryOnly: query.fastDelivery === 'true',
      seasonalTag,
      brand: query.brand,
      minPrice: query.minPrice ? Number(query.minPrice) : undefined,
      maxPrice: query.maxPrice ? Number(query.maxPrice) : undefined,
      inStockOnly: query.inStock === 'true',
      promoOnly: query.promoOnly === 'true',
      newOnly: query.newOnly === 'true',
      minRating: query.minRating ? Number(query.minRating) : undefined,
      color: query.color,
      size: query.size,
      storage: query.storage,
      ram: query.ram,
      productType: query.type === 'physical' || query.type === 'digital' || query.type === 'service' ? query.type : undefined,
      sort,
      page: query.page ? Number(query.page) : 1,
      pageSize: query.pageSize ? Number(query.pageSize) : 12,
      hideOutOfStock: snapshot.settings.hideOutOfStock,
    });
    if (query.q?.trim()) this.storeRepository.trackSearch(query.q, result.total);
    return result;
  }
}
