import type { CatalogSnapshot, Category, Product, ProductVariant, Store } from '../../../../shared/types.ts';

export interface StorefrontProps {
  store: Store;
  snapshot: CatalogSnapshot;
  storeProducts: Product[];
  storePromos: Product[];
  storeCategories: Category[];
  isFav: boolean;
  contactOpen: boolean;
  onBackToDirectory: () => void;
  onToggleFavoriteStore: () => void;
  onToggleContact: () => void;
  onOpenProduct: (productId: string) => void;
  onOpenAdvancedSearch: () => void;
  onAddToCart: (product: Product, variant: ProductVariant, store: Store, qty: number) => void;
  contactFormSlot?: React.ReactNode;
}
