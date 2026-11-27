import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { Inject } from '@nestjs/common';
import { resolveCustomerPrice } from '../../../../shared/rules.ts';
import type { B2bPriceResolution, CustomerPriceAgreement, Product } from '../../../../shared/types.ts';
import { StoreRepository } from '../../infrastructure/persistence/store.repository.ts';
import { ResolvePriceDto, ResolvePriceResponse } from './dto/resolve-price.dto.ts';
import { StaffAuthGuard } from '../auth/guards/staff.guard.ts';
import { requireStaffPermissions } from '../auth/guards/staff.guard.ts';
import type { Permission } from '../../../../shared/types.ts';

/**
 * Service de résolution des prix B2B.
 *
 * Règles (§20 du document SECURITY-WORKFLOW-PRODUCT) :
 *  1. Accord client-produit spécifique (CustomerPriceAgreement) s'il est valide et qty >= minOrderQty
 *  2. Paliers de volume (volumeTiers sur le produit)
 *  3. Prix public par défaut
 *
 * Le prix d'achat (costPrice) et la marge ne sont jamais exposés ici (sécurité §27).
 */
@Injectable()
export class B2bPricingService {
  constructor(@Inject(StoreRepository) private readonly storeRepository: StoreRepository) {}

  /**
   * Résout le prix applicable pour un client sur un produit donné.
   * Vérifie l'isolation tenant/boutique et les permissions de lecture de prix.
   */
  async resolveCustomerPrice(dto: ResolvePriceDto, actor: { userId: string; role: string; storeId?: string }): Promise<ResolvePriceResponse> {
    // Vérification permission lecture prix
    if (!['SUPERADMIN', 'ADMIN', 'MANAGER', 'ACCOUNTANT', 'SELLER', 'STOCK_KEEPER'].includes(actor.role)) {
      throw new ForbiddenException('Permission requise pour consulter les prix.');
    }

    const snapshot = this.storeRepository.snapshot;
    const product = snapshot.products.find((p) => p.id === dto.productId) ?? null;

    if (!product) {
      throw new NotFoundException('Produit introuvable.');
    }

    // Isolation boutique : le produit doit appartenir à la boutique de l'acteur (sauf SUPERADMIN)
    if (actor.role !== 'SUPERADMIN' && actor.storeId && product.storeId !== actor.storeId) {
      throw new ForbiddenException('Ce produit n\'appartient pas à votre boutique.');
    }

    const agreements: CustomerPriceAgreement[] = (snapshot as any).customerPriceAgreements ?? [];

    const resolution: B2bPriceResolution = resolveCustomerPrice({
      customerId: dto.customerId,
      productId: dto.productId,
      variantId: dto.variantId ?? null,
      quantity: dto.quantity,
      agreements,
      product,
      defaultCurrency: 'MGA',
    });

    return {
      unitPrice: resolution.unitPrice,
      currency: resolution.currency,
      source: resolution.source,
      appliedToQuantity: resolution.appliedToQuantity,
    };
  }
}