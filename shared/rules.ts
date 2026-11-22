import type {
  AttributeDefinition,
  Category,
  ClientAccount,
  Customer,
  DeliveryMethod,
  DeliveryVehicle,
  EnrichedProduct,
  Permission,
  Product,
  ProductVariant,
  PromoCampaign,
  PromoCampaignLifecycle,
  PromoCode,
  PublicClientAccount,
  PublicStaffUser,
  SearchQueryParams,
  StaffRole,
  StaffUser,
  StockRecord,
  Store,
  VolumeTier,
} from './types.ts';

export const ROLE_PERMISSIONS: Record<StaffRole, Permission[]> = {
  SUPERADMIN: [
    'stores.manage',
    'subscriptions.manage',
    'users.manage',
    'reports.view',
    'settings.edit',
  ],
  ADMIN: [
    'catalog.view',
    'catalog.edit',
    'categories.manage',
    'stock.view',
    'stock.edit',
    'pos.sell',
    'orders.view',
    'orders.manage',
    'customers.view',
    'customers.edit',
    'reports.view',
    'settings.edit',
    'users.manage',
  ],
  MANAGER: [
    'catalog.view',
    'catalog.edit',
    'categories.manage',
    'stock.view',
    'stock.edit',
    'pos.sell',
    'orders.view',
    'orders.manage',
    'customers.view',
    'customers.edit',
    'reports.view',
  ],
  CASHIER: [
    'catalog.view',
    'stock.view',
    'pos.sell',
    'orders.view',
    'customers.view',
    'customers.edit',
  ],
};

export const PROMO_CODES: PromoCode[] = [
  {
    code: 'BIENVENUE10',
    label: '-10% sur votre commande dès 50 000 Ar',
    discountPercent: 10,
    minAmount: 50000,
    active: true,
  },
  {
    code: 'TECH20',
    label: '-20 000 Ar dès 150 000 Ar d’achats',
    fixedDiscount: 20000,
    minAmount: 150000,
    active: true,
  },
  {
    code: 'LIVRAISON0',
    label: 'Frais de livraison offerts',
    freeShipping: true,
    minAmount: 40000,
    active: true,
  },
];

export function validatePromoCode(
  rawCode: string | undefined,
  subtotal: number,
): { valid: boolean; promo?: PromoCode; reason?: string } {
  const clean = (rawCode ?? '').trim().toUpperCase();
  if (!clean) return { valid: false };
  const found = PROMO_CODES.find((p) => p.code === clean && p.active);
  if (!found) {
    return { valid: false, reason: 'Code promotionnel inconnu ou expiré.' };
  }
  if (found.minAmount && subtotal < found.minAmount) {
    return {
      valid: false,
      reason: `Ce code nécessite un minimum d’achat de ${formatAriary(found.minAmount)}.`,
    };
  }
  return { valid: true, promo: found };
}

export function getDeliveryVehicleShippingFee(params: {
  subtotalAmount: number;
  hasPhysicalItems: boolean;
  storeCount: number;
  deliveryMethod: DeliveryMethod;
  deliveryVehicle?: DeliveryVehicle;
  freeShippingPromo?: boolean;
}): number {
  if (params.deliveryMethod !== 'delivery' || !params.hasPhysicalItems || params.freeShippingPromo) {
    return 0;
  }
  const vehicle: DeliveryVehicle = params.deliveryVehicle === 'voiture' ? 'voiture' : 'moto';
  if (vehicle === 'voiture') {
    if (params.subtotalAmount >= 750000) return 0;
    return 14000 + Math.max(0, params.storeCount - 1) * 3500;
  }
  if (params.subtotalAmount < 450000) {
    return 8000 + Math.max(0, params.storeCount - 1) * 2500;
  }
  return 0;
}

export function calculateCheckoutTotals(params: {
  subtotal: number;
  hasPhysicalItems: boolean;
  storeCount: number;
  deliveryMethod: DeliveryMethod;
  deliveryVehicle?: DeliveryVehicle;
  promoCode?: string;
}): {
  subtotalAmount: number;
  discountAmount: number;
  shippingFee: number;
  totalAmount: number;
  appliedPromoCode?: string;
  appliedPromoLabel?: string;
  promoError?: string;
} {
  const subtotalAmount = Math.max(0, Math.round(params.subtotal));
  let discountAmount = 0;
  let freeShipping = false;
  let appliedPromoCode: string | undefined;
  let appliedPromoLabel: string | undefined;
  let promoError: string | undefined;

  if (params.promoCode?.trim()) {
    const check = validatePromoCode(params.promoCode, subtotalAmount);
    if (check.valid && check.promo) {
      appliedPromoCode = check.promo.code;
      appliedPromoLabel = check.promo.label;
      if (check.promo.discountPercent) {
        discountAmount = Math.round((subtotalAmount * check.promo.discountPercent) / 100);
      } else if (check.promo.fixedDiscount) {
        discountAmount = Math.min(subtotalAmount, check.promo.fixedDiscount);
      }
      if (check.promo.freeShipping) {
        freeShipping = true;
      }
    } else {
      promoError = check.reason;
    }
  }

  const shippingFee = getDeliveryVehicleShippingFee({
    subtotalAmount,
    hasPhysicalItems: params.hasPhysicalItems,
    storeCount: params.storeCount,
    deliveryMethod: params.deliveryMethod,
    deliveryVehicle: params.deliveryVehicle,
    freeShippingPromo: freeShipping,
  });

  const totalAmount = Math.max(0, subtotalAmount - discountAmount + shippingFee);
  return {
    subtotalAmount,
    discountAmount,
    shippingFee,
    totalAmount,
    appliedPromoCode,
    appliedPromoLabel,
    promoError,
  };
}

export function hasPermission(user: Pick<PublicStaffUser, 'role' | 'permissions' | 'active'> | null | undefined, perm: Permission): boolean {
  if (!user || !user.active) return false;
  if (user.permissions.includes(perm)) return true;
  return ROLE_PERMISSIONS[user.role]?.includes(perm) ?? false;
}

export function canAccessStore(user: Pick<PublicStaffUser, 'role' | 'storeIds'> | null | undefined, storeId: string): boolean {
  if (!user) return false;
  if (user.role === 'SUPERADMIN') return true;
  return user.storeIds.includes(storeId);
}

export function sanitizeUser(user: StaffUser): PublicStaffUser {
  const { passwordHash: _removed, ...rest } = user;
  return rest;
}

export function sanitizeClientAccount(account: ClientAccount): PublicClientAccount {
  const { passwordHash: _removed, ...rest } = account;
  return {
    ...rest,
    loyaltyPoints: Math.max(0, Math.round(account.loyaltyPoints ?? 0)),
    favoriteProductIds: [...account.favoriteProductIds],
    favoriteStoreIds: [...account.favoriteStoreIds],
    preferences: { ...account.preferences },
  };
}

export function sanitizeCustomer(customer: Customer): Customer {
  return {
    ...customer,
    addresses: customer.addresses.map((a) => ({ ...a })),
    storeIds: [...customer.storeIds],
  };
}

export function normalizeSearchText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function slugify(input: string): string {
  return normalizeSearchText(input).replace(/\s+/g, '-').replace(/-+/g, '-');
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  const curr = new Array<number>(b.length + 1);

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j++) {
      prev[j] = curr[j];
    }
  }
  return prev[b.length];
}

export function getCategoryAncestors(categoryId: string, categoryMap: Map<string, Category>): Category[] {
  const chain: Category[] = [];
  const visited = new Set<string>();
  let current = categoryMap.get(categoryId);
  while (current) {
    if (visited.has(current.id)) break;
    visited.add(current.id);
    chain.unshift(current);
    current = current.parentId ? categoryMap.get(current.parentId) : undefined;
  }
  return chain;
}

export function getCategoryDescendantIds(rootCategoryId: string, categories: Category[]): Set<string> {
  const result = new Set<string>([rootCategoryId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const cat of categories) {
      if (cat.parentId && result.has(cat.parentId) && !result.has(cat.id)) {
        result.add(cat.id);
        changed = true;
      }
    }
  }
  return result;
}

export function wouldCreateCategoryCycle(
  categoryId: string,
  newParentId: string | null,
  categories: Category[],
): boolean {
  if (!newParentId) return false;
  if (categoryId === newParentId) return true;
  const descendants = getCategoryDescendantIds(categoryId, categories);
  return descendants.has(newParentId);
}

export function getEffectiveCategoryAttributes(
  categoryId: string,
  categories: Category[],
): { own: AttributeDefinition[]; inherited: AttributeDefinition[] } {
  const map = new Map(categories.map((c) => [c.id, c]));
  const current = map.get(categoryId);
  if (!current) return { own: [], inherited: [] };

  const chain = getCategoryAncestors(categoryId, map);
  const inheritedMap = new Map<string, AttributeDefinition>();
  for (let i = 0; i < chain.length - 1; i++) {
    for (const attr of chain[i].attributes) {
      inheritedMap.set(attr.key, attr);
    }
  }
  return {
    own: current.attributes,
    inherited: Array.from(inheritedMap.values()),
  };
}

export function categorySupportsSizes(categoryId: string, categories: Category[]): boolean {
  const map = new Map(categories.map((c) => [c.id, c]));
  const chain = getCategoryAncestors(categoryId, map);
  for (let i = chain.length - 1; i >= 0; i--) {
    const cat = chain[i];
    if (cat.supportsSize !== undefined) {
      return cat.supportsSize;
    }
    if (cat.slug.includes('vetements') || cat.slug.includes('chaussures')) {
      return true;
    }
  }
  return false;
}

export function validateCategoryDeletion(
  categoryId: string,
  categories: Category[],
  products: Product[],
): { allowed: boolean; reason?: string } {
  const hasChildren = categories.some((c) => c.parentId === categoryId && c.status !== 'archived');
  if (hasChildren) {
    return {
      allowed: false,
      reason: 'Cette catégorie possède des sous-catégories actives ou inactives. Déplacez-les ou archivez-les d’abord.',
    };
  }
  const linkedProducts = products.filter((p) => p.categoryId === categoryId && p.status !== 'archived').length;
  if (linkedProducts > 0) {
    return {
      allowed: false,
      reason: `${linkedProducts} produit(s) sont encore rattachés à cette catégorie.`,
    };
  }
  return { allowed: true };
}

export function isCategoryTreeActive(categoryId: string, categoryMap: Map<string, Category>): boolean {
  const chain = getCategoryAncestors(categoryId, categoryMap);
  return chain.length > 0 && chain.every((c) => c.status === 'active');
}

export function getVariantAvailableStock(
  variant: ProductVariant,
  product: Product,
  stockByVariant: Map<string, StockRecord>,
): number {
  if (product.type === 'digital' || product.type === 'service') {
    return 9999; // Digital / service offers are always deliverable without physical stock
  }
  return Math.max(0, stockByVariant.get(variant.id)?.available ?? 0);
}

export function getEffectiveVariantPrice(variant: ProductVariant): number {
  return variant.promoPrice && variant.promoPrice < variant.price ? variant.promoPrice : variant.price;
}

export function isProductPubliclyVisible(
  product: Product,
  store: Store | undefined,
  categoryMap: Map<string, Category>,
  variants: ProductVariant[],
  stockByVariant: Map<string, StockRecord>,
  hideOutOfStock: boolean,
): boolean {
  if (!store || store.status !== 'active') return false;
  if (product.status !== 'active' || !product.published || !product.marketplaceVisible) return false;
  if (!product.channels.includes('marketplace')) return false;
  if (!isCategoryTreeActive(product.categoryId, categoryMap)) return false;

  const activeVariants = variants.filter((v) => v.status === 'active');
  if (activeVariants.length === 0) return false;

  if (product.type === 'digital' || product.type === 'service') {
    return true;
  }

  if (hideOutOfStock) {
    const totalStock = activeVariants.reduce(
      (sum, v) => sum + getVariantAvailableStock(v, product, stockByVariant),
      0,
    );
    return totalStock > 0;
  }

  return true;
}

export function scoreProductMatch(
  tokens: string[],
  fullQueryNormalized: string,
  product: Product,
  variants: ProductVariant[],
  categoryName: string,
  storeName: string,
): number {
  if (tokens.length === 0) return 1;

  const nameNorm = normalizeSearchText(product.name);
  const brandNorm = normalizeSearchText(product.brand);
  const refNorm = normalizeSearchText(product.reference);
  const skuNorm = normalizeSearchText(product.sku);
  const barcodeNorm = normalizeSearchText(product.barcode);
  const catNorm = normalizeSearchText(categoryName);
  const storeNorm = normalizeSearchText(storeName);
  const variantFields = variants.map((v) =>
    normalizeSearchText(`${v.name} ${v.sku} ${v.barcode} ${v.color} ${v.size ?? ''} ${v.storage ?? ''} ${v.ram ?? ''}`),
  );

  const combinedText = [nameNorm, brandNorm, refNorm, skuNorm, barcodeNorm, catNorm, storeNorm, ...variantFields].join(
    ' ',
  );
  const allWords = combinedText.split(/\s+/).filter(Boolean);

  let score = 0;

  if (
    nameNorm === fullQueryNormalized ||
    skuNorm === fullQueryNormalized ||
    refNorm === fullQueryNormalized ||
    barcodeNorm === fullQueryNormalized ||
    variants.some(
      (v) =>
        normalizeSearchText(v.sku) === fullQueryNormalized ||
        normalizeSearchText(v.barcode) === fullQueryNormalized,
    )
  ) {
    score += 140;
  } else if (nameNorm.startsWith(fullQueryNormalized)) {
    score += 80;
  } else if (nameNorm.includes(fullQueryNormalized)) {
    score += 45;
  }

  for (const token of tokens) {
    let tokenScore = 0;

    if (
      nameNorm === token ||
      skuNorm === token ||
      refNorm === token ||
      barcodeNorm === token ||
      brandNorm === token
    ) {
      tokenScore = 65;
    } else if (
      nameNorm.split(' ').some((w) => w.startsWith(token)) ||
      brandNorm.split(' ').some((w) => w.startsWith(token)) ||
      catNorm.split(' ').some((w) => w.startsWith(token)) ||
      storeNorm.split(' ').some((w) => w.startsWith(token))
    ) {
      tokenScore = 40;
    } else if (
      skuNorm.startsWith(token) ||
      refNorm.startsWith(token) ||
      barcodeNorm.startsWith(token) ||
      variantFields.some((vf) => vf.includes(token))
    ) {
      tokenScore = 35;
    } else if (combinedText.includes(token)) {
      tokenScore = 22;
    } else if (token.length >= 4) {
      const maxDistance = token.length >= 7 ? 2 : 1;
      const fuzzyHit = allWords.some(
        (word) => Math.abs(word.length - token.length) <= maxDistance && levenshtein(word, token) <= maxDistance,
      );
      if (fuzzyHit) {
        tokenScore = 10;
      }
    }

    if (tokenScore === 0) {
      return 0; // Multi-word queries require every meaningful token to match
    }
    score += tokenScore;
  }

  return score;
}

export function searchCatalog(
  data: {
    stores: Store[];
    categories: Category[];
    products: Product[];
    variants: ProductVariant[];
    stock: StockRecord[];
  },
  params: SearchQueryParams,
): {
  items: EnrichedProduct[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  availableBrands: string[];
  availableColors: string[];
  availableSizes: string[];
  availableStorages: string[];
  availableRams: string[];
} {
  const storeMap = new Map(data.stores.map((s) => [s.id, s]));
  const categoryMap = new Map(data.categories.map((c) => [c.id, c]));
  const variantsByProduct = new Map<string, ProductVariant[]>();
  for (const v of data.variants) {
    const list = variantsByProduct.get(v.productId) ?? [];
    list.push(v);
    variantsByProduct.set(v.productId, list);
  }
  const stockByVariant = new Map(data.stock.map((st) => [st.variantId, st]));

  const hideOutOfStock = params.hideOutOfStock ?? false;

  let allowedCategoryIds: Set<string> | null = null;
  if (params.categorySlug) {
    const targetCat = data.categories.find((c) => c.slug === params.categorySlug);
    if (targetCat) {
      allowedCategoryIds = getCategoryDescendantIds(targetCat.id, data.categories);
    } else {
      allowedCategoryIds = new Set();
    }
  }

  const targetStore = params.storeSlug ? data.stores.find((s) => s.slug === params.storeSlug) : undefined;
  const fullQueryNorm = normalizeSearchText(params.query ?? '');
  const tokens = fullQueryNorm ? fullQueryNorm.split(' ').filter(Boolean) : [];

  const matched: EnrichedProduct[] = [];
  const brandSet = new Set<string>();
  const colorSet = new Set<string>();
  const sizeSet = new Set<string>();
  const storageSet = new Set<string>();
  const ramSet = new Set<string>();

  for (const product of data.products) {
    const store = storeMap.get(product.storeId);
    const category = categoryMap.get(product.categoryId);
    const productVariants = (variantsByProduct.get(product.id) ?? []).filter((v) => v.status === 'active');

    if (!store || !category) continue;
    if (!isProductPubliclyVisible(product, store, categoryMap, productVariants, stockByVariant, hideOutOfStock)) {
      continue;
    }
    if (allowedCategoryIds && !allowedCategoryIds.has(product.categoryId)) continue;
    if (params.storeSlug && (!targetStore || product.storeId !== targetStore.id)) continue;
    if (params.city && !normalizeSearchText(store.city).includes(normalizeSearchText(params.city))) continue;
    if (params.fastDeliveryOnly) {
      const fastDispatch = (store.avgDispatchHours ?? 24) <= 6 || product.type !== 'physical';
      if (!fastDispatch) continue;
    }
    if (params.seasonalTag && product.seasonalTag !== params.seasonalTag) continue;
    if (params.productType && product.type !== params.productType) continue;

    const totalAvailableStock =
      product.type === 'digital' || product.type === 'service'
        ? 9999
        : productVariants.reduce((sum, v) => sum + getVariantAvailableStock(v, product, stockByVariant), 0);

    if (params.inStockOnly && totalAvailableStock <= 0) continue;

    const effectivePrices = productVariants.map((v) => getEffectiveVariantPrice(v));
    const originalPrices = productVariants.map((v) => v.price);
    const minPrice = Math.min(...effectivePrices);
    const maxPrice = Math.max(...effectivePrices);
    const originalMinPrice = Math.min(...originalPrices);

    const discountPercent =
      product.discountPercent ??
      (originalMinPrice > minPrice ? Math.round(((originalMinPrice - minPrice) / originalMinPrice) * 100) : 0);

    if (params.promoOnly && discountPercent <= 0) continue;
    if (params.newOnly && !product.isNew) continue;

    const rating = product.rating ?? 4.5;
    const reviewCount = product.reviewCount ?? 4;
    const salesCount = product.salesCount ?? 10;

    if (params.minRating !== undefined && rating < params.minRating) continue;

    if (params.minPrice !== undefined && maxPrice < params.minPrice) continue;
    if (params.maxPrice !== undefined && minPrice > params.maxPrice) continue;

    if (params.attributeKey && params.attributeValue) {
      const pAttr = product.attributes[params.attributeKey];
      const vAttr = productVariants.some((v) => v.attributes[params.attributeKey!] === params.attributeValue);
      if (pAttr !== params.attributeValue && !vAttr) continue;
    }

    const catPathName = getCategoryAncestors(category.id, categoryMap)
      .map((c) => c.name)
      .join(' ');
    const score = scoreProductMatch(tokens, fullQueryNorm, product, productVariants, catPathName, store.name);
    if (score <= 0) continue;

    brandSet.add(product.brand);
    for (const v of productVariants) {
      if (v.color) colorSet.add(v.color);
      if (v.size) sizeSet.add(v.size);
      if (v.storage) storageSet.add(v.storage);
      if (v.ram) ramSet.add(v.ram);
    }

    if (params.brand && normalizeSearchText(product.brand) !== normalizeSearchText(params.brand)) continue;
    if (
      params.color &&
      !productVariants.some((v) => normalizeSearchText(v.color) === normalizeSearchText(params.color!))
    ) {
      continue;
    }
    if (
      params.size &&
      !productVariants.some((v) => v.size && normalizeSearchText(v.size) === normalizeSearchText(params.size!))
    ) {
      continue;
    }
    if (
      params.storage &&
      !productVariants.some((v) => (v.storage || v.attributes.stockage) === params.storage)
    ) {
      continue;
    }
    if (
      params.ram &&
      !productVariants.some((v) => (v.ram || v.attributes.ram) === params.ram)
    ) {
      continue;
    }

    matched.push({
      product,
      store,
      category,
      variants: productVariants,
      totalAvailableStock,
      minPrice,
      maxPrice,
      originalMinPrice,
      discountPercent,
      rating,
      reviewCount,
      salesCount,
      score,
    });
  }

  const sort = params.sort ?? 'relevance';
  matched.sort((a, b) => {
    if (sort === 'price_asc') return a.minPrice - b.minPrice || b.score - a.score;
    if (sort === 'price_desc') return b.minPrice - a.minPrice || b.score - a.score;
    if (sort === 'newest') return b.product.createdAt.localeCompare(a.product.createdAt);
    if (sort === 'best_selling') return b.salesCount - a.salesCount || b.score - a.score;
    if (sort === 'top_rated') return b.rating - a.rating || b.reviewCount - a.reviewCount;
    return b.score - a.score || a.product.name.localeCompare(b.product.name);
  });

  const pageSize = Math.max(1, params.pageSize ?? 12);
  const total = matched.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, params.page ?? 1), totalPages);
  const start = (page - 1) * pageSize;

  return {
    items: matched.slice(start, start + pageSize),
    total,
    page,
    pageSize,
    totalPages,
    availableBrands: Array.from(brandSet).sort((a, b) => a.localeCompare(b)),
    availableColors: Array.from(colorSet).sort((a, b) => a.localeCompare(b)),
    availableSizes: Array.from(sizeSet).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })),
    availableStorages: Array.from(storageSet).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })),
    availableRams: Array.from(ramSet).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })),
  };
}

/**
 * Critical synchronization fix:
 * Even if metadata claims local SQLite/IndexedDB cache is synced,
 * force a snapshot sync whenever products, variants, or categories are empty.
 */
export function shouldForceSnapshotSync(localCounts: {
  lastSyncedAt: string | null;
  productsCount: number;
  variantsCount: number;
  categoriesCount: number;
  remoteVersion?: string;
  localVersion?: string | null;
}): boolean {
  if (!localCounts.lastSyncedAt) return true;
  if (localCounts.productsCount === 0) return true;
  if (localCounts.variantsCount === 0) return true;
  if (localCounts.categoriesCount === 0) return true;
  if (localCounts.remoteVersion && localCounts.localVersion !== localCounts.remoteVersion) return true;
  return false;
}

export function calculateVolumeUnitPrice(
  baseUnitPrice: number,
  quantity: number,
  tiers?: VolumeTier[],
): { unitPrice: number; appliedTier?: VolumeTier } {
  if (!tiers || tiers.length === 0 || quantity <= 0) {
    return { unitPrice: baseUnitPrice };
  }
  const sorted = [...tiers].sort((a, b) => b.minQty - a.minQty);
  const matched = sorted.find((t) => quantity >= t.minQty);
  if (!matched || matched.unitPrice >= baseUnitPrice) {
    return { unitPrice: baseUnitPrice };
  }
  return { unitPrice: matched.unitPrice, appliedTier: matched };
}

export function validateClothingShoeVariantSelection(
  categoryId: string,
  categories: Category[],
  selectedColor?: string,
  selectedSize?: string,
): { valid: boolean; requiresSize: boolean; reason?: string } {
  const requiresSize = categorySupportsSizes(categoryId, categories);
  if (!requiresSize) {
    return { valid: true, requiresSize: false };
  }
  if (!selectedColor?.trim() || !selectedSize?.trim()) {
    return {
      valid: false,
      requiresSize: true,
      reason: 'Veuillez sélectionner obligatoirement une couleur et une taille/pointure avant l’ajout au panier.',
    };
  }
  return { valid: true, requiresSize: true };
}

export const LOYALTY_RATE_AR_PER_POINT = 1000;

export function calculateLoyaltyPointsForAmount(totalAmount: number): number {
  const clean = Number(totalAmount);
  if (!Number.isFinite(clean) || clean <= 0) return 0;
  return Math.max(0, Math.floor(clean / LOYALTY_RATE_AR_PER_POINT));
}

export type LoyaltyTierName = 'Bronze' | 'Argent' | 'Or' | 'Platine';

export function getLoyaltyTierInfo(points: number): {
  tier: LoyaltyTierName;
  nextTier: LoyaltyTierName | null;
  nextThreshold: number | null;
  progressPercent: number;
} {
  const pts = Math.max(0, Math.round(points));
  if (pts >= 5000) {
    return { tier: 'Platine', nextTier: null, nextThreshold: null, progressPercent: 100 };
  }
  if (pts >= 2000) {
    return {
      tier: 'Or',
      nextTier: 'Platine',
      nextThreshold: 5000,
      progressPercent: Math.min(100, Math.round(((pts - 2000) / 3000) * 100)),
    };
  }
  if (pts >= 500) {
    return {
      tier: 'Argent',
      nextTier: 'Or',
      nextThreshold: 2000,
      progressPercent: Math.min(100, Math.round(((pts - 500) / 1500) * 100)),
    };
  }
  return {
    tier: 'Bronze',
    nextTier: 'Argent',
    nextThreshold: 500,
    progressPercent: Math.min(100, Math.round((pts / 500) * 100)),
  };
}

export function formatAriary(amount: number): string {
  return `${Math.round(amount).toLocaleString('fr-FR')} Ar`;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function validatePromoCampaignDates(
  startDate: string,
  endDate: string,
): { valid: boolean; reason?: string } {
  const start = startDate.trim();
  const end = endDate.trim();
  if (!ISO_DATE_RE.test(start) || !ISO_DATE_RE.test(end)) {
    return { valid: false, reason: 'Les dates de début et de fin doivent suivre le format AAAA-MM-JJ.' };
  }
  const startParsed = new Date(`${start}T00:00:00Z`);
  const endParsed = new Date(`${end}T00:00:00Z`);
  if (
    Number.isNaN(startParsed.getTime()) ||
    Number.isNaN(endParsed.getTime()) ||
    startParsed.toISOString().slice(0, 10) !== start ||
    endParsed.toISOString().slice(0, 10) !== end
  ) {
    return { valid: false, reason: 'Date calendaire invalide.' };
  }
  if (end < start) {
    return { valid: false, reason: 'La date de fin doit être postérieure ou égale à la date de début.' };
  }
  return { valid: true };
}

export function getPromoCampaignStatus(
  promo: Pick<PromoCampaign, 'startDate' | 'endDate' | 'active'>,
  referenceDate = new Date().toISOString().slice(0, 10),
): PromoCampaignLifecycle {
  if (!promo.active) return 'paused';
  if (promo.endDate < referenceDate) return 'ended';
  if (promo.startDate > referenceDate) return 'scheduled';
  return 'active';
}
