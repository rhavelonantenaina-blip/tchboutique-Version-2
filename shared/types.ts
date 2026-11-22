export type StaffRole = 'SUPERADMIN' | 'ADMIN' | 'MANAGER' | 'CASHIER';

export type Permission =
  | 'catalog.view'
  | 'catalog.edit'
  | 'categories.manage'
  | 'stock.view'
  | 'stock.edit'
  | 'pos.sell'
  | 'orders.view'
  | 'orders.manage'
  | 'customers.view'
  | 'customers.edit'
  | 'reports.view'
  | 'settings.edit'
  | 'users.manage'
  | 'stores.manage'
  | 'subscriptions.manage';

export type ChannelType = 'pos' | 'web' | 'mobile' | 'marketplace';

export type CategoryStatus = 'active' | 'inactive' | 'archived';
export type ProductStatus = 'active' | 'draft' | 'archived';
export type VariantStatus = 'active' | 'inactive';
export type ProductType = 'physical' | 'digital' | 'service';
export type StoreStatus = 'active' | 'inactive';
export type CustomerType = 'individual' | 'business';
export type CustomerStatus = 'active' | 'inactive' | 'blocked' | 'archived';
export type DeliveryMethod = 'delivery' | 'pickup' | 'click_collect';
export type DeliveryVehicle = 'moto' | 'voiture';
export type PaymentMethod = 'cash' | 'card' | 'mobile_money' | 'credit';
export type PaymentStatus = 'pending' | 'paid' | 'partial' | 'refunded';
export type OrderStatus = 'pending' | 'confirmed' | 'preparing' | 'ready' | 'completed' | 'cancelled' | 'refunded';

/**
 * Payment destination configured per store by its admin: the merchant account
 * (Mobile Money number, card PSP reference, etc.) that receives funds for a
 * given payment method. Only staff with settings.edit for the store may edit.
 */
export interface PaymentDestination {
  id: string;
  storeId: string;
  method: PaymentMethod;
  label: string;
  // Mobile Money / bank account identifier (phone, account, PSP ref).
  accountIdentifier: string;
  accountHolderName?: string;
  // For card: PSP reference / merchant id. For cash: store till label.
  provider?: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AttributeDefinition {
  key: string;
  label: string;
  values: string[];
  filterable: boolean;
}

export interface Store {
  id: string;
  slug: string;
  name: string;
  city: string;
  specialty: string;
  description: string;
  status: StoreStatus;
  image: string;
  subscriptionPlan: 'starter' | 'pro' | 'enterprise';
  address?: string;
  phone?: string;
  openingHours?: string;
  coordinatesLabel?: string;
  lat?: number;
  lng?: number;
  verified?: boolean;
  rating?: number;
  responseRate?: number;
  avgDispatchHours?: number;
  createdAt: string;
}

export interface Category {
  id: string;
  code: string;
  slug: string;
  name: string;
  parentId: string | null;
  level: number;
  status: CategoryStatus;
  order: number;
  description: string;
  seoTitle: string;
  seoDescription: string;
  metaTitle: string;
  metaDescription: string;
  bannerUrl: string;
  showInMenu: boolean;
  showOnHome: boolean;
  channels: ChannelType[];
  attributes: AttributeDefinition[];
  supportsSize?: boolean;
}

export interface DigitalModule {
  id: string;
  title: string;
  format: 'pdf' | 'video' | 'audio' | 'formation';
  durationLabel: string;
  sizeLabel: string;
  previewText: string;
  downloadFileName: string;
}

export interface ProductSpec {
  label: string;
  value: string;
}

export type SeasonalTag = 'rentree' | 'fetes' | 'soldes' | 'local';

export interface VolumeTier {
  minQty: number;
  unitPrice: number;
}

export interface ProductOffer {
  id: string;
  productId: string;
  storeId: string;
  storeName: string;
  storeCity: string;
  verified: boolean;
  responseRate: number;
  price: number;
  promoPrice?: number;
  stock: number;
  dispatchDays: number;
  deliveryFee: number;
  condition: 'Neuf' | 'Reconditionné certifié';
  warranty: string;
  returnPolicy: string;
}

export interface Product {
  id: string;
  storeId: string;
  categoryId: string;
  reference: string;
  sku: string;
  barcode: string;
  name: string;
  brand: string;
  description: string;
  shortDescription?: string;
  type: ProductType;
  price: number;
  promoPrice?: number;
  discountPercent?: number;
  tvaRate: number;
  status: ProductStatus;
  published: boolean;
  marketplaceVisible: boolean;
  channels: ChannelType[];
  images: string[];
  attributes: Record<string, string>;
  isNew?: boolean;
  isBestSeller?: boolean;
  isRecommended?: boolean;
  isSponsored?: boolean;
  seasonalTag?: SeasonalTag;
  volumeTiers?: VolumeTier[];
  complementaryProductIds?: string[];
  rating?: number;
  reviewCount?: number;
  salesCount?: number;
  warranty?: string;
  returnPolicy?: string;
  deliveryEstimate?: string;
  videoPreviewLabel?: string;
  specs?: ProductSpec[];
  digitalModules?: DigitalModule[];
  createdAt: string;
  updatedAt: string;
}

export interface ProductVariant {
  id: string;
  productId: string;
  storeId: string;
  sku: string;
  barcode: string;
  name: string;
  color: string;
  size?: string;
  storage?: string;
  ram?: string;
  price: number;
  promoPrice?: number;
  status: VariantStatus;
  attributes: Record<string, string>;
}

export interface StockRecord {
  id: string;
  productId: string;
  variantId: string;
  storeId: string;
  available: number;
  reserved: number;
  incoming: number;
  blocked: number;
  alertThreshold: number;
}

export interface StockMovement {
  id: string;
  productId: string;
  variantId: string;
  storeId: string;
  type: 'in' | 'out' | 'adjustment' | 'transfer';
  quantity: number;
  reference: string;
  note: string;
  userId: string;
  userName: string;
  createdAt: string;
}

export interface CustomerAddress {
  id: string;
  label: string;
  street: string;
  city: string;
  postalCode: string;
  isDefault: boolean;
  isBilling?: boolean;
}

export interface Customer {
  id: string;
  type: CustomerType;
  name: string;
  email: string;
  phone: string;
  addresses: CustomerAddress[];
  storeIds: string[];
  status: CustomerStatus;
  notes: string;
  creditBalance: number;
  totalSpent: number;
  orderCount: number;
  createdAt: string;
}

export interface OrderItem {
  id: string;
  productId: string;
  variantId: string;
  storeId: string;
  productName: string;
  variantName: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  originalUnitPrice?: number;
  tvaRate: number;
  subtotal: number;
}

export interface OrderStoreAllocation {
  storeId: string;
  storeName: string;
  subtotal: number;
  status: OrderStatus;
  itemsCount: number;
}

export interface PaymentRecord {
  id: string;
  orderId: string;
  idempotencyKey: string;
  method: PaymentMethod;
  amount: number;
  status: 'confirmed' | 'refunded';
  reference: string;
  createdAt: string;
}

export interface DeliveryTrackingLocation {
  orderId: string;
  orderNumber: string;
  status: OrderStatus;
  shipped: boolean;
  lat: number;
  lng: number;
  origin: { lat: number; lng: number; label: string };
  destination: { lat: number; lng: number; label: string };
  courierName: string;
  courierPhone: string;
  vehicleLabel: string;
  deliveryVehicle?: DeliveryVehicle;
  etaMinutes: number;
  progressPercent: number;
  currentAddressLabel: string;
  lastUpdatedAt: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  idempotencyKey: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  deliveryMethod: DeliveryMethod;
  deliveryVehicle?: DeliveryVehicle;
  deliveryAddress: string;
  billingAddress?: string;
  pickupStoreId?: string;
  pickupStoreName?: string;
  items: OrderItem[];
  storeAllocations: OrderStoreAllocation[];
  subtotalAmount?: number;
  discountAmount?: number;
  promoCode?: string;
  shippingFee?: number;
  totalAmount: number;
  estimatedDeliveryDate?: string;
  cashOnDelivery?: boolean;
  notificationChannels?: {
    email: boolean;
    sms: boolean;
    whatsapp: boolean;
  };
  b2bQuoteId?: string;
  deliveryRating?: {
    rating: number;
    comment: string;
    createdAt: string;
  };
  trackingLocation?: DeliveryTrackingLocation;
  paymentStatus: PaymentStatus;
  status: OrderStatus;
  source: 'marketplace' | 'pos' | 'b2b';
  createdAt: string;
}

export interface PosSession {
  id: string;
  storeId: string;
  cashierId: string;
  cashierName: string;
  openedAt: string;
  closedAt: string | null;
  openingFloat: number;
  closingFloat: number | null;
  salesCount: number;
  totalCash: number;
  totalCard: number;
  totalMobileMoney: number;
  totalCredit: number;
  status: 'open' | 'closed';
}

export interface StaffUser {
  id: string;
  name: string;
  email: string;
  role: StaffRole;
  storeIds: string[];
  permissions: Permission[];
  active: boolean;
  passwordHash: string;
}

export type PublicStaffUser = Omit<StaffUser, 'passwordHash'>;

export interface StaffSessionRecord {
  id: string;
  userId: string;
  role: StaffRole;
  deviceLabel: string;
  ipAddress: string;
  createdAt: string;
  lastSeenAt: string;
  revokedAt: string | null;
}

export interface SubscriptionRecord {
  id: string;
  storeId: string;
  storeName: string;
  plan: 'starter' | 'pro' | 'enterprise';
  monthlyFee: number;
  status: 'active' | 'past_due' | 'suspended';
  renewalDate: string;
  // Payment destination / note for monthly billing (optional).
  billingNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLog {
  id: string;
  entityType:
    | 'product'
    | 'category'
    | 'stock'
    | 'order'
    | 'payment'
    | 'customer'
    | 'user'
    | 'store'
    | 'pos'
    | 'promotion';
  entityId: string;
  action: string;
  actorId: string;
  actorName: string;
  storeId: string | null;
  summary: string;
  createdAt: string;
}

export interface CatalogSnapshot {
  version: string;
  generatedAt: string;
  stores: Store[];
  categories: Category[];
  products: Product[];
  variants: ProductVariant[];
  stock: StockRecord[];
  offers?: ProductOffer[];
  settings: {
    hideOutOfStock: boolean;
  };
}

export interface SearchQueryParams {
  query?: string;
  categorySlug?: string;
  storeSlug?: string;
  city?: string;
  fastDeliveryOnly?: boolean;
  seasonalTag?: SeasonalTag;
  brand?: string;
  minPrice?: number;
  maxPrice?: number;
  inStockOnly?: boolean;
  promoOnly?: boolean;
  newOnly?: boolean;
  minRating?: number;
  color?: string;
  size?: string;
  storage?: string;
  ram?: string;
  productType?: ProductType;
  attributeKey?: string;
  attributeValue?: string;
  sort?: 'relevance' | 'newest' | 'price_asc' | 'price_desc' | 'best_selling' | 'top_rated';
  page?: number;
  pageSize?: number;
  hideOutOfStock?: boolean;
}

export interface EnrichedProduct {
  product: Product;
  store: Store;
  category: Category;
  variants: ProductVariant[];
  totalAvailableStock: number;
  minPrice: number;
  maxPrice: number;
  originalMinPrice: number;
  discountPercent: number;
  rating: number;
  reviewCount: number;
  salesCount: number;
  score: number;
}

export interface PromoCode {
  code: string;
  label: string;
  discountPercent?: number;
  fixedDiscount?: number;
  freeShipping?: boolean;
  minAmount?: number;
  active: boolean;
}

export type PromoCampaignKind = 'campaign' | 'flash_sale';
export type PromoCampaignLifecycle = 'active' | 'scheduled' | 'paused' | 'ended';

export interface PromoCampaign {
  id: string;
  title: string;
  kind: PromoCampaignKind;
  promoCode?: string;
  discountLabel: string;
  discountPercent?: number;
  storeIds: string[];
  channel: 'all' | ChannelType;
  startDate: string;
  endDate: string;
  active: boolean;
  description?: string;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProductReview {
  id: string;
  productId: string;
  customerId: string;
  authorName: string;
  rating: number;
  title: string;
  comment: string;
  verifiedPurchase: boolean;
  createdAt: string;
}

export interface ProductQuestion {
  id: string;
  productId: string;
  storeId: string;
  authorName: string;
  question: string;
  answer?: string;
  answeredBy?: string;
  createdAt: string;
}

export interface LoyaltyTransaction {
  id: string;
  clientId: string;
  orderId?: string;
  orderNumber?: string;
  amountAr: number;
  points: number;
  type: 'earn' | 'reversal';
  description: string;
  createdAt: string;
}

export interface ClientAccount {
  id: string;
  customerId: string;
  name: string;
  email: string;
  phone: string;
  emailVerified: boolean;
  phoneVerified: boolean;
  passwordHash: string;
  loyaltyPoints: number;
  favoriteProductIds: string[];
  favoriteStoreIds: string[];
  preferences: {
    emailPromos: boolean;
    smsOrders: boolean;
    digitalReleases: boolean;
    newsletter: boolean;
  };
  createdAt: string;
}

export type PublicClientAccount = Omit<ClientAccount, 'passwordHash'>;

export interface ClientSessionRecord {
  id: string;
  clientId: string;
  deviceLabel: string;
  ipAddress: string;
  createdAt: string;
  lastSeenAt: string;
  revokedAt: string | null;
}

export interface SupportTicket {
  id: string;
  clientId?: string;
  storeId?: string;
  orderId?: string;
  customerName: string;
  customerContact: string;
  subject: string;
  message: string;
  category: 'sav' | 'seller_contact' | 'delivery' | 'billing';
  status: 'open' | 'replied' | 'resolved';
  replies: { author: string; message: string; createdAt: string }[];
  createdAt: string;
}

export interface ReturnRequest {
  id: string;
  clientId?: string;
  orderId: string;
  orderNumber: string;
  itemSummary: string;
  reason: string;
  status: 'requested' | 'approved' | 'refunded' | 'rejected';
  createdAt: string;
}

export interface QuoteRequest {
  id: string;
  clientId?: string;
  storeId?: string;
  companyOrName: string;
  contact: string;
  itemsSummary: string;
  notes: string;
  status: 'submitted' | 'quoted' | 'accepted';
  estimatedAmount?: number;
  createdAt: string;
}

export interface ClientNotification {
  id: string;
  clientId: string;
  title: string;
  message: string;
  type: 'order' | 'promo' | 'support' | 'digital';
  read: boolean;
  createdAt: string;
}

export interface DigitalLibraryEntry {
  productId: string;
  productName: string;
  storeName: string;
  orderNumber: string;
  purchasedAt: string;
  type: ProductType;
  image: string;
  modules: DigitalModule[];
  progressPercent: number;
  completedModuleIds: string[];
  lastVideoModuleId?: string;
  lastPlaybackSeconds?: number;
}

export interface DownloadLog {
  id: string;
  clientId: string;
  productId: string;
  moduleId: string;
  fileName: string;
  downloadedAt: string;
}

export interface FaqItem {
  id: string;
  category: string;
  question: string;
  answer: string;
}

export interface StockReservation {
  id: string;
  cartSessionKey: string;
  variantId: string;
  quantity: number;
  expiresAt: string;
}

export interface ContentReport {
  id: string;
  targetType: 'product' | 'review' | 'store';
  targetId: string;
  reason: string;
  details: string;
  reporterContact?: string;
  status: 'open' | 'reviewed';
  createdAt: string;
}

export interface AfterSalesCase {
  id: string;
  clientId?: string;
  orderId: string;
  orderNumber: string;
  storeId?: string;
  storeName?: string;
  type: 'return' | 'exchange' | 'repair' | 'dispute';
  itemSummary: string;
  reason: string;
  status: 'open' | 'in_review' | 'approved' | 'resolved' | 'rejected';
  messages: { id: string; senderRole: 'client' | 'store' | 'support'; senderName: string; body: string; createdAt: string }[];
  createdAt: string;
}

export type OrderFrequency = 'ponctuelle' | 'mensuelle' | 'trimestrielle';

export interface B2BQuoteOffer {
  id: string;
  rfqId: string;
  storeId: string;
  storeName: string;
  unitPrice: number;
  moq: number;
  leadTimeDays: number;
  shippingFee: number;
  warranty: string;
  paymentTerms: string;
  validUntil: string;
  note?: string;
  status: 'proposed' | 'accepted' | 'declined';
  createdAt: string;
}

export interface B2BMessage {
  id: string;
  rfqId: string;
  senderRole: 'buyer' | 'seller';
  senderName: string;
  storeId?: string;
  body: string;
  createdAt: string;
}

export interface B2BRfqRequest {
  id: string;
  rfqNumber: string;
  clientId?: string;
  customerId?: string;
  companyOrName: string;
  contact: string;
  productId?: string;
  productName?: string;
  categoryName: string;
  quantity: number;
  specifications: string;
  targetBudget?: number;
  desiredLeadTimeDays: number;
  deliveryLocation: string;
  frequency: OrderFrequency;
  attachmentName?: string;
  status: 'open' | 'quoted' | 'negotiating' | 'converted';
  offers: B2BQuoteOffer[];
  messages: B2BMessage[];
  convertedOrderId?: string;
  convertedOrderNumber?: string;
  createdAt: string;
}

export interface SearchAnalyticsSummary {
  totalSearches: number;
  zeroResultCount: number;
  zeroResultRate: number;
  topZeroQueries: { query: string; count: number }[];
}
