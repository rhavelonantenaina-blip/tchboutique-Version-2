// DTOs B2B — sans class-validator
// Interfaces TypeScript simples ; validation dans le service.

export interface ResolvePriceDto {
  customerId: string;
  productId: string;
  variantId?: string;
  quantity: number;
}

export interface ResolvePriceResponse {
  unitPrice: number;
  currency: string;
  source: string;
  appliedToQuantity: number;
}

export interface PriceRule {
  id: string;
  customerId: string;
  productId: string;
  variantId?: string;
  minQuantity: number;
  discountPercent: number;
  active: boolean;
  createdAt: string;
}