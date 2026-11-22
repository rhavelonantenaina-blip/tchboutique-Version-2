import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  calculateCheckoutTotals,
  calculateLoyaltyPointsForAmount,
  canAccessStore,
  categorySupportsSizes,
  getEffectiveVariantPrice,
  getLoyaltyTierInfo,
  LOYALTY_RATE_AR_PER_POINT,
  normalizeSearchText,
  ROLE_PERMISSIONS,
  sanitizeClientAccount,
  sanitizeCustomer,
  sanitizeUser,
  slugify,
  validateCategoryDeletion,
  validatePromoCampaignDates,
  wouldCreateCategoryCycle,
} from '../../../../shared/rules.ts';
import type {
  AfterSalesCase,
  AuditLog,
  B2BMessage,
  B2BQuoteOffer,
  B2BRfqRequest,
  CatalogSnapshot,
  Category,
  ChannelType,
  ClientAccount,
  ClientNotification,
  ClientSessionRecord,
  ContentReport,
  Customer,
  DeliveryMethod,
  DeliveryTrackingLocation,
  DeliveryVehicle,
  DigitalLibraryEntry,
  DigitalModule,
  DownloadLog,
  FaqItem,
  LoyaltyTransaction,
  Order,
  OrderFrequency,
  OrderItem,
  OrderStoreAllocation,
  PaymentMethod,
  PaymentRecord,
  PosSession,
  PaymentDestination,
  Product,
  ProductOffer,
  ProductQuestion,
  ProductReview,
  ProductVariant,
  PromoCampaign,
  PromoCampaignKind,
  PublicClientAccount,
  PublicStaffUser,
  QuoteRequest,
  ReturnRequest,
  SearchAnalyticsSummary,
  StaffSessionRecord,
  StaffRole,
  StaffUser,
  StockMovement,
  StockRecord,
  StockReservation,
  Store,
  SubscriptionRecord,
  SupportTicket,
} from '../../../../shared/types.ts';
import {
  INITIAL_CATEGORIES,
  INITIAL_OFFERS,
  INITIAL_PRODUCTS,
  INITIAL_STOCK,
  INITIAL_STORES,
  INITIAL_VARIANTS,
} from '../../../../shared/catalog.seed.ts';
import {
  hashPassword,
  setSessionSecretProvider,
  validatePasswordStrength,
  verifyPassword,
} from '../../legacy/security/security.ts';
import { SqlitePersistence } from './sqlite.persistence.ts';
import type { PersistedStoreState } from './sqlite.persistence.ts';
import { PostgresPersistence } from './postgres.persistence.ts';

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function normalizePhone(input: string): string {
  return input.replace(/[^0-9+]/g, '').trim();
}

export class TechBoutiqueStore {
  stores: Store[] = clone(INITIAL_STORES);
  categories: Category[] = clone(INITIAL_CATEGORIES);
  products: Product[] = clone(INITIAL_PRODUCTS);
  variants: ProductVariant[] = clone(INITIAL_VARIANTS);
  stock: StockRecord[] = clone(INITIAL_STOCK);
  offers: ProductOffer[] = clone(INITIAL_OFFERS);
  stockMovements: StockMovement[] = [];
  stockReservations: StockReservation[] = [];
  customers: Customer[] = [];
  orders: Order[] = [];
  payments: PaymentRecord[] = [];
  posSessions: PosSession[] = [];
  paymentDestinations: PaymentDestination[] = [];
  staffUsers: StaffUser[] = [];
  staffSessions: StaffSessionRecord[] = [];
  subscriptions: SubscriptionRecord[] = [];
  auditLogs: AuditLog[] = [];

  // Client & Hybrid B2C/B2B front-office state
  clientAccounts: ClientAccount[] = [];
  clientSessions: ClientSessionRecord[] = [];
  reviews: ProductReview[] = [];
  questions: ProductQuestion[] = [];
  supportTickets: SupportTicket[] = [];
  returnRequests: ReturnRequest[] = [];
  afterSalesCases: AfterSalesCase[] = [];
  contentReports: ContentReport[] = [];
  quoteRequests: QuoteRequest[] = [];
  b2bRfqs: B2BRfqRequest[] = [];
  searchEvents: { query: string; resultsCount: number; createdAt: string }[] = [];
  notifications: ClientNotification[] = [];
  loyaltyTransactions: LoyaltyTransaction[] = [];
  promoCampaigns: PromoCampaign[] = [];
  digitalProgress: Map<string, { completedModuleIds: string[]; lastVideoModuleId?: string; lastPlaybackSeconds?: number }> =
    new Map();
  downloadLogs: DownloadLog[] = [];
  verificationChallenges: Map<
    string,
    { code: string; target: string; type: 'email' | 'phone' | 'reset'; expiresAt: number; attempts: number }
  > = new Map();
  private trackingPollCounts: Map<string, number> = new Map();
  faqItems: FaqItem[] = [];
  readonly db: SqlitePersistence;
  private remotePersistence: PostgresPersistence | null = null;
  private remoteSyncQueued = false;
  private remoteSyncing = false;
  private remoteSyncInFlight: Promise<void> | null = null;

  catalogVersion = 'v1-initial';
  settings = {
    hideOutOfStock: false,
  };

  constructor(dbPath?: string) {
    this.db = new SqlitePersistence(dbPath);
    if (!dbPath) {
      setSessionSecretProvider(() => this.db.getOrCreateSessionSecret());
    }
    this.loadFaqCatalog();

    const loaded = this.db.loadState();
    if (loaded) {
      this.stores = loaded.stores;
      this.categories = loaded.categories;
      this.products = loaded.products;
      this.variants = loaded.variants;
      this.stock = loaded.stock;
      this.offers = loaded.offers;
      this.stockMovements = loaded.stockMovements;
      this.stockReservations = loaded.stockReservations;
      this.customers = loaded.customers;
      this.orders = loaded.orders;
      this.payments = loaded.payments;
this.posSessions = loaded.posSessions;
      this.paymentDestinations = loaded.paymentDestinations ?? [];
      this.staffUsers = loaded.staffUsers;
      this.staffSessions = loaded.staffSessions;
      this.subscriptions = loaded.subscriptions;
      this.auditLogs = loaded.auditLogs;
      this.clientAccounts = loaded.clientAccounts;
      this.clientSessions = loaded.clientSessions;
      this.reviews = loaded.reviews;
      this.questions = loaded.questions;
      this.supportTickets = loaded.supportTickets;
      this.returnRequests = loaded.returnRequests;
      this.afterSalesCases = loaded.afterSalesCases;
      this.contentReports = loaded.contentReports;
      this.quoteRequests = loaded.quoteRequests;
      this.b2bRfqs = loaded.b2bRfqs;
      this.searchEvents = loaded.searchEvents;
      this.notifications = loaded.notifications;
      this.downloadLogs = loaded.downloadLogs;
      this.loyaltyTransactions = loaded.loyaltyTransactions ?? [];
      this.promoCampaigns = loaded.promoCampaigns ?? [];
      this.digitalProgress = new Map(loaded.digitalProgress);
      this.trackingPollCounts = new Map(loaded.trackingPollCounts);
      this.catalogVersion = loaded.catalogVersion;
      this.settings = loaded.settings;
      let needsSave = this.reconcileLoyaltyPoints();
      if (this.promoCampaigns.length === 0) {
        this.seedPromoCampaigns();
        needsSave = true;
      }
      if (needsSave) {
        this.save();
      }
    } else {
      this.seedStaffUsers();
      this.seedCustomersAndOrders();
      this.seedSubscriptions();
      this.seedClientFrontOfficeData();
      this.seedHybridB2BAndAfterSales();
      this.seedPromoCampaigns();
      this.save();
    }
  }

  get databaseMode(): 'sqlite-memory' | 'sqlite-persistent' | 'sqlite+postgres' {
    if (this.remotePersistence) return 'sqlite+postgres';
    return this.db.isMemory ? 'sqlite-memory' : 'sqlite-persistent';
  }

  buildPersistedState(): PersistedStoreState {
    return {
      catalogVersion: this.catalogVersion,
      settings: this.settings,
      stores: this.stores,
      categories: this.categories,
      products: this.products,
      variants: this.variants,
      stock: this.stock,
      offers: this.offers,
      stockMovements: this.stockMovements,
      stockReservations: this.stockReservations,
      customers: this.customers,
      orders: this.orders,
      payments: this.payments,
      posSessions: this.posSessions,
      paymentDestinations: this.paymentDestinations,
      staffUsers: this.staffUsers,
      staffSessions: this.staffSessions,
      subscriptions: this.subscriptions,
      auditLogs: this.auditLogs,
      clientAccounts: this.clientAccounts,
      clientSessions: this.clientSessions,
      reviews: this.reviews,
      questions: this.questions,
      supportTickets: this.supportTickets,
      returnRequests: this.returnRequests,
      afterSalesCases: this.afterSalesCases,
      contentReports: this.contentReports,
      quoteRequests: this.quoteRequests,
      b2bRfqs: this.b2bRfqs,
      searchEvents: this.searchEvents,
      notifications: this.notifications,
      downloadLogs: this.downloadLogs,
      loyaltyTransactions: this.loyaltyTransactions,
      promoCampaigns: this.promoCampaigns,
      digitalProgress: Array.from(this.digitalProgress.entries()),
      trackingPollCounts: Array.from(this.trackingPollCounts.entries()),
    };
  }

  save(): void {
    const state = this.buildPersistedState();
    this.db.saveState(state);
    this.enqueueRemoteSync(state);
  }

  /**
   * Attaches a PostgreSQL persistence backend. Called once at boot when PG is
   * configured. Loads durable PG state if present (hydrate), otherwise seeds PG
   * from the current working state. All subsequent save() calls mirror to PG
   * inside a single ACID transaction.
   */
  async attachPostgres(persistence: PostgresPersistence, options: { preferRemote?: boolean } = {}): Promise<void> {
    await persistence.initialize();
    const remote = await persistence.loadState();
    if (remote) {
      if (options.preferRemote !== false) {
        this.hydrateFromState(remote);
      }
    }
    this.remotePersistence = persistence;
    this.enqueueRemoteSync(this.buildPersistedState());
    await this.remoteSyncInFlight;
  }

  private hydrateFromState(loaded: PersistedStoreState): void {
    this.stores = loaded.stores;
    this.categories = loaded.categories;
    this.products = loaded.products;
    this.variants = loaded.variants;
    this.stock = loaded.stock;
    this.offers = loaded.offers;
    this.stockMovements = loaded.stockMovements;
    this.stockReservations = loaded.stockReservations;
    this.customers = loaded.customers;
    this.orders = loaded.orders;
    this.payments = loaded.payments;
this.posSessions = loaded.posSessions;
    this.paymentDestinations = loaded.paymentDestinations ?? [];
    this.staffUsers = loaded.staffUsers;
    this.staffSessions = loaded.staffSessions;
    this.subscriptions = loaded.subscriptions;
    this.auditLogs = loaded.auditLogs;
    this.clientAccounts = loaded.clientAccounts;
    this.clientSessions = loaded.clientSessions;
    this.reviews = loaded.reviews;
    this.questions = loaded.questions;
    this.supportTickets = loaded.supportTickets;
    this.returnRequests = loaded.returnRequests;
    this.afterSalesCases = loaded.afterSalesCases;
    this.contentReports = loaded.contentReports;
    this.quoteRequests = loaded.quoteRequests;
    this.b2bRfqs = loaded.b2bRfqs;
    this.searchEvents = loaded.searchEvents;
    this.notifications = loaded.notifications;
    this.downloadLogs = loaded.downloadLogs;
    this.loyaltyTransactions = loaded.loyaltyTransactions ?? [];
    this.promoCampaigns = loaded.promoCampaigns ?? [];
    this.digitalProgress = new Map(loaded.digitalProgress);
    this.trackingPollCounts = new Map(loaded.trackingPollCounts);
    this.catalogVersion = loaded.catalogVersion;
    this.settings = loaded.settings;
  }

  private enqueueRemoteSync(state: PersistedStoreState): void {
    if (!this.remotePersistence) return;
    this.remoteSyncQueued = true;
    if (this.remoteSyncInFlight) return;
    this.remoteSyncInFlight = this.flushRemoteSyncLoop(state);
  }

  private async flushRemoteSyncLoop(initialState: PersistedStoreState): Promise<void> {
    let state = initialState;
    while (this.remoteSyncQueued && this.remotePersistence) {
      this.remoteSyncQueued = false;
      this.remoteSyncing = true;
      try {
        await this.remotePersistence.saveState(state);
      } catch (error) {
        console.error('[PostgresPersistence] saveState failed:', error);
        this.remoteSyncQueued = true;
        break;
      } finally {
        this.remoteSyncing = false;
      }
      state = this.buildPersistedState();
    }
    this.remoteSyncInFlight = null;
  }

  /** Awaits any pending PostgreSQL mirror write (for graceful shutdown). */
  async flushRemoteSync(): Promise<void> {
    if (this.remoteSyncInFlight) {
      await this.remoteSyncInFlight;
    }
  }

  /**
   * Atomic execution guard. Snapshots the mutable in-memory state, runs `fn`,
   * and on success persists once (single ACID transaction to SQLite + PG mirror).
   * If `fn` throws, the snapshot is restored so stock/order/payment mutations
   * never leave partial state behind (rollback semantics for the working store).
   */
  runAtomic<T>(fn: () => T): T {
    const snapshot = this.snapshotState();
    try {
      const result = fn();
      this.save();
      return result;
    } catch (error) {
      this.restoreState(snapshot);
      throw error;
    }
  }

  private snapshotState(): PersistedStoreState {
    return clone(this.buildPersistedState());
  }

  private restoreState(snapshot: PersistedStoreState): void {
    this.hydrateFromState(snapshot);
  }

  async closeRemote(): Promise<void> {
    await this.flushRemoteSync();
    if (this.remotePersistence) {
      await this.remotePersistence.close();
      this.remotePersistence = null;
    }
  }

  private bumpVersion(): void {
    this.catalogVersion = `v1-${Date.now()}`;
  }

  private seedStaffUsers(): void {
    if (process.env.NODE_ENV === 'production') {
      this.bootstrapProductionSuperadmin();
      return;
    }
    // Passwords are only used as scrypt hashes for demo authentication; never returned in API responses.
    this.staffUsers = [
      {
        id: 'usr-superadmin',
        name: 'Hery Rasolofo (Superadmin)',
        email: 'superadmin@techboutique.mg',
        role: 'SUPERADMIN',
        storeIds: this.stores.map((s) => s.id),
        permissions: ROLE_PERMISSIONS.SUPERADMIN,
        active: true,
        passwordHash: hashPassword('SuperAdmin2026!'),
      },
      {
        id: 'usr-admin-technova',
        name: 'Miora Rakoto (Admin TechNova)',
        email: 'admin.technova@techboutique.mg',
        role: 'ADMIN',
        storeIds: ['store-technova', 'store-infoconnect'],
        permissions: ROLE_PERMISSIONS.ADMIN,
        active: true,
        passwordHash: hashPassword('AdminNova2026!'),
      },
      {
        id: 'usr-admin-modastyle',
        name: 'Fanja Randria (Admin ModaStyle)',
        email: 'admin.modastyle@techboutique.mg',
        role: 'ADMIN',
        storeIds: ['store-modastyle', 'store-urbanshoes'],
        permissions: ROLE_PERMISSIONS.ADMIN,
        active: true,
        passwordHash: hashPassword('AdminModa2026!'),
      },
      {
        id: 'usr-manager',
        name: 'Tiana Rajaona (Manager)',
        email: 'manager@techboutique.mg',
        role: 'MANAGER',
        storeIds: ['store-technova', 'store-modastyle', 'store-urbanshoes'],
        permissions: ROLE_PERMISSIONS.MANAGER,
        active: true,
        passwordHash: hashPassword('Manager2026!'),
      },
      {
        id: 'usr-cashier',
        name: 'Lova Andriana (Caissier POS)',
        email: 'caissier@techboutique.mg',
        role: 'CASHIER',
        storeIds: ['store-technova', 'store-urbanshoes'],
        permissions: ROLE_PERMISSIONS.CASHIER,
        active: true,
        passwordHash: hashPassword('Caissier2026!'),
      },
    ];
  }

  /**
   * Production has no seeded credentials. The very first privileged account is
   * supplied by deployment secrets and then persisted in the configured DB.
   * All later ADMIN accounts are created by this superadmin from the dashboard.
   */
  private bootstrapProductionSuperadmin(): void {
    const email = process.env.BOOTSTRAP_SUPERADMIN_EMAIL?.trim().toLowerCase() ?? '';
    const password = process.env.BOOTSTRAP_SUPERADMIN_PASSWORD ?? '';
    const name = process.env.BOOTSTRAP_SUPERADMIN_NAME?.trim().slice(0, 120) || 'Superadmin TechBoutique';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error('BOOTSTRAP_SUPERADMIN_EMAIL doit contenir une adresse email valide en production.');
    }
    const passwordCheck = validatePasswordStrength(password);
    if (!passwordCheck.ok || password.length < 12) {
      throw new Error('BOOTSTRAP_SUPERADMIN_PASSWORD doit contenir au moins 12 caractères, avec lettres et chiffres.');
    }
    this.staffUsers = [{
      id: `usr-${crypto.randomUUID().slice(0, 8)}`,
      name,
      email,
      role: 'SUPERADMIN',
      storeIds: this.stores.map((store) => store.id),
      permissions: ROLE_PERMISSIONS.SUPERADMIN,
      active: true,
      passwordHash: hashPassword(password),
    }];
  }

  private seedCustomersAndOrders(): void {
    this.customers = [
      {
        id: 'cust-001',
        type: 'individual',
        name: 'Andry Rakotomalala',
        email: 'andry.rakoto@example.mg',
        phone: '+261 34 12 456 78',
        addresses: [
          {
            id: 'addr-001',
            label: 'Domicile Analakely',
            street: 'Lot II M 45 Avenue de l’Indépendance',
            city: 'Antananarivo',
            postalCode: '101',
            isDefault: true,
          },
          {
            id: 'addr-001b',
            label: 'Bureau Ankorondrano',
            street: 'Immeuble Ny Havana Box 12',
            city: 'Antananarivo',
            postalCode: '101',
            isDefault: false,
            isBilling: true,
          },
        ],
        storeIds: ['store-technova', 'store-urbanshoes', 'store-digimedia', 'store-medialearn'],
        status: 'active',
        notes: 'Client régulier matériel informatique et formations.',
        creditBalance: 0,
        totalSpent: 1250000,
        orderCount: 2,
        createdAt: '2026-02-01T09:00:00.000Z',
      },
      {
        id: 'cust-002',
        type: 'business',
        name: 'Cabinet Horizon Conseil SARL',
        email: 'achats@horizon-conseil.mg',
        phone: '+261 32 88 210 15',
        addresses: [
          {
            id: 'addr-002',
            label: 'Siège Ivandry',
            street: 'Immeuble Galaxie Bureau 3B',
            city: 'Antananarivo',
            postalCode: '101',
            isDefault: true,
          },
          {
            id: 'addr-003',
            label: 'Agence Fianarantsoa',
            street: 'Rue Rainandriamampandry 18',
            city: 'Fianarantsoa',
            postalCode: '301',
            isDefault: false,
          },
        ],
        storeIds: ['store-technova', 'store-infoconnect', 'store-medialearn'],
        status: 'active',
        notes: 'Facturation entreprise avec TVA 20%.',
        creditBalance: 450000,
        totalSpent: 4820000,
        orderCount: 4,
        createdAt: '2026-01-25T10:30:00.000Z',
      },
      {
        id: 'cust-003',
        type: 'individual',
        name: 'Soa Razafindrabe',
        email: 'soa.razaf@example.mg',
        phone: '+261 33 71 904 22',
        addresses: [
          {
            id: 'addr-004',
            label: 'Fianarantsoa Centre',
            street: 'Quartier Tsianolondroa 12',
            city: 'Fianarantsoa',
            postalCode: '301',
            isDefault: true,
          },
        ],
        storeIds: ['store-modastyle', 'store-digimedia'],
        status: 'active',
        notes: 'Préfère le retrait en boutique ModaStyle.',
        creditBalance: 0,
        totalSpent: 315000,
        orderCount: 1,
        createdAt: '2026-02-14T14:20:00.000Z',
      },
    ];

    this.posSessions = [
      {
        id: 'pos-sess-001',
        storeId: 'store-technova',
        cashierId: 'usr-cashier',
        cashierName: 'Lova Andriana (Caissier POS)',
        openedAt: new Date().toISOString(),
        closedAt: null,
        openingFloat: 200000,
        closingFloat: null,
        salesCount: 0,
        totalCash: 0,
        totalCard: 0,
        totalMobileMoney: 0,
        totalCredit: 0,
        status: 'open',
      },
    ];

    this.stockMovements = [
      {
        id: 'mov-001',
        productId: this.products[0].id,
        variantId: this.variants[0].id,
        storeId: this.products[0].storeId,
        type: 'in',
        quantity: 12,
        reference: 'BR-2026-001',
        note: 'Réception stock initial vérifié',
        userId: 'usr-admin-modastyle',
        userName: 'Fanja Randria (Admin ModaStyle)',
        createdAt: '2026-02-20T09:15:00.000Z',
      },
    ];
  }

  private seedSubscriptions(): void {
    const planPrices = { starter: 75000, pro: 150000, enterprise: 320000 };
    const now = new Date().toISOString();
    this.subscriptions = this.stores.map((s, idx) => ({
      id: `sub-${idx + 1}`,
      storeId: s.id,
      storeName: s.name,
      plan: s.subscriptionPlan,
      monthlyFee: planPrices[s.subscriptionPlan],
      status: 'active',
      renewalDate: '2026-12-01',
      billingNote: undefined,
      createdAt: now,
      updatedAt: now,
    }));
  }

  private seedClientFrontOfficeData(): void {
    this.clientAccounts = [
      {
        id: 'cli-001',
        customerId: 'cust-001',
        name: 'Andry Rakotomalala',
        email: 'andry.rakoto@example.mg',
        phone: '+261 34 12 456 78',
        emailVerified: true,
        phoneVerified: true,
        passwordHash: hashPassword('Client2026!'),
        loyaltyPoints: 0,
        favoriteProductIds: ['prod-049', 'prod-101', 'prod-121'],
        favoriteStoreIds: ['store-technova', 'store-medialearn'],
        preferences: {
          emailPromos: true,
          smsOrders: true,
          digitalReleases: true,
          newsletter: true,
        },
        createdAt: '2026-02-01T09:00:00.000Z',
      },
      {
        id: 'cli-002',
        customerId: 'cust-003',
        name: 'Soa Razafindrabe',
        email: 'soa.razaf@example.mg',
        phone: '+261 33 71 904 22',
        emailVerified: true,
        phoneVerified: false,
        passwordHash: hashPassword('SoaClient2026!'),
        loyaltyPoints: 0,
        favoriteProductIds: ['prod-001', 'prod-025'],
        favoriteStoreIds: ['store-modastyle'],
        preferences: {
          emailPromos: true,
          smsOrders: false,
          digitalReleases: false,
          newsletter: true,
        },
        createdAt: '2026-02-14T14:20:00.000Z',
      },
    ];

    // Seed an initial paid order with digital + physical items for cli-001 (Andry) so Digital Library & Orders are rich immediately
    const ebookVar = this.variants.find((v) => v.storeId === 'store-digimedia')!;
    const ebookProd = this.products.find((p) => p.id === ebookVar.productId)!;
    const courseVar = this.variants.find((v) => v.storeId === 'store-medialearn')!;
    const courseProd = this.products.find((p) => p.id === courseVar.productId)!;
    const techVar = this.variants.find((v) => v.storeId === 'store-technova')!;
    const techProd = this.products.find((p) => p.id === techVar.productId)!;

    const seededOrderId = 'ord-seed-1000';
    const ebookPrice = getEffectiveVariantPrice(ebookVar);
    const coursePrice = getEffectiveVariantPrice(courseVar);
    const techPrice = getEffectiveVariantPrice(techVar);
    const total = ebookPrice + coursePrice + techPrice;

    this.orders.push({
      id: seededOrderId,
      orderNumber: 'CMD-1000',
      idempotencyKey: 'seed-cmd-1000',
      customerId: 'cust-001',
      customerName: 'Andry Rakotomalala',
      customerPhone: '+261 34 12 456 78',
      customerEmail: 'andry.rakoto@example.mg',
      deliveryMethod: 'delivery',
      deliveryVehicle: 'voiture',
      deliveryAddress: 'Lot II M 45 Avenue de l’Indépendance, Antananarivo 101',
      billingAddress: 'Immeuble Ny Havana Box 12, Antananarivo 101',
      items: [
        {
          id: 'oi-seed-1',
          productId: ebookProd.id,
          variantId: ebookVar.id,
          storeId: ebookProd.storeId,
          productName: ebookProd.name,
          variantName: ebookVar.name,
          sku: ebookVar.sku,
          quantity: 1,
          unitPrice: ebookPrice,
          originalUnitPrice: ebookVar.price,
          tvaRate: ebookProd.tvaRate,
          subtotal: ebookPrice,
        },
        {
          id: 'oi-seed-2',
          productId: courseProd.id,
          variantId: courseVar.id,
          storeId: courseProd.storeId,
          productName: courseProd.name,
          variantName: courseVar.name,
          sku: courseVar.sku,
          quantity: 1,
          unitPrice: coursePrice,
          originalUnitPrice: courseVar.price,
          tvaRate: courseProd.tvaRate,
          subtotal: coursePrice,
        },
        {
          id: 'oi-seed-3',
          productId: techProd.id,
          variantId: techVar.id,
          storeId: techProd.storeId,
          productName: techProd.name,
          variantName: techVar.name,
          sku: techVar.sku,
          quantity: 1,
          unitPrice: techPrice,
          originalUnitPrice: techVar.price,
          tvaRate: techProd.tvaRate,
          subtotal: techPrice,
        },
      ],
      storeAllocations: [
        { storeId: ebookProd.storeId, storeName: 'DigiMedia Store', subtotal: ebookPrice, status: 'confirmed', itemsCount: 1 },
        { storeId: courseProd.storeId, storeName: 'MediaLearn Digital', subtotal: coursePrice, status: 'confirmed', itemsCount: 1 },
        { storeId: techProd.storeId, storeName: 'TechNova Informatique', subtotal: techPrice, status: 'confirmed', itemsCount: 1 },
      ],
      subtotalAmount: total,
      discountAmount: 0,
      shippingFee: 0,
      totalAmount: total,
      estimatedDeliveryDate: '2026-04-12',
      paymentStatus: 'paid',
      status: 'confirmed',
      source: 'marketplace',
      createdAt: '2026-03-18T10:30:00.000Z',
    });

    this.payments.push({
      id: 'pay-seed-1000',
      orderId: seededOrderId,
      idempotencyKey: 'seed-pay-1000',
      method: 'mobile_money',
      amount: total,
      status: 'confirmed',
      reference: 'MVOLA-2026-88412',
      createdAt: '2026-03-18T10:31:00.000Z',
    });

    // Seed a shipped ('ready' = Expédié) physical order for cli-001 so real-time GPS delivery tracking is immediately active
    const shoesVar = this.variants.find((v) => v.storeId === 'store-urbanshoes') ?? techVar;
    const shoesProd = this.products.find((p) => p.id === shoesVar.productId) ?? techProd;
    const shoesPrice = getEffectiveVariantPrice(shoesVar);
    const shippedTotal = techPrice + shoesPrice;

    this.orders.unshift({
      id: 'ord-seed-1001',
      orderNumber: 'CMD-1001',
      idempotencyKey: 'seed-cmd-1001',
      customerId: 'cust-001',
      customerName: 'Andry Rakotomalala',
      customerPhone: '+261 34 12 456 78',
      customerEmail: 'andry.rakoto@example.mg',
      deliveryMethod: 'delivery',
      deliveryVehicle: 'moto',
      deliveryAddress: 'Lot II M 45 Avenue de l’Indépendance, Analakely, Antananarivo 101',
      billingAddress: 'Immeuble Ny Havana Box 12, Ankorondrano, Antananarivo 101',
      items: [
        {
          id: 'oi-seed-1001-1',
          productId: techProd.id,
          variantId: techVar.id,
          storeId: techProd.storeId,
          productName: techProd.name,
          variantName: techVar.name,
          sku: techVar.sku,
          quantity: 1,
          unitPrice: techPrice,
          originalUnitPrice: techVar.price,
          tvaRate: techProd.tvaRate,
          subtotal: techPrice,
        },
        {
          id: 'oi-seed-1001-2',
          productId: shoesProd.id,
          variantId: shoesVar.id,
          storeId: shoesProd.storeId,
          productName: shoesProd.name,
          variantName: shoesVar.name,
          sku: shoesVar.sku,
          quantity: 1,
          unitPrice: shoesPrice,
          originalUnitPrice: shoesVar.price,
          tvaRate: shoesProd.tvaRate,
          subtotal: shoesPrice,
        },
      ],
      storeAllocations: [
        { storeId: techProd.storeId, storeName: 'TechNova Informatique', subtotal: techPrice, status: 'ready', itemsCount: 1 },
        { storeId: shoesProd.storeId, storeName: 'Urban Shoes Analakely', subtotal: shoesPrice, status: 'ready', itemsCount: 1 },
      ],
      subtotalAmount: shippedTotal,
      discountAmount: 0,
      shippingFee: 0,
      totalAmount: shippedTotal,
      estimatedDeliveryDate: '2026-04-02',
      paymentStatus: 'paid',
      status: 'ready',
      source: 'marketplace',
      createdAt: '2026-03-22T08:15:00.000Z',
    });

    this.payments.unshift({
      id: 'pay-seed-1001',
      orderId: 'ord-seed-1001',
      idempotencyKey: 'seed-pay-1001',
      method: 'card',
      amount: shippedTotal,
      status: 'confirmed',
      reference: 'VISA-2026-44910',
      createdAt: '2026-03-22T08:16:00.000Z',
    });

    this.digitalProgress.set(`cli-001:${ebookProd.id}`, {
      completedModuleIds: ebookProd.digitalModules?.[0] ? [ebookProd.digitalModules[0].id] : [],
    });
    this.digitalProgress.set(`cli-001:${courseProd.id}`, {
      completedModuleIds: [],
      lastVideoModuleId: courseProd.digitalModules?.[0]?.id,
      lastPlaybackSeconds: 415,
    });

    this.reconcileLoyaltyPoints();

    this.reviews = [
      {
        id: 'rev-001',
        productId: techProd.id,
        customerId: 'cust-001',
        authorName: 'Andry Rakotomalala',
        rating: 5,
        title: 'Livraison rapide et matériel conforme',
        comment: 'Équipement testé sur place chez TechNova, facture TVA conforme et performances impeccables.',
        verifiedPurchase: true,
        createdAt: '2026-03-20T14:00:00.000Z',
      },
      {
        id: 'rev-002',
        productId: 'prod-001',
        customerId: 'cust-003',
        authorName: 'Soa Razafindrabe',
        rating: 5,
        title: 'Coupe soignée et tissu respirant',
        comment: 'Retrait prêt en 2h à Fianarantsoa, la taille correspond exactement au guide.',
        verifiedPurchase: true,
        createdAt: '2026-03-15T11:20:00.000Z',
      },
    ];

    this.questions = [
      {
        id: 'qa-001',
        productId: techProd.id,
        storeId: 'store-technova',
        authorName: 'Haja R.',
        question: 'La garantie 24 mois couvre-t-elle aussi la batterie et le chargeur d’origine ?',
        answer: 'Oui, la garantie constructeur TechNova couvre les défauts matériels pendant 24 mois (batterie 12 mois) dans notre atelier à Ankorondrano.',
        answeredBy: 'TechNova Informatique',
        createdAt: '2026-03-10T09:00:00.000Z',
      },
      {
        id: 'qa-002',
        productId: 'prod-025',
        storeId: 'store-urbanshoes',
        authorName: 'Niry M.',
        question: 'Puis-je essayer deux pointures différentes lors du retrait à Analakely ?',
        answer: 'Tout à fait, le Click & Collect Urban Shoes vous permet d’essayer en boutique avant de finaliser.',
        answeredBy: 'Urban Shoes Analakely',
        createdAt: '2026-03-11T16:10:00.000Z',
      },
    ];

    this.notifications = [
      {
        id: 'notif-003',
        clientId: 'cli-001',
        title: 'Commande CMD-1001 expédiée',
        message: 'Votre colis est en route vers Antananarivo. Consultez le suivi GPS en temps réel depuis votre espace commandes.',
        type: 'order',
        read: false,
        createdAt: '2026-03-22T09:15:00.000Z',
      },
      {
        id: 'notif-001',
        clientId: 'cli-001',
        title: 'Contenus numériques débloqués',
        message: `Vos achats ${ebookProd.name} et ${courseProd.name} sont prêts dans votre Bibliothèque numérique.`,
        type: 'digital',
        read: false,
        createdAt: '2026-03-18T10:32:00.000Z',
      },
      {
        id: 'notif-002',
        clientId: 'cli-001',
        title: 'Code promo actif : BIENVENUE10',
        message: 'Profitez de -10% supplémentaires dès 50 000 Ar sur tout le catalogue multi-boutiques.',
        type: 'promo',
        read: false,
        createdAt: '2026-03-21T08:00:00.000Z',
      },
    ];

    this.faqItems = [
      {
        id: 'faq-1',
        category: 'Commandes & Livraison',
        question: 'Comment fonctionne le panier multi-boutiques ?',
        answer: 'Vous pouvez commander des articles provenant de nos 6 boutiques dans un seul panier. Chaque enseigne prépare son colis ou met votre retrait Click & Collect à disposition selon sa ville (Antananarivo, Fianarantsoa, etc.).',
      },
      {
        id: 'faq-2',
        category: 'Commandes & Livraison',
        question: 'Quels sont les délais de livraison et options de retrait ?',
        answer: 'La livraison express à Antananarivo et Fianarantsoa est assurée sous 24 à 48h ouvrées. Le retrait Click & Collect en boutique est disponible dès 2h après validation de votre paiement.',
      },
      {
        id: 'faq-3',
        category: 'Paiements & Factures',
        question: 'Quels modes de paiement sont acceptés sur TechBoutique ?',
        answer: 'Nous acceptons Mobile Money (MVola, Orange Money, Airtel Money), Carte Bancaire Visa/Mastercard, le paiement à la livraison sur les zones éligibles ainsi que le règlement au guichet lors du retrait en boutique.',
      },
      {
        id: 'faq-4',
        category: 'Paiements & Factures',
        question: 'Comment télécharger ma facture PDF ?',
        answer: 'Rendez-vous dans votre Espace Client > Mes commandes & retours puis cliquez sur le bouton Facture PDF à côté de la commande concernée.',
      },
      {
        id: 'faq-5',
        category: 'Bibliothèque Numérique',
        question: 'Quand mes ebooks, licences et formations sont-ils disponibles ?',
        answer: 'Dès la confirmation du paiement, vos supports PDF, fichiers audio et modules vidéo apparaissent instantanément dans votre Bibliothèque numérique et sont consultables à tout moment.',
      },
      {
        id: 'faq-6',
        category: 'Retours & SAV',
        question: 'Quel est le délai de retour et comment ouvrir un dossier SAV ?',
        answer: "Vous disposez de 14 jours après réception pour initier un retour ou un échange depuis votre Espace Client > Mes commandes & retours, ou via le formulaire SAV de ce Centre d'aide.",
      },
      {
        id: 'faq-7',
        category: 'Retours & SAV',
        question: "Quelle garantie s'applique sur le matériel informatique et réseau ?",
        answer: 'Tous les ordinateurs, composants et équipements réseau vendus par TechNova et InfoConnect bénéficient d’une garantie vendeur de 12 mois minimum avec diagnostic SAV local.',
      },
      {
        id: 'faq-8',
        category: 'Compte & Devis B2B',
        question: 'Comment demander un devis entreprise (RFQ) ou des tarifs par volume ?',
        answer: 'Accédez au Portail Pro / B2B pour bénéficier des paliers de prix par quantité (MOQ), ou soumettez votre liste de références via le formulaire Demander un devis ci-dessous.',
      },
    ];
    try {
      const srcFaqPath = path.resolve(process.cwd(), 'src', 'data', 'faq.json');
      const publicFaqPath = path.resolve(process.cwd(), 'public', 'data', 'faq.json');
      const faqFilePath = fs.existsSync(srcFaqPath) ? srcFaqPath : publicFaqPath;
      if (fs.existsSync(faqFilePath)) {
        const parsed = JSON.parse(fs.readFileSync(faqFilePath, 'utf-8')) as FaqItem[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          this.faqItems = parsed;
        }
      }
    } catch {
      // Keep default seeded FAQ items if local JSON cannot be read
    }
  }

  private loadFaqCatalog(): void {
    try {
      const srcFaqPath = path.resolve(process.cwd(), 'src', 'data', 'faq.json');
      const publicFaqPath = path.resolve(process.cwd(), 'public', 'data', 'faq.json');
      const faqFilePath = fs.existsSync(srcFaqPath) ? srcFaqPath : publicFaqPath;
      if (fs.existsSync(faqFilePath)) {
        const parsed = JSON.parse(fs.readFileSync(faqFilePath, 'utf-8')) as FaqItem[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          this.faqItems = parsed;
        }
      }
    } catch {
      // Keep seeded FAQ items
    }
  }

  addAudit(entry: Omit<AuditLog, 'id' | 'createdAt'>): void {
    this.auditLogs.unshift({
      ...entry,
      id: `aud-${crypto.randomUUID().slice(0, 8)}`,
      createdAt: new Date().toISOString(),
    });
    if (this.auditLogs.length > 300) {
      this.auditLogs.length = 300;
    }
  }

  getPublicUserById(id: string): PublicStaffUser | null {
    const found = this.staffUsers.find((u) => u.id === id);
    return found ? sanitizeUser(found) : null;
  }

  listManagedStaffUsers(actor: PublicStaffUser): PublicStaffUser[] {
    return this.staffUsers
      .filter((user) => {
        if (actor.role === 'SUPERADMIN') return true;
        if (user.role === 'SUPERADMIN' || user.role === 'ADMIN') return false;
        return user.storeIds.some((storeId) => actor.storeIds.includes(storeId));
      })
      .map(sanitizeUser);
  }

  createManagedStaffUser(
    actor: PublicStaffUser,
    input: { name?: unknown; email?: unknown; password?: unknown; role?: unknown; storeIds?: unknown },
  ): { ok: true; user: PublicStaffUser } | { ok: false; error: string } {
    const role = input.role as StaffRole;
    if (role === 'SUPERADMIN') {
      return { ok: false, error: 'Un superadmin est provisionné hors interface, jamais depuis le dashboard.' };
    }
    if (role !== 'ADMIN' && role !== 'MANAGER' && role !== 'CASHIER') {
      return { ok: false, error: 'Rôle utilisateur invalide.' };
    }
    if (role === 'ADMIN' && actor.role !== 'SUPERADMIN') {
      return { ok: false, error: 'Seul le superadmin peut créer un administrateur de boutique.' };
    }

    const email = String(input.email ?? '').trim().toLowerCase().slice(0, 160);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || this.staffUsers.some((user) => user.email.toLowerCase() === email)) {
      return { ok: false, error: 'Email invalide ou déjà utilisé.' };
    }
    const password = String(input.password ?? '');
    const passwordCheck = validatePasswordStrength(password);
    if (!passwordCheck.ok) return passwordCheck;

    const requestedStoreIds = Array.isArray(input.storeIds)
      ? Array.from(new Set(input.storeIds.map(String).map((id) => id.trim()).filter(Boolean)))
      : [];
    const storeIds = requestedStoreIds.length > 0 ? requestedStoreIds : [...actor.storeIds];
    if (storeIds.length === 0 || !storeIds.every((storeId) => this.stores.some((store) => store.id === storeId))) {
      return { ok: false, error: 'Au moins une boutique valide doit être attribuée.' };
    }
    if (actor.role !== 'SUPERADMIN' && !storeIds.every((storeId) => actor.storeIds.includes(storeId))) {
      return { ok: false, error: 'Vous ne pouvez attribuer que vos propres boutiques.' };
    }

    const name = String(input.name ?? '').replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 120) || email;
    const user: StaffUser = {
      id: `usr-${crypto.randomUUID().slice(0, 8)}`,
      name,
      email,
      role,
      storeIds,
      permissions: ROLE_PERMISSIONS[role],
      active: true,
      passwordHash: hashPassword(password),
    };
    this.staffUsers.push(user);
    this.addAudit({
      entityType: 'user',
      entityId: user.id,
      action: 'create',
      actorId: actor.id,
      actorName: actor.name,
      storeId: storeIds[0] ?? null,
      summary: `Création compte ${user.email} (${user.role})`,
    });
    this.save();
    return { ok: true, user: sanitizeUser(user) };
  }

  /**
   * Provision (or reset) the single SUPERADMIN account from trusted input.
   * Intended for CLI / deployment scripts only — never exposed via the public API.
   * On an empty database it creates the account. If a superadmin already exists,
   * it resets that account's password instead of creating a duplicate.
   */
  provisionSuperadmin(input: {
    email?: unknown;
    password?: unknown;
    name?: unknown;
  }):
    | { ok: true; user: PublicStaffUser; mode: 'created' | 'reset' }
    | { ok: false; error: string } {
    const email = String(input.email ?? '').trim().toLowerCase().slice(0, 160);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return { ok: false, error: 'Email invalide.' };
    }
    const password = String(input.password ?? '');
    const passwordCheck = validatePasswordStrength(password);
    if (!passwordCheck.ok) return passwordCheck;
    if (password.length < 12) {
      return { ok: false, error: 'Le mot de passe superadmin doit contenir au moins 12 caractères.' };
    }
    const name =
      String(input.name ?? '').replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 120) ||
      'Superadmin TechBoutique';
    const allStoreIds = this.stores.map((store) => store.id);
    const now = new Date().toISOString();

    const existingSuper = this.staffUsers.find((user) => user.role === 'SUPERADMIN');
    if (existingSuper) {
      existingSuper.email = email;
      existingSuper.name = name;
      existingSuper.storeIds = allStoreIds;
      existingSuper.permissions = ROLE_PERMISSIONS.SUPERADMIN;
      existingSuper.active = true;
      existingSuper.passwordHash = hashPassword(password);
      this.addAudit({
        entityType: 'user',
        entityId: existingSuper.id,
        action: 'superadmin.reset',
        actorId: existingSuper.id,
        actorName: 'provisioning-cli',
        storeId: null,
        summary: `Réinitialisation du compte superadmin ${email}`,
      });
      this.save();
      return { ok: true, user: sanitizeUser(existingSuper), mode: 'reset' };
    }

    const user: StaffUser = {
      id: `usr-${crypto.randomUUID().slice(0, 8)}`,
      name,
      email,
      role: 'SUPERADMIN',
      storeIds: allStoreIds,
      permissions: ROLE_PERMISSIONS.SUPERADMIN,
      active: true,
      passwordHash: hashPassword(password),
    };
    this.staffUsers.push(user);
    this.addAudit({
      entityType: 'user',
      entityId: user.id,
      action: 'superadmin.create',
      actorId: user.id,
      actorName: 'provisioning-cli',
      storeId: null,
      summary: `Provisionnement du superadmin ${email}`,
    });
    this.save();
    return { ok: true, user: sanitizeUser(user), mode: 'created' };
  }

  createStaffSession(user: StaffUser, deviceLabel: string, ipAddress: string): StaffSessionRecord {
    const now = new Date().toISOString();
    const rec: StaffSessionRecord = {
      id: `ssess-${crypto.randomUUID().slice(0, 12)}`,
      userId: user.id,
      role: user.role,
      deviceLabel,
      ipAddress,
      createdAt: now,
      lastSeenAt: now,
      revokedAt: null,
    };
    this.staffSessions.unshift(rec);
    if (this.staffSessions.length > 200) {
      this.staffSessions.length = 200;
    }
    this.save();
    return clone(rec);
  }

  resolveStaffSession(userId: string, sessionId?: string): boolean {
    if (!sessionId) return false;
    const sess = this.staffSessions.find((s) => s.id === sessionId && s.userId === userId);
    if (!sess || sess.revokedAt) return false;
    sess.lastSeenAt = new Date().toISOString();
    return true;
  }

  revokeStaffSession(sessionId?: string): void {
    if (!sessionId) return;
    const sess = this.staffSessions.find((s) => s.id === sessionId);
    if (sess && !sess.revokedAt) {
      sess.revokedAt = new Date().toISOString();
      this.save();
    }
  }

  resolveClientSession(clientId: string, sessionId?: string): PublicClientAccount | null {
    const account = this.clientAccounts.find((c) => c.id === clientId);
    if (!account) return null;
    if (sessionId) {
      const sess = this.clientSessions.find((s) => s.id === sessionId && s.clientId === clientId);
      if (!sess || sess.revokedAt) return null;
      sess.lastSeenAt = new Date().toISOString();
    }
    return sanitizeClientAccount(account);
  }

  changeClientPassword(
    clientId: string,
    currentPassword: string,
    newPassword: string,
    keepSessionId?: string,
  ): { ok: true } | { ok: false; error: string } {
    const account = this.clientAccounts.find((c) => c.id === clientId);
    if (!account) return { ok: false, error: 'Compte client introuvable.' };
    if (!verifyPassword(currentPassword, account.passwordHash)) {
      return { ok: false, error: 'Mot de passe actuel incorrect.' };
    }
    const strength = validatePasswordStrength(newPassword);
    if (!strength.ok) return strength;
    if (verifyPassword(newPassword, account.passwordHash)) {
      return { ok: false, error: 'Le nouveau mot de passe doit être différent de l’ancien.' };
    }
    account.passwordHash = hashPassword(newPassword);
    const now = new Date().toISOString();
    for (const sess of this.clientSessions) {
      if (sess.clientId === clientId && sess.id !== keepSessionId && !sess.revokedAt) {
        sess.revokedAt = now;
      }
    }
    this.save();
    return { ok: true };
  }

  registerClient(input: {
    name: string;
    email?: string;
    phone?: string;
    password: string;
    deviceLabel: string;
    ipAddress: string;
  }): { ok: true; account: PublicClientAccount; session: ClientSessionRecord } | { ok: false; error: string } {
    const name = input.name.trim();
    const email = (input.email ?? '').trim().toLowerCase();
    const phone = (input.phone ?? '').trim();
    const phoneNorm = normalizePhone(phone);

    if (!name || (!email && !phoneNorm)) {
      return { ok: false, error: 'Nom complet et au moins un email ou numéro de téléphone requis.' };
    }
    const strength = validatePasswordStrength(input.password);
    if (!strength.ok) {
      return strength;
    }
    if (email && this.clientAccounts.some((c) => c.email.toLowerCase() === email)) {
      return { ok: false, error: 'Un compte existe déjà avec cet email.' };
    }
    if (phoneNorm && this.clientAccounts.some((c) => normalizePhone(c.phone) === phoneNorm)) {
      return { ok: false, error: 'Un compte existe déjà avec ce numéro de téléphone.' };
    }

    const customer: Customer = {
      id: `cust-${crypto.randomUUID().slice(0, 8)}`,
      type: 'individual',
      name,
      email,
      phone,
      addresses: [],
      storeIds: [],
      status: 'active',
      notes: 'Compte créé via inscription Marketplace',
      creditBalance: 0,
      totalSpent: 0,
      orderCount: 0,
      createdAt: new Date().toISOString(),
    };
    this.customers.unshift(customer);

    const account: ClientAccount = {
      id: `cli-${crypto.randomUUID().slice(0, 8)}`,
      customerId: customer.id,
      name,
      email,
      phone,
      emailVerified: false,
      phoneVerified: false,
      passwordHash: hashPassword(input.password),
      loyaltyPoints: 0,
      favoriteProductIds: [],
      favoriteStoreIds: [],
      preferences: {
        emailPromos: true,
        smsOrders: true,
        digitalReleases: true,
        newsletter: false,
      },
      createdAt: new Date().toISOString(),
    };
    this.clientAccounts.push(account);

    const session: ClientSessionRecord = {
      id: `csess-${crypto.randomUUID().slice(0, 8)}`,
      clientId: account.id,
      deviceLabel: input.deviceLabel,
      ipAddress: input.ipAddress,
      createdAt: new Date().toISOString(),
      lastSeenAt: new Date().toISOString(),
      revokedAt: null,
    };
    this.clientSessions.unshift(session);

    this.notifications.unshift({
      id: `notif-${crypto.randomUUID().slice(0, 8)}`,
      clientId: account.id,
      title: 'Bienvenue sur TechBoutique',
      message: 'Votre espace client est prêt. Utilisez le code BIENVENUE10 (-10%) sur votre première commande.',
      type: 'promo',
      read: false,
      createdAt: new Date().toISOString(),
    });

    this.save();
    return { ok: true, account: sanitizeClientAccount(account), session: clone(session) };
  }

  loginClient(input: {
    identifier: string;
    password: string;
    deviceLabel: string;
    ipAddress: string;
  }): { ok: true; account: PublicClientAccount; session: ClientSessionRecord } | { ok: false; error: string } {
    const raw = input.identifier.trim();
    const emailLower = raw.toLowerCase();
    const phoneNorm = normalizePhone(raw);

    const account = this.clientAccounts.find(
      (c) =>
        (c.email && c.email.toLowerCase() === emailLower) ||
        (phoneNorm && normalizePhone(c.phone) === phoneNorm),
    );

    if (!account || !verifyPassword(input.password, account.passwordHash)) {
      return { ok: false, error: 'Identifiant ou mot de passe incorrect.' };
    }

    const session: ClientSessionRecord = {
      id: `csess-${crypto.randomUUID().slice(0, 8)}`,
      clientId: account.id,
      deviceLabel: input.deviceLabel,
      ipAddress: input.ipAddress,
      createdAt: new Date().toISOString(),
      lastSeenAt: new Date().toISOString(),
      revokedAt: null,
    };
    this.clientSessions.unshift(session);
    this.save();

    return { ok: true, account: sanitizeClientAccount(account), session: clone(session) };
  }

  getClientDigitalLibrary(client: PublicClientAccount): DigitalLibraryEntry[] {
    const clientOrders = this.orders.filter(
      (o) =>
        o.paymentStatus === 'paid' &&
        (o.customerId === client.customerId ||
          (client.email && o.customerEmail?.toLowerCase() === client.email.toLowerCase())),
    );

    const seen = new Map<string, DigitalLibraryEntry>();
    for (const order of clientOrders) {
      for (const item of order.items) {
        if (seen.has(item.productId)) continue;
        const product = this.products.find((p) => p.id === item.productId);
        if (!product || (product.type !== 'digital' && product.type !== 'service')) continue;
        const store = this.stores.find((s) => s.id === product.storeId);
        const modules: DigitalModule[] = product.digitalModules ?? [
          {
            id: `${product.id}-mod-1`,
            title: `${product.name} — Fichier principal`,
            format: product.type === 'digital' ? 'pdf' : 'formation',
            durationLabel: 'Accès complet',
            sizeLabel: '12 Mo',
            previewText: product.description,
            downloadFileName: `${slugify(product.name)}.txt`,
          },
        ];
        const prog = this.digitalProgress.get(`${client.id}:${product.id}`) ?? { completedModuleIds: [] };
        const progressPercent = modules.length
          ? Math.round((prog.completedModuleIds.length / modules.length) * 100)
          : 0;

        seen.set(product.id, {
          productId: product.id,
          productName: product.name,
          storeName: store?.name ?? 'Boutique Numérique',
          orderNumber: order.orderNumber,
          purchasedAt: order.createdAt,
          type: product.type,
          image: product.images[0] || store?.image || '',
          modules,
          progressPercent,
          completedModuleIds: prog.completedModuleIds,
          lastVideoModuleId: prog.lastVideoModuleId,
          lastPlaybackSeconds: prog.lastPlaybackSeconds,
        });
      }
    }

    return Array.from(seen.values());
  }

  getPublicSnapshot(): CatalogSnapshot {
    const activeStores = this.stores.filter((s) => s.status === 'active');
    const activeStoreIds = new Set(activeStores.map((s) => s.id));
    const activeCategories = this.categories.filter((c) => c.status === 'active');
    const activeCatIds = new Set(activeCategories.map((c) => c.id));
    const publishedProducts = this.products.filter(
      (p) =>
        p.status === 'active' &&
        p.published &&
        p.marketplaceVisible &&
        p.channels.includes('marketplace') &&
        activeStoreIds.has(p.storeId) &&
        activeCatIds.has(p.categoryId),
    );
    const pubProdIds = new Set(publishedProducts.map((p) => p.id));
    const activeVariants = this.variants.filter((v) => v.status === 'active' && pubProdIds.has(v.productId));
    const activeVarIds = new Set(activeVariants.map((v) => v.id));
    const publicStock = this.stock.filter((st) => activeVarIds.has(st.variantId));

    const pubOfferIds = new Set(publishedProducts.map((p) => p.id));
    const publicOffers = this.offers.filter((o) => pubOfferIds.has(o.productId) && activeStoreIds.has(o.storeId));

    return {
      version: this.catalogVersion,
      generatedAt: new Date().toISOString(),
      stores: clone(activeStores),
      categories: clone(activeCategories),
      products: clone(publishedProducts),
      variants: clone(activeVariants),
      stock: clone(publicStock),
      offers: clone(publicOffers),
      settings: { ...this.settings },
    };
  }

  createCategory(actor: PublicStaffUser, input: Partial<Category>): { ok: true; category: Category } | { ok: false; error: string } {
    const name = (input.name ?? '').trim();
    const code = (input.code ?? '').trim().toUpperCase();
    const slug = slugify(input.slug || name);
    if (!name || !code || !slug) {
      return { ok: false, error: 'Nom, code et slug de catégorie obligatoires.' };
    }
    if (this.categories.some((c) => c.slug === slug)) {
      return { ok: false, error: `Le slug "${slug}" existe déjà.` };
    }
    if (this.categories.some((c) => c.code.toUpperCase() === code)) {
      return { ok: false, error: `Le code "${code}" existe déjà.` };
    }
    const parent = input.parentId ? this.categories.find((c) => c.id === input.parentId) : null;
    if (input.parentId && !parent) {
      return { ok: false, error: 'Catégorie parente introuvable.' };
    }

    const cat: Category = {
      id: `cat-${crypto.randomUUID().slice(0, 8)}`,
      code,
      slug,
      name,
      parentId: parent ? parent.id : null,
      level: parent ? parent.level + 1 : 0,
      status: input.status ?? 'active',
      order: input.order ?? this.categories.length + 1,
      description: input.description ?? '',
      seoTitle: input.seoTitle ?? `${name} — TechBoutique`,
      seoDescription: input.seoDescription ?? '',
      metaTitle: input.metaTitle ?? `${name} | TechBoutique`,
      metaDescription: input.metaDescription ?? '',
      bannerUrl: input.bannerUrl ?? parent?.bannerUrl ?? '',
      showInMenu: input.showInMenu ?? true,
      showOnHome: input.showOnHome ?? false,
      channels: input.channels?.length ? input.channels : ['pos', 'web', 'mobile', 'marketplace'],
      attributes: input.attributes ?? [],
      supportsSize: input.supportsSize ?? parent?.supportsSize ?? false,
    };

    this.categories.push(cat);
    this.bumpVersion();
    this.addAudit({
      entityType: 'category',
      entityId: cat.id,
      action: 'create',
      actorId: actor.id,
      actorName: actor.name,
      storeId: null,
      summary: `Création de la catégorie ${cat.name} (${cat.code})`,
    });
    this.save();
    return { ok: true, category: clone(cat) };
  }

  updateCategory(
    actor: PublicStaffUser,
    id: string,
    patch: Partial<Category>,
  ): { ok: true; category: Category } | { ok: false; error: string } {
    const idx = this.categories.findIndex((c) => c.id === id);
    if (idx === -1) return { ok: false, error: 'Catégorie introuvable.' };

    const current = this.categories[idx];
    const nextParentId = patch.parentId !== undefined ? patch.parentId : current.parentId;
    if (wouldCreateCategoryCycle(id, nextParentId, this.categories)) {
      return { ok: false, error: 'Boucle hiérarchique détectée : une catégorie ne peut pas être enfant d’elle-même.' };
    }

    const nextSlug = patch.slug ? slugify(patch.slug) : current.slug;
    const nextCode = patch.code ? patch.code.trim().toUpperCase() : current.code;

    if (this.categories.some((c) => c.id !== id && c.slug === nextSlug)) {
      return { ok: false, error: `Le slug "${nextSlug}" est déjà utilisé.` };
    }
    if (this.categories.some((c) => c.id !== id && c.code.toUpperCase() === nextCode)) {
      return { ok: false, error: `Le code "${nextCode}" est déjà utilisé.` };
    }

    const parent = nextParentId ? this.categories.find((c) => c.id === nextParentId) : null;
    const updated: Category = {
      ...current,
      ...patch,
      id: current.id,
      slug: nextSlug,
      code: nextCode,
      parentId: nextParentId,
      level: parent ? parent.level + 1 : 0,
    };
    this.categories[idx] = updated;
    this.bumpVersion();
    this.addAudit({
      entityType: 'category',
      entityId: id,
      action: 'update',
      actorId: actor.id,
      actorName: actor.name,
      storeId: null,
      summary: `Mise à jour de la catégorie ${updated.name} (statut: ${updated.status})`,
    });
    this.save();
    return { ok: true, category: clone(updated) };
  }

  deleteCategory(actor: PublicStaffUser, id: string): { ok: true } | { ok: false; error: string } {
    const idx = this.categories.findIndex((c) => c.id === id);
    if (idx === -1) return { ok: false, error: 'Catégorie introuvable.' };

    const check = validateCategoryDeletion(id, this.categories, this.products);
    if (!check.allowed) {
      return { ok: false, error: check.reason ?? 'Suppression refusée.' };
    }

    const removed = this.categories.splice(idx, 1)[0];
    this.bumpVersion();
    this.addAudit({
      entityType: 'category',
      entityId: id,
      action: 'delete',
      actorId: actor.id,
      actorName: actor.name,
      storeId: null,
      summary: `Suppression de la catégorie ${removed.name}`,
    });
    this.save();
    return { ok: true };
  }

  createProduct(
    actor: PublicStaffUser,
    input: {
      product: Partial<Product>;
      variants?: Partial<ProductVariant>[];
      initialStock?: number;
    },
  ): { ok: true; product: Product; variants: ProductVariant[] } | { ok: false; error: string } {
    const p = input.product;
    if (!p.storeId || !canAccessStore(actor, p.storeId)) {
      return { ok: false, error: 'Boutique non autorisée pour cet utilisateur.' };
    }
    const store = this.stores.find((s) => s.id === p.storeId);
    const category = this.categories.find((c) => c.id === p.categoryId);
    if (!store) return { ok: false, error: 'Boutique introuvable.' };
    if (!category) return { ok: false, error: 'Catégorie introuvable.' };
    if (!p.name?.trim() || !p.sku?.trim() || !p.reference?.trim()) {
      return { ok: false, error: 'Nom, SKU et référence du produit obligatoires.' };
    }

    const now = new Date().toISOString();
    const product: Product = {
      id: `prod-${crypto.randomUUID().slice(0, 8)}`,
      storeId: store.id,
      categoryId: category.id,
      reference: p.reference.trim(),
      sku: p.sku.trim(),
      barcode: p.barcode?.trim() || `200999${crypto.randomInt(100000, 1000000)}`,
      name: p.name.trim(),
      brand: p.brand?.trim() || store.name,
      description: p.description?.trim() || '',
      type: p.type ?? 'physical',
      price: Math.max(0, Number(p.price ?? 0)),
      tvaRate: Number(p.tvaRate ?? 20),
      status: p.status ?? 'active',
      published: Boolean(p.published ?? true),
      marketplaceVisible: Boolean(p.marketplaceVisible ?? true),
      channels: p.channels?.length ? p.channels : ['pos', 'web', 'mobile', 'marketplace'],
      images: p.images?.length ? p.images : [store.image],
      attributes: p.attributes ?? {},
      isNew: true,
      rating: 4.8,
      reviewCount: 0,
      salesCount: 0,
      createdAt: now,
      updatedAt: now,
    };

    const allowSizes = categorySupportsSizes(category.id, this.categories);
    const rawVariants = input.variants?.length
      ? input.variants
      : [{ name: 'Standard', color: 'Standard', price: product.price, sku: `${product.sku}-V1` }];

    const createdVariants: ProductVariant[] = [];
    for (let i = 0; i < rawVariants.length; i++) {
      const rv = rawVariants[i];
      if (rv.size && !allowSizes) {
        return {
          ok: false,
          error: 'Les tailles ne sont autorisées que pour les catégories Vêtements et Chaussures.',
        };
      }
      const variant: ProductVariant = {
        id: `var-${crypto.randomUUID().slice(0, 8)}`,
        productId: product.id,
        storeId: store.id,
        sku: rv.sku?.trim() || `${product.sku}-V${i + 1}`,
        barcode: rv.barcode?.trim() || `${product.barcode}${i + 1}`,
        name: rv.name?.trim() || (rv.size ? `${rv.color ?? 'Standard'} · Taille ${rv.size}` : rv.color ?? 'Standard'),
        color: rv.color?.trim() || 'Standard',
        ...(allowSizes && rv.size ? { size: rv.size } : {}),
        price: Math.max(0, Number(rv.price ?? product.price)),
        status: rv.status ?? 'active',
        attributes: rv.attributes ?? {},
      };
      createdVariants.push(variant);

      if (product.type === 'physical') {
        this.stock.push({
          id: `stk-${crypto.randomUUID().slice(0, 8)}`,
          productId: product.id,
          variantId: variant.id,
          storeId: store.id,
          available: Math.max(0, Number(input.initialStock ?? 10)),
          reserved: 0,
          incoming: 0,
          blocked: 0,
          alertThreshold: 5,
        });
      }
    }

    this.products.unshift(product);
    this.variants.push(...createdVariants);
    this.bumpVersion();
    this.addAudit({
      entityType: 'product',
      entityId: product.id,
      action: 'create',
      actorId: actor.id,
      actorName: actor.name,
      storeId: store.id,
      summary: `Création du produit ${product.name} (${product.sku})`,
    });
    this.save();

    return { ok: true, product: clone(product), variants: clone(createdVariants) };
  }

  duplicateProduct(
    actor: PublicStaffUser,
    productId: string,
  ): { ok: true; product: Product; variants: ProductVariant[] } | { ok: false; error: string } {
    const source = this.products.find((p) => p.id === productId);
    if (!source) return { ok: false, error: 'Produit introuvable.' };
    if (!canAccessStore(actor, source.storeId)) return { ok: false, error: 'Boutique non autorisée.' };

    const sourceVariants = this.variants.filter((v) => v.productId === source.id);
    const suffix = crypto.randomInt(100, 1000);

    return this.createProduct(actor, {
      product: {
        ...source,
        name: `${source.name} (Copie)`,
        sku: `${source.sku}-CP${suffix}`,
        reference: `${source.reference}-CP${suffix}`,
        barcode: `${source.barcode.slice(0, 9)}${suffix}`,
        published: false,
        status: 'draft',
      },
      variants: sourceVariants.map((v, i) => ({
        ...v,
        sku: `${source.sku}-CP${suffix}-V${i + 1}`,
        barcode: `${source.barcode.slice(0, 9)}${suffix}${i + 1}`,
      })),
      initialStock: 0,
    });
  }

  recordStockMovement(
    actor: PublicStaffUser,
    input: {
      variantId: string;
      type: StockMovement['type'];
      quantity: number;
      reference: string;
      note: string;
      targetStoreId?: string;
    },
  ): { ok: true; movement: StockMovement; stock: StockRecord } | { ok: false; error: string } {
    const variant = this.variants.find((v) => v.id === input.variantId);
    if (!variant) return { ok: false, error: 'Variante introuvable.' };
    const product = this.products.find((p) => p.id === variant.productId);
    if (!product) return { ok: false, error: 'Produit introuvable.' };
    if (!canAccessStore(actor, product.storeId)) return { ok: false, error: 'Boutique non autorisée.' };

    if (product.type === 'digital' || product.type === 'service') {
      return { ok: false, error: 'Aucun mouvement de stock physique autorisé pour un produit numérique ou service.' };
    }

    const stk = this.stock.find((s) => s.variantId === variant.id);
    if (!stk) return { ok: false, error: 'Fiche de stock introuvable.' };

    const qty = Math.trunc(Number(input.quantity));
    if (!Number.isFinite(qty) || qty <= 0) {
      return { ok: false, error: 'La quantité doit être un entier strictement positif.' };
    }

    if (input.type === 'in') {
      stk.available += qty;
    } else if (input.type === 'out' || input.type === 'transfer') {
      if (stk.available < qty) {
        return { ok: false, error: `Stock insuffisant (${stk.available} disponible).` };
      }
      stk.available -= qty;
    } else if (input.type === 'adjustment') {
      stk.available = qty;
    }

    const movement: StockMovement = {
      id: `mov-${crypto.randomUUID().slice(0, 8)}`,
      productId: product.id,
      variantId: variant.id,
      storeId: product.storeId,
      type: input.type,
      quantity: qty,
      reference: input.reference.trim() || `MVT-${Date.now()}`,
      note: input.note.trim(),
      userId: actor.id,
      userName: actor.name,
      createdAt: new Date().toISOString(),
    };

    this.stockMovements.unshift(movement);
    this.bumpVersion();
    this.addAudit({
      entityType: 'stock',
      entityId: stk.id,
      action: `movement.${input.type}`,
      actorId: actor.id,
      actorName: actor.name,
      storeId: product.storeId,
      summary: `Mouvement ${input.type} (${qty}) sur ${product.name} — ${variant.name}`,
    });
    this.save();

    return { ok: true, movement: clone(movement), stock: clone(stk) };
  }

  createOrder(input: {
    idempotencyKey: string;
    cartSessionKey?: string;
    customerId?: string;
    customerName: string;
    customerPhone: string;
    customerEmail?: string;
    deliveryMethod: DeliveryMethod;
    deliveryVehicle?: DeliveryVehicle;
    deliveryAddress: string;
    billingAddress?: string;
    pickupStoreId?: string;
    promoCode?: string;
    cashOnDelivery?: boolean;
    notificationChannels?: { email: boolean; sms: boolean; whatsapp: boolean };
    b2bQuoteId?: string;
    source: 'marketplace' | 'pos' | 'b2b';
    items: { variantId: string; quantity: number; overrideUnitPrice?: number }[];
  }): { ok: true; order: Order; deduplicated: boolean } | { ok: false; error: string } {
    const existing = this.orders.find((o) => o.idempotencyKey === input.idempotencyKey);
    if (existing) {
      return { ok: true, order: clone(existing), deduplicated: true };
    }

    if (!input.items.length) {
      return { ok: false, error: 'Le panier est vide.' };
    }

    this.releaseExpiredReservations();

    const builtItems: OrderItem[] = [];
    const storeTotals = new Map<string, { storeName: string; subtotal: number; itemsCount: number }>();
    let hasPhysicalItems = false;

    // First validate all quantities & stock before mutating (NEVER trust arbitrary B2C client prices!)
    for (const reqItem of input.items) {
      const qty = Math.trunc(Number(reqItem.quantity));
      if (qty <= 0) return { ok: false, error: 'Quantité invalide.' };

      const variant = this.variants.find((v) => v.id === reqItem.variantId && v.status === 'active');
      if (!variant) return { ok: false, error: `Variante ${reqItem.variantId} indisponible.` };

      const product = this.products.find((p) => p.id === variant.productId && p.status === 'active');
      if (!product) return { ok: false, error: `Produit ${variant.productId} indisponible.` };

      const store = this.stores.find((s) => s.id === product.storeId && s.status === 'active');
      if (!store) return { ok: false, error: `Boutique ${product.storeId} inactive.` };

      if (product.type === 'physical') {
        hasPhysicalItems = true;
        const stk = this.stock.find((s) => s.variantId === variant.id);
        const heldByOthers = this.stockReservations
          .filter((r) => r.variantId === variant.id && r.cartSessionKey !== input.cartSessionKey)
          .reduce((sum, r) => sum + r.quantity, 0);
        const effectiveAvail = Math.max(0, (stk?.available ?? 0) - heldByOthers);
        if (!stk || effectiveAvail < qty) {
          return {
            ok: false,
            error: `Stock insuffisant pour ${product.name} (${variant.name}) : ${effectiveAvail} disponible(s).`,
          };
        }
      }

      const effectiveUnitPrice =
        input.source === 'b2b' && typeof reqItem.overrideUnitPrice === 'number' && reqItem.overrideUnitPrice > 0
          ? Math.round(reqItem.overrideUnitPrice)
          : getEffectiveVariantPrice(variant);
      const subtotal = effectiveUnitPrice * qty;
      builtItems.push({
        id: `oi-${crypto.randomUUID().slice(0, 8)}`,
        productId: product.id,
        variantId: variant.id,
        storeId: store.id,
        productName: product.name,
        variantName: variant.name,
        sku: variant.sku,
        quantity: qty,
        unitPrice: effectiveUnitPrice,
        originalUnitPrice: variant.price,
        tvaRate: product.tvaRate,
        subtotal,
      });

      const curr = storeTotals.get(store.id) ?? { storeName: store.name, subtotal: 0, itemsCount: 0 };
      curr.subtotal += subtotal;
      curr.itemsCount += qty;
      storeTotals.set(store.id, curr);
    }

    const subtotalRaw = builtItems.reduce((sum, i) => sum + i.subtotal, 0);
    const resolvedVehicle: DeliveryVehicle | undefined =
      input.deliveryMethod === 'delivery'
        ? input.deliveryVehicle === 'voiture'
          ? 'voiture'
          : 'moto'
        : undefined;
    const pricing = calculateCheckoutTotals({
      subtotal: subtotalRaw,
      hasPhysicalItems,
      storeCount: storeTotals.size,
      deliveryMethod: input.deliveryMethod,
      deliveryVehicle: resolvedVehicle,
      promoCode: input.promoCode,
    });

    if (input.promoCode?.trim() && pricing.promoError) {
      return { ok: false, error: pricing.promoError };
    }

    if (input.cartSessionKey) {
      this.stockReservations = this.stockReservations.filter((r) => r.cartSessionKey !== input.cartSessionKey);
    }

    // Reserve/decrement stock atomically
    for (const item of builtItems) {
      const prod = this.products.find((p) => p.id === item.productId);
      if (prod?.type === 'physical') {
        const stk = this.stock.find((s) => s.variantId === item.variantId);
        if (stk) {
          stk.available = Math.max(0, stk.available - item.quantity);
          if (input.source === 'marketplace' || input.source === 'b2b') {
            stk.reserved += item.quantity;
          }
        }
      }
    }

    const pickupStore = input.pickupStoreId
      ? this.stores.find((s) => s.id === input.pickupStoreId)
      : undefined;

    const storeAllocations: OrderStoreAllocation[] = Array.from(storeTotals.entries()).map(([storeId, info]) => ({
      storeId,
      storeName: info.storeName,
      subtotal: info.subtotal,
      status: 'pending',
      itemsCount: info.itemsCount,
    }));

    const estDays = hasPhysicalItems ? (input.deliveryMethod === 'delivery' ? 2 : 0) : 0;
    const estimatedDate = new Date(Date.now() + estDays * 86400 * 1000).toISOString().slice(0, 10);

    const order: Order = {
      id: `ord-${crypto.randomUUID().slice(0, 8)}`,
      orderNumber: `CMD-${String(this.orders.length + 1001)}`,
      idempotencyKey: input.idempotencyKey,
      customerId: input.customerId || 'cust-guest',
      customerName: input.customerName.trim() || 'Client Comptoir',
      customerPhone: input.customerPhone.trim(),
      customerEmail: input.customerEmail?.trim(),
      deliveryMethod: input.deliveryMethod,
      ...(resolvedVehicle ? { deliveryVehicle: resolvedVehicle } : {}),
      deliveryAddress: input.deliveryAddress.trim(),
      billingAddress: (input.billingAddress ?? input.deliveryAddress).trim(),
      ...(pickupStore ? { pickupStoreId: pickupStore.id, pickupStoreName: pickupStore.name } : {}),
      items: builtItems,
      storeAllocations,
      subtotalAmount: pricing.subtotalAmount,
      discountAmount: pricing.discountAmount,
      ...(pricing.appliedPromoCode ? { promoCode: pricing.appliedPromoCode } : {}),
      shippingFee: pricing.shippingFee,
      totalAmount: pricing.totalAmount,
      estimatedDeliveryDate: estimatedDate,
      cashOnDelivery: Boolean(input.cashOnDelivery),
      ...(input.notificationChannels ? { notificationChannels: input.notificationChannels } : {}),
      ...(input.b2bQuoteId ? { b2bQuoteId: input.b2bQuoteId } : {}),
      paymentStatus: 'pending',
      status: 'pending',
      source: input.source,
      createdAt: new Date().toISOString(),
    };

    this.orders.unshift(order);
    this.bumpVersion();

    const cust = this.customers.find((c) => c.id === order.customerId);
    if (cust) {
      cust.orderCount += 1;
      cust.totalSpent += pricing.totalAmount;
    }

    const cli = this.clientAccounts.find((c) => c.customerId === order.customerId);
    if (cli) {
      this.notifications.unshift({
        id: `notif-${crypto.randomUUID().slice(0, 8)}`,
        clientId: cli.id,
        title: `Commande ${order.orderNumber} enregistrée`,
        message: `Montant total : ${pricing.totalAmount.toLocaleString('fr-FR')} Ar. Livraison estimée : ${estimatedDate}.`,
        type: 'order',
        read: false,
        createdAt: new Date().toISOString(),
      });
    }

    this.save();
    return { ok: true, order: clone(order), deduplicated: false };
  }

  confirmPayment(input: {
    orderId: string;
    idempotencyKey: string;
    method: PaymentMethod;
    amount: number;
    reference?: string;
  }): { ok: true; payment: PaymentRecord; order: Order; deduplicated: boolean } | { ok: false; error: string } {
    const existingPay = this.payments.find((p) => p.idempotencyKey === input.idempotencyKey);
    const order = this.orders.find((o) => o.id === input.orderId);
    if (!order) return { ok: false, error: 'Commande introuvable.' };

    if (existingPay) {
      return { ok: true, payment: clone(existingPay), order: clone(order), deduplicated: true };
    }

    if (order.status === 'cancelled' || order.status === 'refunded') {
      return { ok: false, error: 'Impossible de payer une commande annulée ou remboursée.' };
    }

    if (order.paymentStatus === 'paid') {
      return { ok: false, error: 'Cette commande est déjà intégralement payée.' };
    }

    if (input.method === 'credit') {
      const cust = this.customers.find((c) => c.id === order.customerId);
      if (!cust || cust.status === 'blocked') {
        return { ok: false, error: 'Paiement à crédit refusé : client introuvable ou bloqué.' };
      }
    }

    const amount = Number(input.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return { ok: false, error: 'Montant de paiement invalide.' };
    }

    const payment: PaymentRecord = {
      id: `pay-${crypto.randomUUID().slice(0, 8)}`,
      orderId: order.id,
      idempotencyKey: input.idempotencyKey,
      method: input.method,
      amount,
      status: 'confirmed',
      reference: input.reference?.trim() || `PAY-${Date.now()}`,
      createdAt: new Date().toISOString(),
    };

    this.payments.unshift(payment);
    const totalPaid = this.payments
      .filter((p) => p.orderId === order.id && p.status === 'confirmed')
      .reduce((sum, p) => sum + p.amount, 0);

    order.paymentStatus = totalPaid >= order.totalAmount ? 'paid' : 'partial';
    if (order.paymentStatus === 'paid') {
      order.status = order.source === 'pos' ? 'completed' : 'confirmed';
      for (const alloc of order.storeAllocations) {
        alloc.status = order.status;
      }
      // Release reservation into fulfilled if marketplace
      for (const item of order.items) {
        const prod = this.products.find((p) => p.id === item.productId);
        if (prod?.type === 'physical') {
          const stk = this.stock.find((s) => s.variantId === item.variantId);
          if (stk && stk.reserved >= item.quantity) {
            stk.reserved -= item.quantity;
          }
        }
      }
      const earnedPoints = this.awardLoyaltyPointsForOrder(order, 'Achat validé');
      const cli = this.findClientAccountForOrder(order);
      if (cli) {
        const hasDigital = order.items.some((i) => {
          const p = this.products.find((pr) => pr.id === i.productId);
          return p && (p.type === 'digital' || p.type === 'service');
        });
        const loyaltyNote =
          earnedPoints > 0 ? ` +${earnedPoints.toLocaleString('fr-FR')} points de fidélité cumulés.` : '';
        this.notifications.unshift({
          id: `notif-${crypto.randomUUID().slice(0, 8)}`,
          clientId: cli.id,
          title: `Paiement confirmé (${order.orderNumber})`,
          message:
            (hasDigital
              ? 'Votre paiement est validé et vos contenus numériques sont désormais accessibles dans votre Bibliothèque.'
              : 'Votre paiement est validé. Vos articles sont en cours de préparation.') + loyaltyNote,
          type: hasDigital ? 'digital' : 'order',
          read: false,
          createdAt: new Date().toISOString(),
        });
      }
    }

    this.save();
    return { ok: true, payment: clone(payment), order: clone(order), deduplicated: false };
  }

  /**
   * Server-side payment webhook entrypoint. Idempotent by provider reference:
   * a duplicate delivery returns the existing state with deduplicated=true.
   * Validates the payment status and amount against the order before mutating.
   */
  handlePaymentWebhook(input: {
    provider: string;
    providerReference: string;
    orderId: string;
    amount: number;
    method: PaymentMethod;
    status: 'succeeded' | 'failed';
    signatureValid: boolean;
  }):
    | { ok: true; accepted: boolean; order: Order; payment?: PaymentRecord; deduplicated: boolean }
    | { ok: false; error: string } {
    if (!input.signatureValid) {
      return { ok: false, error: 'Signature webhook invalide.' };
    }
    const order = this.orders.find((o) => o.id === input.orderId);
    if (!order) return { ok: false, error: 'Commande introuvable.' };

    const providerKey = `${input.provider}:${input.providerReference}`;
    const existing = this.payments.find((p) => p.reference === providerKey);
    if (existing) {
      return { ok: true, accepted: true, order: clone(order), payment: clone(existing), deduplicated: true };
    }

    if (input.status === 'failed') {
      this.addAudit({
        entityType: 'payment',
        entityId: order.id,
        action: 'webhook.failed',
        actorId: 'webhook',
        actorName: `${input.provider} webhook`,
        storeId: order.storeAllocations[0]?.storeId ?? null,
        summary: `Paiement échoué pour ${order.orderNumber} (${input.provider})`,
      });
      return { ok: true, accepted: false, order: clone(order), deduplicated: false };
    }

    if (order.status === 'cancelled' || order.status === 'refunded') {
      return { ok: false, error: 'Impossible de confirmer le paiement d’une commande annulée ou remboursée.' };
    }

    const amount = Math.round(Number(input.amount));
    if (!Number.isFinite(amount) || amount <= 0) {
      return { ok: false, error: 'Montant de paiement invalide.' };
    }

    const result = this.confirmPayment({
      orderId: order.id,
      idempotencyKey: `webhook-${providerKey}`,
      method: input.method,
      amount,
      reference: providerKey,
    });
    if (!result.ok) return { ok: false, error: result.error };

    this.addAudit({
      entityType: 'payment',
      entityId: result.payment.id,
      action: 'webhook.confirmed',
      actorId: 'webhook',
      actorName: `${input.provider} webhook`,
      storeId: order.storeAllocations[0]?.storeId ?? null,
      summary: `Paiement confirmé par webhook ${input.provider} pour ${order.orderNumber} (${amount} Ar)`,
    });
    this.save();
    return { ok: true, accepted: true, order: clone(result.order), payment: clone(result.payment), deduplicated: result.deduplicated };
  }

  updateOrderStatus(
    actor: PublicStaffUser,
    orderId: string,
    nextStatus: Order['status'],
  ): { ok: true; order: Order } | { ok: false; error: string } {
    const order = this.orders.find((o) => o.id === orderId);
    if (!order) return { ok: false, error: 'Commande introuvable.' };
    if (
      actor.role !== 'SUPERADMIN' &&
      !order.storeAllocations.some((alloc) => canAccessStore(actor, alloc.storeId))
    ) {
      return { ok: false, error: 'Boutique non autorisée pour cette commande.' };
    }
    if (order.status === 'refunded') {
      return { ok: false, error: 'Impossible de modifier une commande déjà remboursée.' };
    }
    const allowed: Order['status'][] = ['pending', 'confirmed', 'preparing', 'ready', 'completed', 'cancelled'];
    if (!allowed.includes(nextStatus)) {
      return { ok: false, error: 'Statut de commande invalide.' };
    }

    order.status = nextStatus;
    for (const alloc of order.storeAllocations) {
      if (actor.role === 'SUPERADMIN' || canAccessStore(actor, alloc.storeId)) {
        alloc.status = nextStatus;
      }
    }

    if (nextStatus === 'completed' || (nextStatus === 'confirmed' && order.paymentStatus === 'paid')) {
      this.awardLoyaltyPointsForOrder(order, 'Achat validé');
    } else if (nextStatus === 'cancelled') {
      this.reverseLoyaltyPointsForOrder(order, 'Commande annulée');
    }

    const cli = this.findClientAccountForOrder(order);
    if (cli) {
      const labelMap: Record<Order['status'], string> = {
        pending: 'En attente de validation',
        confirmed: 'Confirmée',
        preparing: 'En préparation atelier',
        ready: 'Expédiée / Prête au retrait',
        completed: 'Livrée avec succès',
        cancelled: 'Annulée',
        refunded: 'Remboursée',
      };
      this.notifications.unshift({
        id: `notif-${crypto.randomUUID().slice(0, 8)}`,
        clientId: cli.id,
        title: `Suivi ${order.orderNumber} : ${labelMap[nextStatus]}`,
        message: `Votre commande ${order.orderNumber} est désormais à l’étape "${labelMap[nextStatus]}".`,
        type: 'order',
        read: false,
        createdAt: new Date().toISOString(),
      });
    }

    this.bumpVersion();
    this.addAudit({
      entityType: 'order',
      entityId: order.id,
      action: 'status.update',
      actorId: actor.id,
      actorName: actor.name,
      storeId: order.storeAllocations[0]?.storeId ?? null,
      summary: `Passage de ${order.orderNumber} au statut ${nextStatus}`,
    });
    this.save();
    return { ok: true, order: clone(order) };
  }

  listPosSessions(actor: PublicStaffUser): PosSession[] {
    return this.posSessions
      .filter((s) => actor.role === 'SUPERADMIN' || canAccessStore(actor, s.storeId))
      .map((s) => clone(s));
  }

  openPosSession(
    actor: PublicStaffUser,
    input: { storeId?: string; openingFloat?: number },
  ): { ok: true; session: PosSession } | { ok: false; error: string } {
    const storeId = (input.storeId ?? actor.storeIds[0] ?? '').trim();
    if (!storeId) return { ok: false, error: 'Boutique requise pour ouvrir une caisse.' };
    if (actor.role !== 'SUPERADMIN' && !canAccessStore(actor, storeId)) {
      return { ok: false, error: 'Boutique non autorisée pour ouvrir une caisse.' };
    }
    const alreadyOpen = this.posSessions.find((s) => s.storeId === storeId && s.status === 'open');
    if (alreadyOpen) {
      return { ok: false, error: 'Une session de caisse est déjà ouverte pour cette boutique.' };
    }
    const openingFloat = Math.max(0, Math.round(Number(input.openingFloat ?? 0)));
    const session: PosSession = {
      id: `pos-sess-${crypto.randomUUID().slice(0, 8)}`,
      storeId,
      cashierId: actor.id,
      cashierName: actor.name,
      openedAt: new Date().toISOString(),
      closedAt: null,
      openingFloat,
      closingFloat: null,
      salesCount: 0,
      totalCash: 0,
      totalCard: 0,
      totalMobileMoney: 0,
      totalCredit: 0,
      status: 'open',
    };
    this.posSessions.unshift(session);
    this.addAudit({
      entityType: 'pos',
      entityId: session.id,
      action: 'session.open',
      actorId: actor.id,
      actorName: actor.name,
      storeId,
      summary: `Ouverture session caisse (${openingFloat} Ar)`,
    });
    return { ok: true, session: clone(session) };
  }

  closePosSession(
    actor: PublicStaffUser,
    sessionId: string,
    closingFloat?: number,
  ): { ok: true; session: PosSession } | { ok: false; error: string } {
    const session = this.posSessions.find((s) => s.id === sessionId);
    if (!session) return { ok: false, error: 'Session de caisse introuvable.' };
    if (actor.role !== 'SUPERADMIN' && !canAccessStore(actor, session.storeId)) {
      return { ok: false, error: 'Accès boutique refusé.' };
    }
    if (session.status === 'closed') {
      return { ok: false, error: 'Cette session de caisse est déjà clôturée.' };
    }
    session.status = 'closed';
    session.closedAt = new Date().toISOString();
    session.closingFloat = Math.max(
      0,
      Math.round(Number(closingFloat ?? session.openingFloat + session.totalCash)),
    );
    this.addAudit({
      entityType: 'pos',
      entityId: session.id,
      action: 'session.close',
      actorId: actor.id,
      actorName: actor.name,
      storeId: session.storeId,
      summary: `Clôture session caisse (${session.closingFloat} Ar, ${session.salesCount} vente(s))`,
    });
    this.save();
    return { ok: true, session: clone(session) };
  }

  /**
   * POS sale: creates a pickup order and its payment in one atomic step, then
   * updates the open cash session totals. Deduplicated by idempotencyKey.
   */
  recordPosSale(
    actor: PublicStaffUser,
    input: {
      sessionId: string;
      idempotencyKey: string;
      paymentMethod: PaymentMethod;
      customerId?: string;
      customerName?: string;
      customerPhone?: string;
      items: { variantId: string; quantity: number }[];
    },
  ):
    | { ok: true; order: Order; payment: PaymentRecord; session: PosSession; deduplicated: boolean }
    | { ok: false; error: string } {
    const session = this.posSessions.find((s) => s.id === input.sessionId && s.status === 'open');
    if (!session) return { ok: false, error: 'Aucune session de caisse ouverte sélectionnée.' };
    if (actor.role !== 'SUPERADMIN' && !canAccessStore(actor, session.storeId)) {
      return { ok: false, error: 'Accès boutique refusé.' };
    }

    const idempotencyKey = String(input.idempotencyKey ?? crypto.randomUUID()).trim().slice(0, 120);
    const orderRes = this.createOrder({
      idempotencyKey,
      customerId: input.customerId ? String(input.customerId).trim().slice(0, 80) : undefined,
      customerName: String(input.customerName ?? 'Client Comptoir').trim().slice(0, 140) || 'Client Comptoir',
      customerPhone: String(input.customerPhone ?? '').trim().slice(0, 50),
      deliveryMethod: 'pickup',
      deliveryAddress: 'Comptoir boutique',
      source: 'pos',
      items: Array.isArray(input.items)
        ? input.items.map((i) => ({ variantId: String(i?.variantId ?? '').trim(), quantity: Math.trunc(Number(i?.quantity ?? 0)) }))
        : [],
    });
    if (!orderRes.ok) return { ok: false, error: orderRes.error };

    const method: PaymentMethod =
      input.paymentMethod === 'cash' || input.paymentMethod === 'card' || input.paymentMethod === 'credit' || input.paymentMethod === 'mobile_money'
        ? input.paymentMethod
        : 'cash';
    const payRes = this.confirmPayment({
      orderId: orderRes.order.id,
      idempotencyKey: `pay-${idempotencyKey}`,
      method,
      amount: orderRes.order.totalAmount,
      reference: `POS-${orderRes.order.orderNumber}`,
    });
    if (!payRes.ok) return { ok: false, error: payRes.error };

    if (!orderRes.deduplicated) {
      session.salesCount += 1;
      if (method === 'cash') session.totalCash += orderRes.order.totalAmount;
      else if (method === 'card') session.totalCard += orderRes.order.totalAmount;
      else if (method === 'mobile_money') session.totalMobileMoney += orderRes.order.totalAmount;
      else if (method === 'credit') session.totalCredit += orderRes.order.totalAmount;

      this.addAudit({
        entityType: 'pos',
        entityId: orderRes.order.id,
        action: 'sale',
        actorId: actor.id,
        actorName: actor.name,
        storeId: session.storeId,
        summary: `Vente POS ${orderRes.order.orderNumber} (${orderRes.order.totalAmount} Ar, ${method})`,
      });
      this.save();
    }

    return {
      ok: true,
      order: payRes.order,
      payment: payRes.payment,
      session: clone(session),
      deduplicated: orderRes.deduplicated,
    };
  }

  listPaymentDestinations(actor: PublicStaffUser, storeId?: string): PaymentDestination[] {
    return this.paymentDestinations
      .filter((d) => actor.role === 'SUPERADMIN' || canAccessStore(actor, d.storeId))
      .filter((d) => !storeId || d.storeId === storeId)
      .map((d) => clone(d));
  }

  upsertPaymentDestination(
    actor: PublicStaffUser,
    input: {
      id?: string;
      storeId: string;
      method: PaymentMethod;
      label: string;
      accountIdentifier: string;
      accountHolderName?: string;
      provider?: string;
      active?: boolean;
    },
  ): { ok: true; destination: PaymentDestination } | { ok: false; error: string } {
    const storeId = String(input.storeId ?? '').trim();
    if (!storeId) return { ok: false, error: 'Boutique requise.' };
    if (actor.role !== 'SUPERADMIN' && !canAccessStore(actor, storeId)) {
      return { ok: false, error: 'Boutique non autorisée pour configurer les paiements.' };
    }
    const accountIdentifier = String(input.accountIdentifier ?? '').trim().slice(0, 80);
    if (!accountIdentifier) {
      return { ok: false, error: 'Identifiant de destination (numéro / compte) requis.' };
    }
    const method: PaymentMethod =
      input.method === 'cash' || input.method === 'card' || input.method === 'credit' || input.method === 'mobile_money'
        ? input.method
        : 'mobile_money';
    const label = String(input.label ?? '').trim().slice(0, 120) || `${method} · ${storeId}`;
    const now = new Date().toISOString();

    if (input.id) {
      const existing = this.paymentDestinations.find((d) => d.id === input.id);
      if (!existing) return { ok: false, error: 'Destination de paiement introuvable.' };
      if (actor.role !== 'SUPERADMIN' && !canAccessStore(actor, existing.storeId)) {
        return { ok: false, error: 'Boutique non autorisée.' };
      }
      existing.storeId = storeId;
      existing.method = method;
      existing.label = label;
      existing.accountIdentifier = accountIdentifier;
      existing.accountHolderName = input.accountHolderName ? String(input.accountHolderName).trim().slice(0, 120) : undefined;
      existing.provider = input.provider ? String(input.provider).trim().slice(0, 80) : undefined;
      existing.active = input.active !== undefined ? Boolean(input.active) : existing.active;
      existing.updatedAt = now;
      this.addAudit({
        entityType: 'payment',
        entityId: existing.id,
        action: 'update',
        actorId: actor.id,
        actorName: actor.name,
        storeId,
        summary: `Mise à jour destination paiement ${existing.label}`,
      });
      this.save();
      return { ok: true, destination: clone(existing) };
    }

    const destination: PaymentDestination = {
      id: `paydest-${crypto.randomUUID().slice(0, 8)}`,
      storeId,
      method,
      label,
      accountIdentifier,
      accountHolderName: input.accountHolderName ? String(input.accountHolderName).trim().slice(0, 120) : undefined,
      provider: input.provider ? String(input.provider).trim().slice(0, 80) : undefined,
      active: input.active !== undefined ? Boolean(input.active) : true,
      createdAt: now,
      updatedAt: now,
    };
    this.paymentDestinations.unshift(destination);
    this.addAudit({
      entityType: 'payment',
      entityId: destination.id,
      action: 'create',
      actorId: actor.id,
      actorName: actor.name,
      storeId,
      summary: `Création destination paiement ${destination.label}`,
    });
    this.save();
    return { ok: true, destination: clone(destination) };
  }

  deactivatePaymentDestination(actor: PublicStaffUser, id: string): { ok: true; destination: PaymentDestination } | { ok: false; error: string } {
    const existing = this.paymentDestinations.find((d) => d.id === id);
    if (!existing) return { ok: false, error: 'Destination de paiement introuvable.' };
    if (actor.role !== 'SUPERADMIN' && !canAccessStore(actor, existing.storeId)) {
      return { ok: false, error: 'Boutique non autorisée.' };
    }
    existing.active = false;
    existing.updatedAt = new Date().toISOString();
    this.addAudit({
      entityType: 'payment',
      entityId: existing.id,
      action: 'deactivate',
      actorId: actor.id,
      actorName: actor.name,
      storeId: existing.storeId,
      summary: `Désactivation destination paiement ${existing.label}`,
    });
    this.save();
    return { ok: true, destination: clone(existing) };
  }

  listSubscriptions(actor: PublicStaffUser): SubscriptionRecord[] {
    if (actor.role !== 'SUPERADMIN') return [];
    return this.subscriptions.map((s) => clone(s));
  }

  upsertSubscription(
    actor: PublicStaffUser,
    input: {
      id?: string;
      storeId: string;
      plan: 'starter' | 'pro' | 'enterprise';
      monthlyFee?: number;
      status: 'active' | 'past_due' | 'suspended';
      renewalDate: string;
      billingNote?: string;
    },
  ): { ok: true; subscription: SubscriptionRecord } | { ok: false; error: string } {
    if (actor.role !== 'SUPERADMIN') {
      return { ok: false, error: 'Réservé au superadmin.' };
    }
    const store = this.stores.find((s) => s.id === String(input.storeId ?? '').trim());
    if (!store) return { ok: false, error: 'Boutique introuvable.' };
    const planPrices = { starter: 75000, pro: 150000, enterprise: 320000 };
    const plan = input.plan === 'starter' || input.plan === 'pro' || input.plan === 'enterprise' ? input.plan : 'starter';
    const monthlyFee = Math.max(0, Math.round(Number(input.monthlyFee ?? planPrices[plan])));
    const status = input.status === 'past_due' || input.status === 'suspended' ? input.status : 'active';
    const renewalDate = String(input.renewalDate ?? '').trim() || new Date(Date.now() + 30 * 86400 * 1000).toISOString().slice(0, 10);
    const now = new Date().toISOString();

    if (input.id) {
      const existing = this.subscriptions.find((s) => s.id === input.id);
      if (!existing) return { ok: false, error: 'Abonnement introuvable.' };
      existing.storeId = store.id;
      existing.storeName = store.name;
      existing.plan = plan;
      existing.monthlyFee = monthlyFee;
      existing.status = status;
      existing.renewalDate = renewalDate;
      existing.billingNote = input.billingNote ? String(input.billingNote).trim().slice(0, 240) : undefined;
      existing.updatedAt = now;
      this.addAudit({
        entityType: 'store',
        entityId: existing.id,
        action: 'subscription.update',
        actorId: actor.id,
        actorName: actor.name,
        storeId: store.id,
        summary: `Mise à jour abonnement ${store.name} (${plan}, ${status})`,
      });
      this.save();
      return { ok: true, subscription: clone(existing) };
    }

    const existing = this.subscriptions.find((s) => s.storeId === store.id);
    if (existing) {
      return { ok: false, error: 'Un abonnement existe déjà pour cette boutique.' };
    }
    const subscription: SubscriptionRecord = {
      id: `sub-${crypto.randomUUID().slice(0, 8)}`,
      storeId: store.id,
      storeName: store.name,
      plan,
      monthlyFee,
      status,
      renewalDate,
      billingNote: input.billingNote ? String(input.billingNote).trim().slice(0, 240) : undefined,
      createdAt: now,
      updatedAt: now,
    };
    this.subscriptions.unshift(subscription);
    this.addAudit({
      entityType: 'store',
      entityId: subscription.id,
      action: 'subscription.create',
      actorId: actor.id,
      actorName: actor.name,
      storeId: store.id,
      summary: `Création abonnement ${store.name} (${plan})`,
    });
    this.save();
    return { ok: true, subscription: clone(subscription) };
  }

  refundOrder(actor: PublicStaffUser, orderId: string, reason: string): { ok: true; order: Order } | { ok: false; error: string } {
    const order = this.orders.find((o) => o.id === orderId);
    if (!order) return { ok: false, error: 'Commande introuvable.' };
    if (
      actor.role !== 'SUPERADMIN' &&
      !order.storeAllocations.some((alloc) => canAccessStore(actor, alloc.storeId))
    ) {
      return { ok: false, error: 'Boutique non autorisée pour cette commande.' };
    }
    if (order.status === 'refunded') return { ok: false, error: 'Commande déjà remboursée.' };

    // Return stock for physical items
    for (const item of order.items) {
      const prod = this.products.find((p) => p.id === item.productId);
      if (prod?.type === 'physical') {
        const stk = this.stock.find((s) => s.variantId === item.variantId);
        if (stk) {
          stk.available += item.quantity;
          if (stk.reserved >= item.quantity) stk.reserved -= item.quantity;
        }
      }
    }

    order.status = 'refunded';
    order.paymentStatus = 'refunded';
    for (const alloc of order.storeAllocations) {
      alloc.status = 'refunded';
    }

    this.reverseLoyaltyPointsForOrder(order, 'Commande remboursée');

    this.payments.unshift({
      id: `pay-ref-${crypto.randomUUID().slice(0, 8)}`,
      orderId: order.id,
      idempotencyKey: `refund-${order.id}`,
      method: 'cash',
      amount: -order.totalAmount,
      status: 'refunded',
      reference: reason || `AVOIR-${order.orderNumber}`,
      createdAt: new Date().toISOString(),
    });

    this.bumpVersion();
    this.addAudit({
      entityType: 'order',
      entityId: order.id,
      action: 'refund',
      actorId: actor.id,
      actorName: actor.name,
      storeId: order.storeAllocations[0]?.storeId ?? null,
      summary: `Remboursement / avoir sur ${order.orderNumber} (${reason || 'Retour client'})`,
    });
    this.save();

    return { ok: true, order: clone(order) };
  }

  private findClientAccountForOrder(order: Order): ClientAccount | undefined {
    return this.clientAccounts.find(
      (c) =>
        (order.customerId && order.customerId !== 'cust-guest' && c.customerId === order.customerId) ||
        (order.customerEmail && c.email && c.email.toLowerCase() === order.customerEmail.toLowerCase()),
    );
  }

  awardLoyaltyPointsForOrder(order: Order, reasonLabel = 'Achat validé', createdAtOverride?: string): number {
    if (order.status === 'cancelled' || order.status === 'refunded') return 0;
    const cli = this.findClientAccountForOrder(order);
    if (!cli) return 0;

    const alreadyAwarded = this.loyaltyTransactions.some(
      (t) => t.orderId === order.id && t.type === 'earn',
    );
    if (alreadyAwarded) return 0;

    const points = calculateLoyaltyPointsForAmount(order.totalAmount);
    if (points <= 0) return 0;

    cli.loyaltyPoints = Math.max(0, Math.round(cli.loyaltyPoints ?? 0)) + points;
    const tx: LoyaltyTransaction = {
      id: `loy-${crypto.randomUUID().slice(0, 8)}`,
      clientId: cli.id,
      orderId: order.id,
      orderNumber: order.orderNumber,
      amountAr: order.totalAmount,
      points,
      type: 'earn',
      description: `${reasonLabel} · Commande ${order.orderNumber}`,
      createdAt: createdAtOverride ?? new Date().toISOString(),
    };
    this.loyaltyTransactions.unshift(tx);
    return points;
  }

  reverseLoyaltyPointsForOrder(order: Order, reasonLabel = 'Commande annulée'): number {
    const earnTx = this.loyaltyTransactions.find(
      (t) => t.orderId === order.id && t.type === 'earn',
    );
    if (!earnTx) return 0;

    const alreadyReversed = this.loyaltyTransactions.some(
      (t) => t.orderId === order.id && t.type === 'reversal',
    );
    if (alreadyReversed) return 0;

    const cli = this.clientAccounts.find((c) => c.id === earnTx.clientId);
    if (!cli) return 0;

    cli.loyaltyPoints = Math.max(0, Math.round(cli.loyaltyPoints ?? 0) - earnTx.points);
    this.loyaltyTransactions.unshift({
      id: `loy-${crypto.randomUUID().slice(0, 8)}`,
      clientId: cli.id,
      orderId: order.id,
      orderNumber: order.orderNumber,
      amountAr: order.totalAmount,
      points: -earnTx.points,
      type: 'reversal',
      description: `${reasonLabel} · Commande ${order.orderNumber}`,
      createdAt: new Date().toISOString(),
    });
    return earnTx.points;
  }

  private reconcileLoyaltyPoints(): boolean {
    let changed = false;
    for (const cli of this.clientAccounts) {
      if (typeof cli.loyaltyPoints !== 'number' || !Number.isFinite(cli.loyaltyPoints)) {
        cli.loyaltyPoints = 0;
        changed = true;
      }
    }
    for (const order of this.orders) {
      if (
        (order.paymentStatus === 'paid' || order.status === 'completed') &&
        order.status !== 'cancelled' &&
        order.status !== 'refunded'
      ) {
        const awarded = this.awardLoyaltyPointsForOrder(order, 'Achat validé', order.createdAt);
        if (awarded > 0) {
          changed = true;
        }
      }
    }
    return changed;
  }

  getClientLoyaltySummary(clientId: string): {
    loyaltyPoints: number;
    tier: ReturnType<typeof getLoyaltyTierInfo>['tier'];
    nextTier: ReturnType<typeof getLoyaltyTierInfo>['nextTier'];
    nextThreshold: number | null;
    progressPercent: number;
    rateArPerPoint: number;
    transactions: LoyaltyTransaction[];
  } {
    const account = this.clientAccounts.find((c) => c.id === clientId);
    const loyaltyPoints = Math.max(0, Math.round(account?.loyaltyPoints ?? 0));
    const tierInfo = getLoyaltyTierInfo(loyaltyPoints);
    const transactions = this.loyaltyTransactions
      .filter((t) => t.clientId === clientId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return {
      loyaltyPoints,
      ...tierInfo,
      rateArPerPoint: LOYALTY_RATE_AR_PER_POINT,
      transactions: clone(transactions),
    };
  }

  findCustomerDuplicates(): { primary: Customer; duplicate: Customer; reason: string }[] {
    const pairs: { primary: Customer; duplicate: Customer; reason: string }[] = [];
    for (let i = 0; i < this.customers.length; i++) {
      for (let j = i + 1; j < this.customers.length; j++) {
        const a = this.customers[i];
        const b = this.customers[j];
        if (a.status === 'archived' || b.status === 'archived') continue;
        const phoneA = a.phone.replace(/\s+/g, '');
        const phoneB = b.phone.replace(/\s+/g, '');
        if ((phoneA && phoneA === phoneB) || (a.email && a.email.toLowerCase() === b.email.toLowerCase())) {
          pairs.push({
            primary: sanitizeCustomer(a),
            duplicate: sanitizeCustomer(b),
            reason: phoneA === phoneB ? 'Téléphone identique' : 'Email identique',
          });
        } else if (normalizeSearchText(a.name) === normalizeSearchText(b.name)) {
          pairs.push({
            primary: sanitizeCustomer(a),
            duplicate: sanitizeCustomer(b),
            reason: 'Nom identique',
          });
        }
      }
    }
    return pairs;
  }

  mergeCustomers(
    actor: PublicStaffUser,
    primaryId: string,
    duplicateId: string,
  ): { ok: true; customer: Customer } | { ok: false; error: string } {
    if (primaryId === duplicateId) return { ok: false, error: 'Impossible de fusionner un client avec lui-même.' };
    const primary = this.customers.find((c) => c.id === primaryId);
    const duplicate = this.customers.find((c) => c.id === duplicateId);
    if (!primary || !duplicate) return { ok: false, error: 'Client introuvable.' };

    primary.addresses = [...primary.addresses, ...duplicate.addresses];
    primary.storeIds = Array.from(new Set([...primary.storeIds, ...duplicate.storeIds]));
    primary.totalSpent += duplicate.totalSpent;
    primary.orderCount += duplicate.orderCount;
    primary.notes = [primary.notes, duplicate.notes].filter(Boolean).join(' | ');

    for (const order of this.orders) {
      if (order.customerId === duplicate.id) {
        order.customerId = primary.id;
      }
    }
    duplicate.status = 'archived';

    this.addAudit({
      entityType: 'customer',
      entityId: primary.id,
      action: 'merge',
      actorId: actor.id,
      actorName: actor.name,
      storeId: null,
      summary: `Fusion du client ${duplicate.name} vers ${primary.name}`,
    });
    this.save();

    return { ok: true, customer: sanitizeCustomer(primary) };
  }

  private seedHybridB2BAndAfterSales(): void {
    const laptop = this.products.find((p) => p.storeId === 'store-technova')!;
    const router = this.products.find((p) => p.storeId === 'store-infoconnect')!;

    this.b2bRfqs = [
      {
        id: 'rfq-seed-001',
        rfqNumber: 'RFQ-2026-001',
        clientId: 'cli-001',
        customerId: 'cust-001',
        companyOrName: 'Cabinet Horizon Conseil SARL',
        contact: 'andry.rakoto@example.mg · +261 34 12 456 78',
        productId: laptop.id,
        productName: laptop.name,
        categoryName: 'Matériel Informatique',
        quantity: 12,
        specifications: '16 Go RAM min, SSD 512 Go NVMe, clavier AZERTY FR, facture TVA 20% requise.',
        targetBudget: 24000000,
        desiredLeadTimeDays: 5,
        deliveryLocation: 'Antananarivo — Ivandry',
        frequency: 'trimestrielle',
        attachmentName: 'cahier-charges-postes-2026.pdf',
        status: 'quoted',
        offers: [
          {
            id: 'off-b2b-1',
            rfqId: 'rfq-seed-001',
            storeId: 'store-technova',
            storeName: 'TechNova Informatique',
            unitPrice: Math.round(laptop.price * 0.86),
            moq: 10,
            leadTimeDays: 3,
            shippingFee: 0,
            warranty: 'Garantie sur site 24 mois + prêt matériel de secours',
            paymentTerms: 'Acompte 30% + solde à la livraison (Virement / MVola Pro)',
            validUntil: '2026-12-31',
            note: 'Remise volume appliquée sur lot de 12 unités avec préparation Windows/Linux incluse.',
            status: 'proposed',
            createdAt: '2026-03-20T09:00:00.000Z',
          },
          {
            id: 'off-b2b-2',
            rfqId: 'rfq-seed-001',
            storeId: 'store-infoconnect',
            storeName: 'InfoConnect Tana',
            unitPrice: Math.round(laptop.price * 0.89),
            moq: 5,
            leadTimeDays: 2,
            shippingFee: 25000,
            warranty: 'Garantie atelier 24 mois',
            paymentTerms: '50% commande / 50% réception sous facture TVA',
            validUntil: '2026-12-20',
            note: 'Stock immédiat à Behoririka, livraison sous 48h possible.',
            status: 'proposed',
            createdAt: '2026-03-20T11:30:00.000Z',
          },
        ],
        messages: [
          {
            id: 'b2bm-1',
            rfqId: 'rfq-seed-001',
            senderRole: 'seller',
            senderName: 'TechNova Informatique',
            storeId: 'store-technova',
            body: 'Bonjour, nos 12 postes sont disponibles en stock Ankorondrano. Nous offrons la livraison et le pré-paramétrage.',
            createdAt: '2026-03-20T09:05:00.000Z',
          },
          {
            id: 'b2bm-2',
            rfqId: 'rfq-seed-001',
            senderRole: 'buyer',
            senderName: 'Cabinet Horizon Conseil SARL',
            body: 'Parfait, pouvez-vous confirmer que la facture mentionnera bien le NIF/STAT de notre société ?',
            createdAt: '2026-03-20T10:12:00.000Z',
          },
        ],
        createdAt: '2026-03-19T14:00:00.000Z',
      },
      {
        id: 'rfq-seed-002',
        rfqNumber: 'RFQ-2026-002',
        clientId: 'cli-001',
        customerId: 'cust-001',
        companyOrName: 'Université Tech Campus Fianarantsoa',
        contact: 'infra@campus-fianar.mg · +261 32 88 210 15',
        productId: router.id,
        productName: router.name,
        categoryName: 'Réseau & Sécurité',
        quantity: 20,
        specifications: 'Déploiement Wi-Fi 6E campus avec gestion centralisée et PoE+.',
        targetBudget: 9500000,
        desiredLeadTimeDays: 7,
        deliveryLocation: 'Fianarantsoa — Centre',
        frequency: 'mensuelle',
        status: 'open',
        offers: [
          {
            id: 'off-b2b-3',
            rfqId: 'rfq-seed-002',
            storeId: 'store-infoconnect',
            storeName: 'InfoConnect Tana',
            unitPrice: Math.round(router.price * 0.84),
            moq: 15,
            leadTimeDays: 4,
            shippingFee: 45000,
            warranty: 'Garantie remplacement standard 24 mois',
            paymentTerms: 'Acompte 40% + solde 15 jours fin de mois',
            validUntil: '2026-12-30',
            note: 'Tarif éducation / volume >= 15 bornes avec assistance configuration VLAN.',
            status: 'proposed',
            createdAt: '2026-03-21T08:15:00.000Z',
          },
        ],
        messages: [],
        createdAt: '2026-03-20T16:40:00.000Z',
      },
    ];

    this.afterSalesCases = [
      {
        id: 'sav-case-001',
        clientId: 'cli-001',
        orderId: 'ord-seed-1000',
        orderNumber: 'CMD-1000',
        storeId: 'store-technova',
        storeName: 'TechNova Informatique',
        type: 'repair',
        itemSummary: laptop.name,
        reason: 'Demande de vérification chargeur USB-C sous garantie 24 mois',
        status: 'in_review',
        messages: [
          {
            id: 'asm-1',
            senderRole: 'client',
            senderName: 'Andry Rakotomalala',
            body: 'Bonjour, je souhaite vérifier le câble d’alimentation reçu avec le portable lors de mon passage à Ankorondrano.',
            createdAt: '2026-03-21T09:00:00.000Z',
          },
          {
            id: 'asm-2',
            senderRole: 'store',
            senderName: 'TechNova Informatique',
            body: 'Bonjour Andry, vous pouvez passer à notre comptoir atelier avec la facture CMD-1000 pour un test immédiat et échange standard si besoin.',
            createdAt: '2026-03-21T09:35:00.000Z',
          },
        ],
        createdAt: '2026-03-21T09:00:00.000Z',
      },
    ];

    this.searchEvents = [
      { query: 'ordinateur portable', resultsCount: 9, createdAt: '2026-03-21T08:00:00.000Z' },
      { query: 'routeur wifi 6e', resultsCount: 5, createdAt: '2026-03-21T08:10:00.000Z' },
      { query: 'baskets cuir 42', resultsCount: 6, createdAt: '2026-03-21T08:15:00.000Z' },
    ];
  }

  releaseExpiredReservations(): void {
    const now = Date.now();
    this.stockReservations = this.stockReservations.filter((r) => new Date(r.expiresAt).getTime() > now);
  }

  reserveCartStock(
    cartSessionKey: string,
    items: { variantId: string; quantity: number }[],
  ): { ok: true; reservations: StockReservation[]; expiresAt: string } | { ok: false; error: string } {
    this.releaseExpiredReservations();
    const key = cartSessionKey.trim() || `cart-${crypto.randomUUID().slice(0, 8)}`;
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

    for (const item of items) {
      const qty = Math.max(1, Math.trunc(Number(item.quantity)));
      const variant = this.variants.find((v) => v.id === item.variantId && v.status === 'active');
      if (!variant) continue;
      const product = this.products.find((p) => p.id === variant.productId);
      if (!product || product.type !== 'physical') continue;
      const stk = this.stock.find((s) => s.variantId === variant.id);
      const heldByOthers = this.stockReservations
        .filter((r) => r.variantId === variant.id && r.cartSessionKey !== key)
        .reduce((sum, r) => sum + r.quantity, 0);
      const free = Math.max(0, (stk?.available ?? 0) - heldByOthers);
      if (free < qty) {
        return {
          ok: false,
          error: `Stock insuffisant pour réserver ${product.name} (${variant.name}) : ${free} disponible(s).`,
        };
      }
    }

    // Replace existing reservations for this cart session
    this.stockReservations = this.stockReservations.filter((r) => r.cartSessionKey !== key);
    const created: StockReservation[] = [];
    for (const item of items) {
      const qty = Math.max(1, Math.trunc(Number(item.quantity)));
      const variant = this.variants.find((v) => v.id === item.variantId);
      const product = variant ? this.products.find((p) => p.id === variant.productId) : undefined;
      if (!variant || !product || product.type !== 'physical') continue;
      const rec: StockReservation = {
        id: `res-${crypto.randomUUID().slice(0, 8)}`,
        cartSessionKey: key,
        variantId: variant.id,
        quantity: qty,
        expiresAt,
      };
      this.stockReservations.push(rec);
      created.push(rec);
    }

    this.save();
    return { ok: true, reservations: clone(created), expiresAt };
  }

  submitB2BRfq(input: {
    clientId?: string;
    customerId?: string;
    companyOrName: string;
    contact: string;
    productId?: string;
    categoryName: string;
    quantity: number;
    specifications: string;
    targetBudget?: number;
    desiredLeadTimeDays: number;
    deliveryLocation: string;
    frequency: OrderFrequency;
    attachmentName?: string;
  }): { ok: true; rfq: B2BRfqRequest } | { ok: false; error: string } {
    if (!input.companyOrName.trim() || !input.contact.trim() || !input.specifications.trim()) {
      return { ok: false, error: 'Entreprise/Nom, contact et spécifications techniques obligatoires.' };
    }
    const qty = Math.max(1, Math.trunc(Number(input.quantity || 1)));
    const prod = input.productId ? this.products.find((p) => p.id === input.productId) : undefined;
    const matchingStores = prod
      ? this.stores.filter((s) => s.id === prod.storeId || (prod.storeId === 'store-technova' && s.id === 'store-infoconnect'))
      : this.stores.slice(0, 2);

    const rfqId = `rfq-${crypto.randomUUID().slice(0, 8)}`;
    const baseRefPrice = prod ? prod.price : 250000;
    const autoOffers: B2BQuoteOffer[] = matchingStores.map((st, idx) => {
      const discountFactor = qty >= 20 ? 0.82 : qty >= 10 ? 0.88 : 0.94;
      const unitPrice = Math.round(baseRefPrice * (discountFactor + idx * 0.03));
      return {
        id: `off-${crypto.randomUUID().slice(0, 8)}`,
        rfqId,
        storeId: st.id,
        storeName: st.name,
        unitPrice,
        moq: Math.min(qty, idx === 0 ? 5 : 3),
        leadTimeDays: Math.max(1, Math.min(input.desiredLeadTimeDays || 5, 2 + idx * 2)),
        shippingFee: input.deliveryLocation.toLowerCase().includes('antananarivo') && idx === 0 ? 0 : 25000,
        warranty: 'Garantie professionnelle 24 mois + facture TVA 20%',
        paymentTerms: idx === 0 ? '30% acompte + 70% à la réception' : '50% commande + 50% livraison',
        validUntil: new Date(Date.now() + 21 * 86400 * 1000).toISOString().slice(0, 10),
        note: `Proposition B2B automatique pré-chiffrée pour ${qty} unité(s) livrées à ${input.deliveryLocation}.`,
        status: 'proposed',
        createdAt: new Date().toISOString(),
      };
    });

    const rfq: B2BRfqRequest = {
      id: rfqId,
      rfqNumber: `RFQ-2026-${String(this.b2bRfqs.length + 1).padStart(3, '0')}`,
      clientId: input.clientId,
      customerId: input.customerId,
      companyOrName: input.companyOrName.trim(),
      contact: input.contact.trim(),
      ...(prod ? { productId: prod.id, productName: prod.name } : {}),
      categoryName: input.categoryName.trim() || 'Équipement Multi-Boutiques',
      quantity: qty,
      specifications: input.specifications.trim(),
      ...(input.targetBudget ? { targetBudget: Number(input.targetBudget) } : {}),
      desiredLeadTimeDays: Math.max(1, Number(input.desiredLeadTimeDays || 5)),
      deliveryLocation: input.deliveryLocation.trim() || 'Antananarivo',
      frequency: input.frequency || 'ponctuelle',
      ...(input.attachmentName?.trim() ? { attachmentName: input.attachmentName.trim() } : {}),
      status: autoOffers.length > 0 ? 'quoted' : 'open',
      offers: autoOffers,
      messages: [
        {
          id: `b2bm-${crypto.randomUUID().slice(0, 8)}`,
          rfqId,
          senderRole: 'seller',
          senderName: matchingStores[0]?.name || 'TechNova Informatique',
          storeId: matchingStores[0]?.id,
          body: `Demande ${`RFQ-2026-${String(this.b2bRfqs.length + 1).padStart(3, '0')}`} reçue. Une première offre chiffrée est disponible ci-dessus pour ${qty} unité(s).`,
          createdAt: new Date().toISOString(),
        },
      ],
      createdAt: new Date().toISOString(),
    };

    this.b2bRfqs.unshift(rfq);
    this.save();
    return { ok: true, rfq: clone(rfq) };
  }

  addB2BMessage(
    rfqId: string,
    input: { senderRole: 'buyer' | 'seller'; senderName: string; storeId?: string; body: string },
  ): { ok: true; rfq: B2BRfqRequest } | { ok: false; error: string } {
    const rfq = this.b2bRfqs.find((r) => r.id === rfqId);
    if (!rfq) return { ok: false, error: 'Demande de devis B2B introuvable.' };
    if (!input.body.trim()) return { ok: false, error: 'Le message ne peut pas être vide.' };

    const msg: B2BMessage = {
      id: `b2bm-${crypto.randomUUID().slice(0, 8)}`,
      rfqId: rfq.id,
      senderRole: input.senderRole,
      senderName: input.senderName.trim() || 'Acheteur Pro',
      ...(input.storeId ? { storeId: input.storeId } : {}),
      body: input.body.trim(),
      createdAt: new Date().toISOString(),
    };
    rfq.messages.push(msg);
    if (rfq.status !== 'converted') rfq.status = 'negotiating';
    this.save();
    return { ok: true, rfq: clone(rfq) };
  }

  convertB2BQuoteToOrder(input: {
    rfqId: string;
    offerId: string;
    idempotencyKey: string;
    customerId?: string;
    customerName?: string;
    customerPhone?: string;
    customerEmail?: string;
  }): { ok: true; order: Order; rfq: B2BRfqRequest } | { ok: false; error: string } {
    const rfq = this.b2bRfqs.find((r) => r.id === input.rfqId);
    if (!rfq) return { ok: false, error: 'Demande de devis introuvable.' };
    const offer = rfq.offers.find((o) => o.id === input.offerId);
    if (!offer) return { ok: false, error: 'Offre fournisseur introuvable.' };

    if (rfq.status === 'converted' && rfq.convertedOrderId) {
      const existingOrder = this.orders.find((o) => o.id === rfq.convertedOrderId);
      if (existingOrder) {
        return { ok: true, order: clone(existingOrder), rfq: clone(rfq) };
      }
    }

    const targetProduct =
      (rfq.productId ? this.products.find((p) => p.id === rfq.productId) : undefined) ??
      this.products.find((p) => p.storeId === offer.storeId) ??
      this.products[0];
    const targetVariant =
      this.variants.find((v) => v.productId === targetProduct.id && v.status === 'active') ?? this.variants[0];

    const stk = this.stock.find((s) => s.variantId === targetVariant.id);
    if (targetProduct.type === 'physical' && stk && stk.available < rfq.quantity) {
      // Top up B2B warehouse incoming allocation if supplier confirmed MOQ/leadTime
      stk.available += rfq.quantity;
    }

    const orderRes = this.createOrder({
      idempotencyKey: input.idempotencyKey,
      customerId: input.customerId || rfq.customerId,
      customerName: input.customerName || rfq.companyOrName,
      customerPhone: input.customerPhone || rfq.contact,
      customerEmail: input.customerEmail,
      deliveryMethod: 'delivery',
      deliveryAddress: rfq.deliveryLocation,
      b2bQuoteId: rfq.id,
      source: 'b2b',
      items: [{ variantId: targetVariant.id, quantity: rfq.quantity, overrideUnitPrice: offer.unitPrice }],
    });

    if (!orderRes.ok) {
      return { ok: false, error: orderRes.error };
    }

    rfq.offers.forEach((o) => {
      o.status = o.id === offer.id ? 'accepted' : 'declined';
    });
    rfq.status = 'converted';
    rfq.convertedOrderId = orderRes.order.id;
    rfq.convertedOrderNumber = orderRes.order.orderNumber;
    this.save();

    return { ok: true, order: orderRes.order, rfq: clone(rfq) };
  }

  createAfterSalesCase(input: {
    clientId: string;
    customerId: string;
    orderId: string;
    type: AfterSalesCase['type'];
    itemSummary?: string;
    reason: string;
  }): { ok: true; afterSalesCase: AfterSalesCase } | { ok: false; error: string } {
    const order = this.orders.find((o) => o.id === input.orderId && o.customerId === input.customerId);
    if (!order) return { ok: false, error: 'Commande introuvable pour ce compte.' };
    if (input.reason.trim().length < 5) {
      return { ok: false, error: 'Veuillez préciser le motif (5 caractères minimum).' };
    }
    const primaryAlloc = order.storeAllocations[0];
    const newCase: AfterSalesCase = {
      id: `sav-case-${crypto.randomUUID().slice(0, 8)}`,
      clientId: input.clientId,
      orderId: order.id,
      orderNumber: order.orderNumber,
      storeId: primaryAlloc?.storeId,
      storeName: primaryAlloc?.storeName,
      type: input.type,
      itemSummary: input.itemSummary?.trim() || order.items.map((i) => i.productName).join(', '),
      reason: input.reason.trim(),
      status: 'open',
      messages: [
        {
          id: `asm-${crypto.randomUUID().slice(0, 8)}`,
          senderRole: 'client',
          senderName: order.customerName,
          body: input.reason.trim(),
          createdAt: new Date().toISOString(),
        },
      ],
      createdAt: new Date().toISOString(),
    };
    this.afterSalesCases.unshift(newCase);
    this.save();
    return { ok: true, afterSalesCase: clone(newCase) };
  }

  replyAfterSalesCase(
    caseId: string,
    clientId: string,
    senderName: string,
    body: string,
  ): { ok: true; afterSalesCase: AfterSalesCase } | { ok: false; error: string } {
    const found = this.afterSalesCases.find((c) => c.id === caseId && c.clientId === clientId);
    if (!found) return { ok: false, error: 'Dossier après-vente introuvable.' };
    if (!body.trim()) return { ok: false, error: 'Le message est vide.' };

    found.messages.push({
      id: `asm-${crypto.randomUUID().slice(0, 8)}`,
      senderRole: 'client',
      senderName,
      body: body.trim(),
      createdAt: new Date().toISOString(),
    });
    if (found.status === 'open') found.status = 'in_review';
    this.save();
    return { ok: true, afterSalesCase: clone(found) };
  }

  rateOrderDelivery(
    orderId: string,
    customerId: string,
    rating: number,
    comment: string,
  ): { ok: true; order: Order } | { ok: false; error: string } {
    const order = this.orders.find((o) => o.id === orderId && o.customerId === customerId);
    if (!order) return { ok: false, error: 'Commande introuvable.' };
    order.deliveryRating = {
      rating: Math.min(5, Math.max(1, Math.round(rating))),
      comment: comment.trim(),
      createdAt: new Date().toISOString(),
    };
    this.save();
    return { ok: true, order: clone(order) };
  }

  submitContentReport(input: {
    targetType: ContentReport['targetType'];
    targetId: string;
    reason: string;
    details: string;
    reporterContact?: string;
  }): ContentReport {
    const report: ContentReport = {
      id: `rep-${crypto.randomUUID().slice(0, 8)}`,
      targetType: input.targetType,
      targetId: input.targetId,
      reason: input.reason.trim(),
      details: input.details.trim(),
      reporterContact: input.reporterContact?.trim(),
      status: 'open',
      createdAt: new Date().toISOString(),
    };
    this.contentReports.unshift(report);
    this.save();
    return clone(report);
  }

  trackSearchEvent(query: string, resultsCount: number): void {
    const clean = query.trim();
    if (!clean) return;
    this.searchEvents.unshift({
      query: clean,
      resultsCount: Math.max(0, Math.trunc(resultsCount)),
      createdAt: new Date().toISOString(),
    });
    if (this.searchEvents.length > 500) {
      this.searchEvents.length = 500;
    }
    this.save();
  }

  getSearchAnalyticsSummary(): SearchAnalyticsSummary {
    const totalSearches = this.searchEvents.length;
    const zeroEvents = this.searchEvents.filter((e) => e.resultsCount === 0);
    const counts = new Map<string, number>();
    for (const ev of zeroEvents) {
      const q = ev.query.toLowerCase();
      counts.set(q, (counts.get(q) ?? 0) + 1);
    }
    const topZeroQueries = Array.from(counts.entries())
      .map(([query, count]) => ({ query, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
    return {
      totalSearches,
      zeroResultCount: zeroEvents.length,
      zeroResultRate: totalSearches > 0 ? Number(((zeroEvents.length / totalSearches) * 100).toFixed(1)) : 0,
      topZeroQueries,
    };
  }

  isOrderShipped(order: Order): boolean {
    return order.status === 'ready' || (order.status as string) === 'expédiée';
  }

  getOrderTrackingLocation(
    orderIdOrNumber: string,
    restrictCustomer?: { customerId: string; email?: string },
  ):
    | {
        ok: true;
        orderId: string;
        orderNumber: string;
        status: Order['status'];
        shipped: boolean;
        tracking: DeliveryTrackingLocation | null;
      }
    | { ok: false; error: string } {
    const clean = orderIdOrNumber.trim();
    const order = this.orders.find(
      (o) => o.id === clean || o.orderNumber.toUpperCase() === clean.toUpperCase(),
    );
    if (!order) {
      return { ok: false, error: 'Commande introuvable.' };
    }
    if (restrictCustomer) {
      const owns =
        order.customerId === restrictCustomer.customerId ||
        (restrictCustomer.email &&
          order.customerEmail?.toLowerCase() === restrictCustomer.email.toLowerCase());
      if (!owns) {
        return { ok: false, error: 'Commande introuvable pour ce compte.' };
      }
    }

    const shipped = this.isOrderShipped(order);
    if (!shipped) {
      return {
        ok: true,
        orderId: order.id,
        orderNumber: order.orderNumber,
        status: order.status,
        shipped: false,
        tracking: null,
      };
    }

    const primaryStoreId = order.storeAllocations[0]?.storeId;
    const primaryStore = this.stores.find((s) => s.id === primaryStoreId) ?? this.stores[0];
    const isFianar =
      order.deliveryAddress.toLowerCase().includes('fianarantsoa') ||
      primaryStore?.city.toLowerCase().includes('fianarantsoa');

    const storeCoordMap: Record<string, { lat: number; lng: number; label: string }> = {
      'store-technova': { lat: -18.8865, lng: 47.5255, label: 'TechNova · Ankorondrano, Antananarivo' },
      'store-urbanshoes': { lat: -18.9086, lng: 47.5218, label: 'Urban Shoes · Analakely, Antananarivo' },
      'store-infoconnect': { lat: -18.9032, lng: 47.5236, label: 'InfoConnect · Behoririka, Antananarivo' },
      'store-modastyle': { lat: -21.4527, lng: 47.0857, label: 'ModaStyle · Tsianolondroa, Fianarantsoa' },
    };

    const origin =
      (primaryStore && storeCoordMap[primaryStore.id]) ||
      (isFianar
        ? { lat: -21.4527, lng: 47.0857, label: `${primaryStore?.name ?? 'Entrepôt'} · Fianarantsoa` }
        : { lat: -18.8865, lng: 47.5255, label: `${primaryStore?.name ?? 'Entrepôt'} · Ankorondrano` });

    const destination = isFianar
      ? { lat: -21.4586, lng: 47.0921, label: order.deliveryAddress || 'Fianarantsoa Centre' }
      : { lat: -18.9114, lng: 47.5252, label: order.deliveryAddress || 'Analakely, Antananarivo 101' };

    const waypoints = isFianar
      ? [
          { lat: -21.4534, lng: 47.0869, zone: 'Avenue Printemps · Tsianolondroa' },
          { lat: -21.4549, lng: 47.0884, zone: 'Carrefour Ankofafa · Fianarantsoa' },
          { lat: -21.4562, lng: 47.0897, zone: 'Boulevard Philibert Tsiranana' },
          { lat: -21.4573, lng: 47.0908, zone: 'Rond-point Ambalapaiso' },
          { lat: -21.4581, lng: 47.0916, zone: 'Approche adresse destinataire' },
        ]
      : [
          { lat: -18.8912, lng: 47.5248, zone: 'Route des Hydrocarbures · Ankorondrano' },
          { lat: -18.8964, lng: 47.5239, zone: 'Carrefour Antanimena · Antananarivo' },
          { lat: -18.9018, lng: 47.5231, zone: 'Avenue Behoririka · Antananarivo' },
          { lat: -18.9061, lng: 47.5242, zone: 'Rond-point Soarano · Analakely' },
          { lat: -18.9092, lng: 47.5249, zone: 'Avenue de l’Indépendance · Analakely' },
        ];

    const prevCount = this.trackingPollCounts.get(order.id) ?? 0;
    this.trackingPollCounts.set(order.id, prevCount + 1);
    this.save();

    const wpIndex = prevCount % waypoints.length;
    const currentWp = waypoints[wpIndex];
    const progressSteps = [32, 48, 64, 78, 91];
    const deliveryVehicle: DeliveryVehicle = order.deliveryVehicle === 'voiture' ? 'voiture' : 'moto';
    const etaSteps = deliveryVehicle === 'moto' ? [14, 10, 7, 4, 2] : [22, 16, 11, 6, 3];

    const tracking: DeliveryTrackingLocation = {
      orderId: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      shipped: true,
      lat: currentWp.lat,
      lng: currentWp.lng,
      origin,
      destination,
      courierName: isFianar ? 'Toky Raveloson' : 'Mamy Rakotonirina',
      courierPhone: isFianar ? '+261 34 78 214 09' : '+261 34 55 901 42',
      deliveryVehicle,
      vehicleLabel:
        deliveryVehicle === 'moto'
          ? 'Moto Express TechBoutique · 1184 TAN'
          : 'Voiture Climatisée TechBoutique · 4812 TAD',
      etaMinutes: etaSteps[wpIndex],
      progressPercent: progressSteps[wpIndex],
      currentAddressLabel: currentWp.zone,
      lastUpdatedAt: new Date().toISOString(),
    };

    return {
      ok: true,
      orderId: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      shipped: true,
      tracking,
    };
  }

  private seedPromoCampaigns(): void {
    const shiftIsoDate = (offsetDays: number): string => {
      const d = new Date();
      d.setUTCHours(12, 0, 0, 0);
      d.setUTCDate(d.getUTCDate() + offsetDays);
      return d.toISOString().slice(0, 10);
    };
    const now = new Date().toISOString();
    this.promoCampaigns = [
      {
        id: 'promo-camp-01',
        title: 'Campagne Tech Rentrée Pro',
        kind: 'campaign',
        promoCode: 'TECH20',
        discountLabel: '-20 000 Ar dès 150 000 Ar',
        discountPercent: 15,
        storeIds: ['store-technova', 'store-infoconnect'],
        channel: 'marketplace',
        startDate: shiftIsoDate(-12),
        endDate: shiftIsoDate(5),
        active: true,
        description: 'Mise en avant ordinateurs portables, réseaux et accessoires pro.',
        createdBy: 'usr-superadmin',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'promo-flash-02',
        title: 'Vente Flash 48h — Sneakers & Streetwear',
        kind: 'flash_sale',
        discountLabel: '-25% sélection mode & baskets',
        discountPercent: 25,
        storeIds: ['store-urbanshoes', 'store-modastyle'],
        channel: 'all',
        startDate: shiftIsoDate(0),
        endDate: shiftIsoDate(2),
        active: true,
        description: 'Offre éclair sur les collections urbaines et pointures en stock.',
        createdBy: 'usr-admin-modastyle',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'promo-camp-03',
        title: 'Semaine Privilège Multi-Boutiques',
        kind: 'campaign',
        promoCode: 'BIENVENUE10',
        discountLabel: '-10% tout le catalogue',
        discountPercent: 10,
        storeIds: [],
        channel: 'all',
        startDate: shiftIsoDate(4),
        endDate: shiftIsoDate(10),
        active: true,
        description: 'Campagne nationale sur l’ensemble des 6 enseignes TechBoutique.',
        createdBy: 'usr-superadmin',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'promo-flash-04',
        title: 'Flash Livraison Moto Offerte',
        kind: 'flash_sale',
        promoCode: 'LIVRAISON0',
        discountLabel: 'Livraison 0 Ar dès 40 000 Ar',
        storeIds: [],
        channel: 'marketplace',
        startDate: shiftIsoDate(-8),
        endDate: shiftIsoDate(-5),
        active: true,
        description: 'Opération terminée sur les livraisons express Antananarivo.',
        createdBy: 'usr-superadmin',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'promo-flash-05',
        title: 'Vente Flash Digital & Formations',
        kind: 'flash_sale',
        discountLabel: '-30% Ebooks & Vidéos',
        discountPercent: 30,
        storeIds: ['store-digimedia', 'store-medialearn'],
        channel: 'web',
        startDate: shiftIsoDate(11),
        endDate: shiftIsoDate(13),
        active: true,
        description: 'Accès immédiat aux packs e-learning et licences numériques.',
        createdBy: 'usr-superadmin',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'promo-camp-06',
        title: 'Opération Cadeaux Fin d’Année',
        kind: 'campaign',
        discountLabel: '-12% coffrets & audio',
        discountPercent: 12,
        storeIds: ['store-technova', 'store-modastyle'],
        channel: 'all',
        startDate: shiftIsoDate(7),
        endDate: shiftIsoDate(19),
        active: false,
        description: 'Campagne en pause en attente de validation définitive des visuels.',
        createdBy: 'usr-superadmin',
        createdAt: now,
        updatedAt: now,
      },
    ];
  }

  listPromoCampaigns(actor: PublicStaffUser): PromoCampaign[] {
    return this.promoCampaigns
      .filter((promo) => {
        if (actor.role === 'SUPERADMIN') return true;
        if (promo.storeIds.length === 0) return true;
        return promo.storeIds.some((sid) => canAccessStore(actor, sid));
      })
      .sort((a, b) => a.startDate.localeCompare(b.startDate) || a.title.localeCompare(b.title))
      .map((p) => clone(p));
  }

  createPromoCampaign(
    actor: PublicStaffUser,
    raw: Record<string, unknown>,
  ): { ok: true; promotion: PromoCampaign } | { ok: false; error: string } {
    const title = String(raw.title ?? '').trim().slice(0, 140);
    if (title.length < 3) {
      return { ok: false, error: 'Le titre de la campagne doit contenir au moins 3 caractères.' };
    }
    const kind: PromoCampaignKind = raw.kind === 'flash_sale' ? 'flash_sale' : 'campaign';
    const startDate = String(raw.startDate ?? '').trim();
    const endDate = String(raw.endDate ?? '').trim();
    const dateCheck = validatePromoCampaignDates(startDate, endDate);
    if (!dateCheck.valid) {
      return { ok: false, error: dateCheck.reason || 'Dates invalides.' };
    }

    const requestedStores = Array.isArray(raw.storeIds)
      ? Array.from(new Set(raw.storeIds.map(String).filter(Boolean)))
      : [];

    let storeIds = requestedStores;
    if (actor.role !== 'SUPERADMIN') {
      if (storeIds.length === 0) {
        storeIds = [...actor.storeIds];
      }
      if (storeIds.length === 0 || !storeIds.every((sid) => canAccessStore(actor, sid))) {
        return { ok: false, error: 'Périmètre boutique non autorisé pour cette campagne.' };
      }
    }

    const validChannels: ('all' | ChannelType)[] = ['all', 'marketplace', 'pos', 'web', 'mobile'];
    const channel = validChannels.includes(raw.channel as 'all' | ChannelType)
      ? (raw.channel as 'all' | ChannelType)
      : 'all';

    const rawPercent = raw.discountPercent !== undefined && raw.discountPercent !== '' ? Number(raw.discountPercent) : undefined;
    if (rawPercent !== undefined && (!Number.isFinite(rawPercent) || rawPercent < 1 || rawPercent > 95)) {
      return { ok: false, error: 'Le pourcentage de remise doit être compris entre 1% et 95%.' };
    }

    const discountLabel =
      String(raw.discountLabel ?? '').trim().slice(0, 80) ||
      (rawPercent ? `-${Math.round(rawPercent)}%` : 'Offre promotionnelle');
    const promoCode = raw.promoCode ? String(raw.promoCode).trim().toUpperCase().slice(0, 24) : undefined;
    const now = new Date().toISOString();

    const promo: PromoCampaign = {
      id: `promo-${crypto.randomUUID().slice(0, 8)}`,
      title,
      kind,
      ...(promoCode ? { promoCode } : {}),
      discountLabel,
      ...(rawPercent !== undefined ? { discountPercent: Math.round(rawPercent) } : {}),
      storeIds,
      channel,
      startDate,
      endDate,
      active: raw.active !== false,
      description: raw.description ? String(raw.description).trim().slice(0, 400) : undefined,
      createdBy: actor.id,
      createdAt: now,
      updatedAt: now,
    };

    this.promoCampaigns.unshift(promo);
    this.addAudit({
      entityType: 'promotion',
      entityId: promo.id,
      action: 'create',
      actorId: actor.id,
      actorName: actor.name,
      storeId: storeIds[0] ?? null,
      summary: `Création ${kind === 'flash_sale' ? 'vente flash' : 'campagne'} "${promo.title}" (${promo.startDate} → ${promo.endDate})`,
    });
    this.save();
    return { ok: true, promotion: clone(promo) };
  }

  updatePromoCampaign(
    actor: PublicStaffUser,
    id: string,
    raw: Record<string, unknown>,
  ): { ok: true; promotion: PromoCampaign } | { ok: false; status: number; error: string } {
    const idx = this.promoCampaigns.findIndex((p) => p.id === id);
    if (idx === -1) {
      return { ok: false, status: 404, error: 'Campagne ou vente flash introuvable.' };
    }
    const curr = this.promoCampaigns[idx];

    if (actor.role !== 'SUPERADMIN') {
      if (curr.storeIds.length === 0 || !curr.storeIds.every((sid) => canAccessStore(actor, sid))) {
        return { ok: false, status: 403, error: 'Vous ne pouvez modifier que les promotions de vos boutiques.' };
      }
    }

    const nextTitle = raw.title !== undefined ? String(raw.title).trim().slice(0, 140) : curr.title;
    if (nextTitle.length < 3) {
      return { ok: false, status: 400, error: 'Le titre de la campagne doit contenir au moins 3 caractères.' };
    }

    const nextStart = raw.startDate !== undefined ? String(raw.startDate).trim() : curr.startDate;
    const nextEnd = raw.endDate !== undefined ? String(raw.endDate).trim() : curr.endDate;
    const dateCheck = validatePromoCampaignDates(nextStart, nextEnd);
    if (!dateCheck.valid) {
      return { ok: false, status: 400, error: dateCheck.reason || 'Dates invalides.' };
    }

    let nextStoreIds = curr.storeIds;
    if (Array.isArray(raw.storeIds)) {
      const candidate = Array.from(new Set(raw.storeIds.map(String).filter(Boolean)));
      if (actor.role !== 'SUPERADMIN') {
        if (candidate.length === 0 || !candidate.every((sid) => canAccessStore(actor, sid))) {
          return { ok: false, status: 403, error: 'Périmètre boutique non autorisé.' };
        }
      }
      nextStoreIds = candidate;
    }

    const validChannels: ('all' | ChannelType)[] = ['all', 'marketplace', 'pos', 'web', 'mobile'];
    const nextChannel =
      raw.channel !== undefined && validChannels.includes(raw.channel as 'all' | ChannelType)
        ? (raw.channel as 'all' | ChannelType)
        : curr.channel;

    let nextPercent = curr.discountPercent;
    if (raw.discountPercent !== undefined) {
      if (raw.discountPercent === '' || raw.discountPercent === null) {
        nextPercent = undefined;
      } else {
        const parsed = Number(raw.discountPercent);
        if (!Number.isFinite(parsed) || parsed < 1 || parsed > 95) {
          return { ok: false, status: 400, error: 'Le pourcentage de remise doit être compris entre 1% et 95%.' };
        }
        nextPercent = Math.round(parsed);
      }
    }

    const nextKind: PromoCampaignKind =
      raw.kind === 'flash_sale' || raw.kind === 'campaign' ? raw.kind : curr.kind;

    const nextPromoCode =
      raw.promoCode !== undefined
        ? String(raw.promoCode).trim().toUpperCase().slice(0, 24) || undefined
        : curr.promoCode;

    const updated: PromoCampaign = {
      ...curr,
      title: nextTitle,
      kind: nextKind,
      promoCode: nextPromoCode,
      discountLabel:
        raw.discountLabel !== undefined
          ? String(raw.discountLabel).trim().slice(0, 80) || curr.discountLabel
          : curr.discountLabel,
      discountPercent: nextPercent,
      storeIds: nextStoreIds,
      channel: nextChannel,
      startDate: nextStart,
      endDate: nextEnd,
      active: raw.active !== undefined ? Boolean(raw.active) : curr.active,
      description:
        raw.description !== undefined ? String(raw.description).trim().slice(0, 400) || undefined : curr.description,
      updatedAt: new Date().toISOString(),
    };

    this.promoCampaigns[idx] = updated;
    this.addAudit({
      entityType: 'promotion',
      entityId: updated.id,
      action: 'update',
      actorId: actor.id,
      actorName: actor.name,
      storeId: updated.storeIds[0] ?? null,
      summary: `Mise à jour promotion "${updated.title}" (${updated.startDate} → ${updated.endDate}, ${updated.active ? 'active' : 'pause'})`,
    });
    this.save();
    return { ok: true, promotion: clone(updated) };
  }

  deletePromoCampaign(
    actor: PublicStaffUser,
    id: string,
  ): { ok: true } | { ok: false; status: number; error: string } {
    const idx = this.promoCampaigns.findIndex((p) => p.id === id);
    if (idx === -1) {
      return { ok: false, status: 404, error: 'Campagne ou vente flash introuvable.' };
    }
    const curr = this.promoCampaigns[idx];
    if (actor.role !== 'SUPERADMIN') {
      if (curr.storeIds.length === 0 || !curr.storeIds.every((sid) => canAccessStore(actor, sid))) {
        return { ok: false, status: 403, error: 'Vous ne pouvez supprimer que les promotions de vos boutiques.' };
      }
    }
    this.promoCampaigns.splice(idx, 1);
    this.addAudit({
      entityType: 'promotion',
      entityId: curr.id,
      action: 'delete',
      actorId: actor.id,
      actorName: actor.name,
      storeId: curr.storeIds[0] ?? null,
      summary: `Suppression promotion "${curr.title}"`,
    });
    this.save();
    return { ok: true };
  }
}

export const dbStore = new TechBoutiqueStore();
