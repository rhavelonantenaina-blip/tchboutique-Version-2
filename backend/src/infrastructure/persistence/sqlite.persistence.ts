import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type {
  AfterSalesCase,
  AuditLog,
  B2BRfqRequest,
  Category,
  ClientAccount,
  ClientNotification,
  ClientSessionRecord,
  ContentReport,
  Customer,
  DigitalLibraryEntry,
  DownloadLog,
  InventoryLocation,
  LoyaltyTransaction,
  Order,
  PaymentRecord,
  PosSession,
  PaymentDestination,
  Product,
  ProductMedia,
  ProductOffer,
  ProductPriceHistory,
  ProductPublication,
  ProductQuestion,
  ProductReview,
  ProductVariant,
  PromoCampaign,
  QuoteRequest,
  ReturnRequest,
  StaffSessionRecord,
  StaffUser,
  StaffMessage,
  PushSubscription,
  MessengerConversation,
  MessengerMessage,
  MessengerNotification,
  LifecycleBlock,
  LifecycleRequest,
  StockLot,
  StockMovement,
  StockRecord,
  StockReservation,
  Store,
  SubscriptionRecord,
  SubscriptionOrder,
  SaaSInvoice,
  SaaSPayment,
  CreditNote,
  Promotion,
  OutboxEvent,
  SaaSBillingEventInbox,
  AccessDelegation,
  MediaAsset,
  PaymentRequest,
  CheckoutGroup,
  PaymentAttempt,
  DigitalAsset,
  DigitalEntitlement,
  LearningProgress,
  Delivery,
  SupplierProduct,
  SupportTicket,
} from '../../../../shared/types.ts';

export interface PersistedStoreState {
  catalogVersion: string;
  settings: { hideOutOfStock: boolean };
  stores: Store[];
  categories: Category[];
  products: Product[];
  variants: ProductVariant[];
  stock: StockRecord[];
  offers: ProductOffer[];
  stockMovements: StockMovement[];
  stockReservations: StockReservation[];
  customers: Customer[];
  orders: Order[];
  payments: PaymentRecord[];
  posSessions: PosSession[];
  paymentDestinations: PaymentDestination[];
  staffUsers: StaffUser[];
  staffSessions: StaffSessionRecord[];
  subscriptions: SubscriptionRecord[];
  subscriptionOrders?: SubscriptionOrder[];
  saasInvoices?: SaaSInvoice[];
  saasPayments?: SaaSPayment[];
  creditNotes?: CreditNote[];
  promotions?: Promotion[];
  outboxEvents?: OutboxEvent[];
  billingInbox?: SaaSBillingEventInbox[];
  accessDelegations?: AccessDelegation[];
  mediaAssets?: (MediaAsset & { contentBase64: string })[];
  paymentRequests?: PaymentRequest[];
  checkoutGroups?: CheckoutGroup[];
  paymentAttempts?: PaymentAttempt[];
  digitalAssets?: DigitalAsset[];
  digitalEntitlements?: DigitalEntitlement[];
  learningProgress?: LearningProgress[];
  deliveries?: Delivery[];
  auditLogs: AuditLog[];
  clientAccounts: ClientAccount[];
  clientSessions: ClientSessionRecord[];
  reviews: ProductReview[];
  questions: ProductQuestion[];
  supportTickets: SupportTicket[];
  returnRequests: ReturnRequest[];
  afterSalesCases: AfterSalesCase[];
  contentReports: ContentReport[];
  quoteRequests: QuoteRequest[];
  b2bRfqs: B2BRfqRequest[];
  searchEvents: { query: string; resultsCount: number; createdAt: string }[];
  notifications: ClientNotification[];
  downloadLogs: DownloadLog[];
  loyaltyTransactions: LoyaltyTransaction[];
  digitalProgress: [
    string,
    { completedModuleIds: string[]; lastVideoModuleId?: string; lastPlaybackSeconds?: number },
  ][];
  trackingPollCounts: [string, number][];
  promoCampaigns: PromoCampaign[];
  staffMessages: StaffMessage[];
  pushSubscriptions: PushSubscription[];
  messengerConversations?: MessengerConversation[];
  messengerMessages?: MessengerMessage[];
  messengerNotifications?: MessengerNotification[];
  lifecycleBlocks?: LifecycleBlock[];
  lifecycleRequests?: LifecycleRequest[];
  productMedia: ProductMedia[];
  supplierProducts: SupplierProduct[];
  inventoryLocations: InventoryLocation[];
  stockLots: StockLot[];
  priceHistory: ProductPriceHistory[];
  publications: ProductPublication[];
}

export function resolveDefaultDbPath(): string {
  if (process.env.DB_PATH && process.env.DB_PATH.trim()) {
    return process.env.DB_PATH.trim();
  }
  const isTestRun =
    process.env.NODE_ENV === 'test' ||
    Boolean(process.env.NODE_TEST_CONTEXT) ||
    process.argv.some((arg) => arg === '--test' || arg.endsWith('.test.ts')) ||
    process.execArgv.some((arg) => arg === '--test');
  if (isTestRun) {
    return ':memory:';
  }
  if (process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return '/tmp/techboutique.sqlite';
  }
  return path.resolve(process.cwd(), 'data', 'techboutique.sqlite');
}

export class SqlitePersistence {
  readonly dbPath: string;
  readonly isMemory: boolean;
  private db: DatabaseSync;

  constructor(customPath?: string) {
    this.dbPath = customPath ?? resolveDefaultDbPath();
    this.isMemory = this.dbPath === ':memory:';
    if (!this.isMemory) {
      const dir = path.dirname(this.dbPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
    }
    this.db = new DatabaseSync(this.dbPath);
    this.migrate();
  }

  private migrate(): void {
    if (!this.isMemory) {
      this.db.exec('PRAGMA journal_mode = WAL;');
      this.db.exec('PRAGMA synchronous = NORMAL;');
    }
    this.db.exec('PRAGMA foreign_keys = ON;');

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS app_meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS stores (
        id TEXT PRIMARY KEY,
        slug TEXT NOT NULL,
        status TEXT NOT NULL,
        data TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS categories (
        id TEXT PRIMARY KEY,
        slug TEXT NOT NULL,
        parent_id TEXT,
        data TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS products (
        id TEXT PRIMARY KEY,
        store_id TEXT NOT NULL,
        category_id TEXT NOT NULL,
        sku TEXT NOT NULL,
        status TEXT NOT NULL,
        data TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS variants (
        id TEXT PRIMARY KEY,
        product_id TEXT NOT NULL,
        store_id TEXT NOT NULL,
        sku TEXT NOT NULL,
        data TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS stock (
        id TEXT PRIMARY KEY,
        variant_id TEXT NOT NULL,
        product_id TEXT NOT NULL,
        store_id TEXT NOT NULL,
        available INTEGER NOT NULL,
        reserved INTEGER NOT NULL,
        data TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS offers (
        id TEXT PRIMARY KEY,
        product_id TEXT NOT NULL,
        store_id TEXT NOT NULL,
        data TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS stock_movements (
        id TEXT PRIMARY KEY,
        store_id TEXT NOT NULL,
        created_at TEXT NOT NULL,
        data TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS stock_reservations (
        id TEXT PRIMARY KEY,
        cart_session_key TEXT NOT NULL,
        variant_id TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        data TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS customers (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL,
        phone TEXT NOT NULL,
        status TEXT NOT NULL,
        data TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS staff_users (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        role TEXT NOT NULL,
        active INTEGER NOT NULL,
        data TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS staff_sessions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        revoked_at TEXT,
        data TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS client_accounts (
        id TEXT PRIMARY KEY,
        customer_id TEXT NOT NULL,
        email TEXT NOT NULL,
        phone TEXT NOT NULL,
        data TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS client_sessions (
        id TEXT PRIMARY KEY,
        client_id TEXT NOT NULL,
        revoked_at TEXT,
        data TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS orders (
        id TEXT PRIMARY KEY,
        order_number TEXT NOT NULL UNIQUE,
        idempotency_key TEXT NOT NULL UNIQUE,
        customer_id TEXT NOT NULL,
        status TEXT NOT NULL,
        payment_status TEXT NOT NULL,
        created_at TEXT NOT NULL,
        data TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS payments (
        id TEXT PRIMARY KEY,
        order_id TEXT NOT NULL,
        idempotency_key TEXT NOT NULL UNIQUE,
        created_at TEXT NOT NULL,
        data TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS pos_sessions (
        id TEXT PRIMARY KEY,
        store_id TEXT NOT NULL,
        status TEXT NOT NULL,
        data TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS payment_destinations (
        id TEXT PRIMARY KEY,
        store_id TEXT NOT NULL,
        method TEXT NOT NULL,
        active INTEGER NOT NULL,
        data TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS subscriptions (
        id TEXT PRIMARY KEY,
        store_id TEXT NOT NULL,
        status TEXT NOT NULL,
        data TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS audit_logs (
        id TEXT PRIMARY KEY,
        entity_type TEXT NOT NULL,
        actor_id TEXT NOT NULL,
        created_at TEXT NOT NULL,
        data TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS reviews (
        id TEXT PRIMARY KEY,
        product_id TEXT NOT NULL,
        customer_id TEXT NOT NULL,
        data TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS questions (
        id TEXT PRIMARY KEY,
        product_id TEXT NOT NULL,
        store_id TEXT NOT NULL,
        data TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS support_tickets (
        id TEXT PRIMARY KEY,
        client_id TEXT,
        status TEXT NOT NULL,
        data TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS return_requests (
        id TEXT PRIMARY KEY,
        order_id TEXT NOT NULL,
        client_id TEXT,
        data TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS after_sales_cases (
        id TEXT PRIMARY KEY,
        order_id TEXT NOT NULL,
        client_id TEXT,
        data TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS content_reports (
        id TEXT PRIMARY KEY,
        target_type TEXT NOT NULL,
        target_id TEXT NOT NULL,
        data TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS quote_requests (
        id TEXT PRIMARY KEY,
        client_id TEXT,
        data TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS b2b_rfqs (
        id TEXT PRIMARY KEY,
        rfq_number TEXT NOT NULL,
        client_id TEXT,
        status TEXT NOT NULL,
        data TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS search_events (
        seq INTEGER PRIMARY KEY AUTOINCREMENT,
        query TEXT NOT NULL,
        results_count INTEGER NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS notifications (
        id TEXT PRIMARY KEY,
        client_id TEXT NOT NULL,
        read INTEGER NOT NULL,
        data TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS download_logs (
        id TEXT PRIMARY KEY,
        client_id TEXT NOT NULL,
        product_id TEXT NOT NULL,
        data TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS digital_progress (
        key TEXT PRIMARY KEY,
        data TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS tracking_state (
        order_id TEXT PRIMARY KEY,
        poll_count INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS loyalty_transactions (
        id TEXT PRIMARY KEY,
        client_id TEXT NOT NULL,
        order_id TEXT,
        created_at TEXT NOT NULL,
        data TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS promo_campaigns (
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL,
        start_date TEXT NOT NULL,
        end_date TEXT NOT NULL,
        active INTEGER NOT NULL,
        data TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS staff_messages (
        id TEXT PRIMARY KEY,
        sender_id TEXT NOT NULL,
        recipient_id TEXT NOT NULL,
        created_at TEXT NOT NULL,
        data TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS push_subscriptions (
        id TEXT PRIMARY KEY,
        data TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS messenger_conversations (
        id TEXT PRIMARY KEY,
        data TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS messenger_messages (
        id TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL,
        data TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS messenger_notifications (
        id TEXT PRIMARY KEY,
        data TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS product_media (
        id TEXT PRIMARY KEY,
        product_id TEXT NOT NULL,
        data TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS supplier_products (
        id TEXT PRIMARY KEY,
        product_id TEXT NOT NULL,
        data TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS inventory_locations (
        id TEXT PRIMARY KEY,
        store_id TEXT NOT NULL,
        data TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS stock_lots (
        id TEXT PRIMARY KEY,
        product_id TEXT NOT NULL,
        data TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS product_price_history (
        id TEXT PRIMARY KEY,
        product_id TEXT NOT NULL,
        data TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS product_publications (
        id TEXT PRIMARY KEY,
        product_id TEXT NOT NULL,
        data TEXT NOT NULL
      );
    `);
  }

  getOrCreateSessionSecret(): string {
    const row = this.db
      .prepare('SELECT value FROM app_meta WHERE key = ?')
      .get('session_secret') as { value: string } | undefined;
    if (row && row.value.length >= 32) {
      return row.value;
    }
    const secret = crypto.randomBytes(48).toString('hex');
    this.db
      .prepare('INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)')
      .run('session_secret', secret);
    return secret;
  }

  isInitialized(): boolean {
    const row = this.db
      .prepare('SELECT value FROM app_meta WHERE key = ?')
      .get('initialized_v1') as { value: string } | undefined;
    return row?.value === '1';
  }

  private readAllJson<T>(table: string, orderClause = ''): T[] {
    const rows = this.db.prepare(`SELECT data FROM ${table} ${orderClause}`).all() as { data: string }[];
    return rows.map((r) => JSON.parse(r.data) as T);
  }

  loadState(): PersistedStoreState | null {
    if (!this.isInitialized()) return null;

    const metaVersion = this.db
      .prepare('SELECT value FROM app_meta WHERE key = ?')
      .get('catalog_version') as { value: string } | undefined;
    const metaSettings = this.db
      .prepare('SELECT value FROM app_meta WHERE key = ?')
      .get('settings_json') as { value: string } | undefined;

    const searchRows = this.db
      .prepare('SELECT query, results_count, created_at FROM search_events ORDER BY seq ASC')
      .all() as { query: string; results_count: number; created_at: string }[];

    const progressRows = this.db
      .prepare('SELECT key, data FROM digital_progress')
      .all() as { key: string; data: string }[];

    const trackingRows = this.db
      .prepare('SELECT order_id, poll_count FROM tracking_state')
      .all() as { order_id: string; poll_count: number }[];

    return {
      catalogVersion: metaVersion?.value || 'v1-sqlite',
      settings: metaSettings ? (JSON.parse(metaSettings.value) as { hideOutOfStock: boolean }) : { hideOutOfStock: false },
      stores: this.readAllJson<Store>('stores'),
      categories: this.readAllJson<Category>('categories'),
      products: this.readAllJson<Product>('products'),
      variants: this.readAllJson<ProductVariant>('variants'),
      stock: this.readAllJson<StockRecord>('stock'),
      offers: this.readAllJson<ProductOffer>('offers'),
      stockMovements: this.readAllJson<StockMovement>('stock_movements'),
      stockReservations: this.readAllJson<StockReservation>('stock_reservations'),
      customers: this.readAllJson<Customer>('customers'),
      staffUsers: this.readAllJson<StaffUser>('staff_users'),
      staffSessions: this.readAllJson<StaffSessionRecord>('staff_sessions'),
      clientAccounts: this.readAllJson<ClientAccount>('client_accounts'),
      clientSessions: this.readAllJson<ClientSessionRecord>('client_sessions'),
      orders: this.readAllJson<Order>('orders'),
      payments: this.readAllJson<PaymentRecord>('payments'),
      posSessions: this.readAllJson<PosSession>('pos_sessions'),
      paymentDestinations: this.readAllJson<PaymentDestination>('payment_destinations'),
      subscriptions: this.readAllJson<SubscriptionRecord>('subscriptions'),
      auditLogs: this.readAllJson<AuditLog>('audit_logs'),
      reviews: this.readAllJson<ProductReview>('reviews'),
      questions: this.readAllJson<ProductQuestion>('questions'),
      supportTickets: this.readAllJson<SupportTicket>('support_tickets'),
      returnRequests: this.readAllJson<ReturnRequest>('return_requests'),
      afterSalesCases: this.readAllJson<AfterSalesCase>('after_sales_cases'),
      contentReports: this.readAllJson<ContentReport>('content_reports'),
      quoteRequests: this.readAllJson<QuoteRequest>('quote_requests'),
      b2bRfqs: this.readAllJson<B2BRfqRequest>('b2b_rfqs'),
      searchEvents: searchRows.map((r) => ({
        query: r.query,
        resultsCount: r.results_count,
        createdAt: r.created_at,
      })),
      notifications: this.readAllJson<ClientNotification>('notifications'),
      downloadLogs: this.readAllJson<DownloadLog>('download_logs'),
      loyaltyTransactions: this.readAllJson<LoyaltyTransaction>('loyalty_transactions'),
      digitalProgress: progressRows.map((r) => [
        r.key,
        JSON.parse(r.data) as {
          completedModuleIds: string[];
          lastVideoModuleId?: string;
          lastPlaybackSeconds?: number;
        },
      ]),
      trackingPollCounts: trackingRows.map((r) => [r.order_id, r.poll_count]),
      promoCampaigns: this.readAllJson<PromoCampaign>('promo_campaigns'),
      staffMessages: this.readAllJson<StaffMessage>('staff_messages'),
      pushSubscriptions: this.readAllJson<PushSubscription>('push_subscriptions'),
      messengerConversations: this.readAllJson<MessengerConversation>('messenger_conversations'),
      messengerMessages: this.readAllJson<MessengerMessage>('messenger_messages'),
      messengerNotifications: this.readAllJson<MessengerNotification>('messenger_notifications'),
      productMedia: this.readAllJson<ProductMedia>('product_media'),
      supplierProducts: this.readAllJson<SupplierProduct>('supplier_products'),
      inventoryLocations: this.readAllJson<InventoryLocation>('inventory_locations'),
      stockLots: this.readAllJson<StockLot>('stock_lots'),
      priceHistory: this.readAllJson<ProductPriceHistory>('product_price_history'),
      publications: this.readAllJson<ProductPublication>('product_publications'),
    };
  }

  saveState(state: PersistedStoreState): void {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const tables = [
        'stores',
        'categories',
        'products',
        'variants',
        'stock',
        'offers',
        'stock_movements',
        'stock_reservations',
        'customers',
        'staff_users',
        'staff_sessions',
        'client_accounts',
        'client_sessions',
        'orders',
        'payments',
        'pos_sessions',
        'payment_destinations',
        'subscriptions',
        'reviews',
        'questions',
        'support_tickets',
        'return_requests',
        'after_sales_cases',
        'content_reports',
        'quote_requests',
        'b2b_rfqs',
        'search_events',
        'notifications',
        'download_logs',
        'loyalty_transactions',
        'promo_campaigns',
        'staff_messages',
        'push_subscriptions',
        'messenger_conversations',
        'messenger_messages',
        'messenger_notifications',
        'digital_progress',
        'tracking_state',
        'audit_logs',
        'product_media',
        'supplier_products',
        'inventory_locations',
        'stock_lots',
        'product_price_history',
        'product_publications',
      ];
      for (const tbl of tables) {
        this.db.exec(`DELETE FROM ${tbl}`);
      }

      const metaStmt = this.db.prepare('INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)');
      metaStmt.run('catalog_version', state.catalogVersion);
      metaStmt.run('settings_json', JSON.stringify(state.settings));
      metaStmt.run('initialized_v1', '1');

      const storeStmt = this.db.prepare('INSERT INTO stores (id, slug, status, data) VALUES (?, ?, ?, ?)');
      for (const s of state.stores) {
        storeStmt.run(s.id, s.slug, s.status, JSON.stringify(s));
      }

      const catStmt = this.db.prepare('INSERT INTO categories (id, slug, parent_id, data) VALUES (?, ?, ?, ?)');
      for (const c of state.categories) {
        catStmt.run(c.id, c.slug, c.parentId ?? null, JSON.stringify(c));
      }

      const prodStmt = this.db.prepare(
        'INSERT INTO products (id, store_id, category_id, sku, status, data) VALUES (?, ?, ?, ?, ?, ?)',
      );
      for (const p of state.products) {
        prodStmt.run(p.id, p.storeId, p.categoryId, p.sku, p.status, JSON.stringify(p));
      }

      const varStmt = this.db.prepare(
        'INSERT INTO variants (id, product_id, store_id, sku, data) VALUES (?, ?, ?, ?, ?)',
      );
      for (const v of state.variants) {
        varStmt.run(v.id, v.productId, v.storeId, v.sku, JSON.stringify(v));
      }

      const stkStmt = this.db.prepare(
        'INSERT INTO stock (id, variant_id, product_id, store_id, available, reserved, data) VALUES (?, ?, ?, ?, ?, ?, ?)',
      );
      for (const st of state.stock) {
        stkStmt.run(st.id, st.variantId, st.productId, st.storeId, st.available, st.reserved, JSON.stringify(st));
      }

      const offerStmt = this.db.prepare(
        'INSERT INTO offers (id, product_id, store_id, data) VALUES (?, ?, ?, ?)',
      );
      for (const o of state.offers) {
        offerStmt.run(o.id, o.productId, o.storeId, JSON.stringify(o));
      }

      const movStmt = this.db.prepare(
        'INSERT INTO stock_movements (id, store_id, created_at, data) VALUES (?, ?, ?, ?)',
      );
      for (const m of state.stockMovements) {
        movStmt.run(m.id, m.storeId, m.createdAt, JSON.stringify(m));
      }

      const resStmt = this.db.prepare(
        'INSERT INTO stock_reservations (id, cart_session_key, variant_id, expires_at, data) VALUES (?, ?, ?, ?, ?)',
      );
      for (const r of state.stockReservations) {
        resStmt.run(r.id, r.cartSessionKey, r.variantId, r.expiresAt, JSON.stringify(r));
      }

      const custStmt = this.db.prepare(
        'INSERT INTO customers (id, email, phone, status, data) VALUES (?, ?, ?, ?, ?)',
      );
      for (const cu of state.customers) {
        custStmt.run(cu.id, cu.email, cu.phone, cu.status, JSON.stringify(cu));
      }

      const suStmt = this.db.prepare(
        'INSERT INTO staff_users (id, email, role, active, data) VALUES (?, ?, ?, ?, ?)',
      );
      for (const u of state.staffUsers) {
        suStmt.run(u.id, u.email, u.role, u.active ? 1 : 0, JSON.stringify(u));
      }

      const ssStmt = this.db.prepare(
        'INSERT INTO staff_sessions (id, user_id, revoked_at, data) VALUES (?, ?, ?, ?)',
      );
      for (const ss of state.staffSessions) {
        ssStmt.run(ss.id, ss.userId, ss.revokedAt ?? null, JSON.stringify(ss));
      }

      const caStmt = this.db.prepare(
        'INSERT INTO client_accounts (id, customer_id, email, phone, data) VALUES (?, ?, ?, ?, ?)',
      );
      for (const ca of state.clientAccounts) {
        caStmt.run(ca.id, ca.customerId, ca.email, ca.phone, JSON.stringify(ca));
      }

      const csStmt = this.db.prepare(
        'INSERT INTO client_sessions (id, client_id, revoked_at, data) VALUES (?, ?, ?, ?)',
      );
      for (const cs of state.clientSessions) {
        csStmt.run(cs.id, cs.clientId, cs.revokedAt ?? null, JSON.stringify(cs));
      }

      const ordStmt = this.db.prepare(
        'INSERT INTO orders (id, order_number, idempotency_key, customer_id, status, payment_status, created_at, data) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      );
      for (const o of state.orders) {
        ordStmt.run(
          o.id,
          o.orderNumber,
          o.idempotencyKey,
          o.customerId,
          o.status,
          o.paymentStatus,
          o.createdAt,
          JSON.stringify(o),
        );
      }

      const payStmt = this.db.prepare(
        'INSERT INTO payments (id, order_id, idempotency_key, created_at, data) VALUES (?, ?, ?, ?, ?)',
      );
      for (const p of state.payments) {
        payStmt.run(p.id, p.orderId, p.idempotencyKey, p.createdAt, JSON.stringify(p));
      }

      const posStmt = this.db.prepare(
        'INSERT INTO pos_sessions (id, store_id, status, data) VALUES (?, ?, ?, ?)',
      );
      for (const ps of state.posSessions) {
        posStmt.run(ps.id, ps.storeId, ps.status, JSON.stringify(ps));
      }

      const payDestStmt = this.db.prepare(
        'INSERT INTO payment_destinations (id, store_id, method, active, data) VALUES (?, ?, ?, ?, ?)',
      );
      for (const pd of state.paymentDestinations) {
        payDestStmt.run(pd.id, pd.storeId, pd.method, pd.active ? 1 : 0, JSON.stringify(pd));
      }

      const subStmt = this.db.prepare(
        'INSERT INTO subscriptions (id, store_id, status, data) VALUES (?, ?, ?, ?)',
      );
      for (const sub of state.subscriptions) {
        subStmt.run(sub.id, sub.storeId, sub.status, JSON.stringify(sub));
      }

      const audStmt = this.db.prepare(
        'INSERT INTO audit_logs (id, entity_type, actor_id, created_at, data) VALUES (?, ?, ?, ?, ?)',
      );
      for (const al of state.auditLogs) {
        audStmt.run(al.id, al.entityType, al.actorId, al.createdAt, JSON.stringify(al));
      }

      const revStmt = this.db.prepare(
        'INSERT INTO reviews (id, product_id, customer_id, data) VALUES (?, ?, ?, ?)',
      );
      for (const rv of state.reviews) {
        revStmt.run(rv.id, rv.productId, rv.customerId, JSON.stringify(rv));
      }

      const qaStmt = this.db.prepare(
        'INSERT INTO questions (id, product_id, store_id, data) VALUES (?, ?, ?, ?)',
      );
      for (const qa of state.questions) {
        qaStmt.run(qa.id, qa.productId, qa.storeId, JSON.stringify(qa));
      }

      const tktStmt = this.db.prepare(
        'INSERT INTO support_tickets (id, client_id, status, data) VALUES (?, ?, ?, ?)',
      );
      for (const tk of state.supportTickets) {
        tktStmt.run(tk.id, tk.clientId ?? null, tk.status, JSON.stringify(tk));
      }

      const retStmt = this.db.prepare(
        'INSERT INTO return_requests (id, order_id, client_id, data) VALUES (?, ?, ?, ?)',
      );
      for (const rr of state.returnRequests) {
        retStmt.run(rr.id, rr.orderId, rr.clientId ?? null, JSON.stringify(rr));
      }

      const ascStmt = this.db.prepare(
        'INSERT INTO after_sales_cases (id, order_id, client_id, data) VALUES (?, ?, ?, ?)',
      );
      for (const ac of state.afterSalesCases) {
        ascStmt.run(ac.id, ac.orderId, ac.clientId ?? null, JSON.stringify(ac));
      }

      const repStmt = this.db.prepare(
        'INSERT INTO content_reports (id, target_type, target_id, data) VALUES (?, ?, ?, ?)',
      );
      for (const rp of state.contentReports) {
        repStmt.run(rp.id, rp.targetType, rp.targetId, JSON.stringify(rp));
      }

      const qrStmt = this.db.prepare('INSERT INTO quote_requests (id, client_id, data) VALUES (?, ?, ?)');
      for (const qr of state.quoteRequests) {
        qrStmt.run(qr.id, qr.clientId ?? null, JSON.stringify(qr));
      }

      const rfqStmt = this.db.prepare(
        'INSERT INTO b2b_rfqs (id, rfq_number, client_id, status, data) VALUES (?, ?, ?, ?, ?)',
      );
      for (const rfq of state.b2bRfqs) {
        rfqStmt.run(rfq.id, rfq.rfqNumber, rfq.clientId ?? null, rfq.status, JSON.stringify(rfq));
      }

      const seStmt = this.db.prepare(
        'INSERT INTO search_events (query, results_count, created_at) VALUES (?, ?, ?)',
      );
      for (const se of state.searchEvents) {
        seStmt.run(se.query, se.resultsCount, se.createdAt);
      }

      const notifStmt = this.db.prepare(
        'INSERT INTO notifications (id, client_id, read, data) VALUES (?, ?, ?, ?)',
      );
      for (const nf of state.notifications) {
        notifStmt.run(nf.id, nf.clientId, nf.read ? 1 : 0, JSON.stringify(nf));
      }

      const dlStmt = this.db.prepare(
        'INSERT INTO download_logs (id, client_id, product_id, data) VALUES (?, ?, ?, ?)',
      );
      for (const dl of state.downloadLogs) {
        dlStmt.run(dl.id, dl.clientId, dl.productId, JSON.stringify(dl));
      }

      const dpStmt = this.db.prepare('INSERT INTO digital_progress (key, data) VALUES (?, ?)');
      for (const [k, v] of state.digitalProgress) {
        dpStmt.run(k, JSON.stringify(v));
      }

      const trStmt = this.db.prepare('INSERT INTO tracking_state (order_id, poll_count) VALUES (?, ?)');
      for (const [orderId, pollCount] of state.trackingPollCounts) {
        trStmt.run(orderId, pollCount);
      }

      const ltStmt = this.db.prepare(
        'INSERT INTO loyalty_transactions (id, client_id, order_id, created_at, data) VALUES (?, ?, ?, ?, ?)',
      );
      for (const lt of state.loyaltyTransactions) {
        ltStmt.run(lt.id, lt.clientId, lt.orderId ?? null, lt.createdAt, JSON.stringify(lt));
      }

      const promoStmt = this.db.prepare(
        'INSERT INTO promo_campaigns (id, kind, start_date, end_date, active, data) VALUES (?, ?, ?, ?, ?, ?)',
      );
      for (const pr of state.promoCampaigns) {
        promoStmt.run(pr.id, pr.kind, pr.startDate, pr.endDate, pr.active ? 1 : 0, JSON.stringify(pr));
      }

      const smStmt = this.db.prepare(
        'INSERT INTO staff_messages (id, sender_id, recipient_id, created_at, data) VALUES (?, ?, ?, ?, ?)',
      );
      for (const sm of state.staffMessages ?? []) {
        smStmt.run(sm.id, sm.senderId, sm.recipientId, sm.createdAt, JSON.stringify(sm));
      }

      const psStmt = this.db.prepare(
        'INSERT INTO push_subscriptions (id, data) VALUES (?, ?)',
      );
      for (const ps of state.pushSubscriptions ?? []) {
        psStmt.run(ps.id, JSON.stringify(ps));
      }

      const mcStmt = this.db.prepare('INSERT INTO messenger_conversations (id, data) VALUES (?, ?)');
      for (const mc of state.messengerConversations ?? []) {
        mcStmt.run(mc.id, JSON.stringify(mc));
      }

      const mmStmt = this.db.prepare(
        'INSERT INTO messenger_messages (id, conversation_id, data) VALUES (?, ?, ?)',
      );
      for (const mm of state.messengerMessages ?? []) {
        mmStmt.run(mm.id, mm.conversationId, JSON.stringify(mm));
      }

      const mnStmt = this.db.prepare('INSERT INTO messenger_notifications (id, data) VALUES (?, ?)');
      for (const mn of state.messengerNotifications ?? []) {
        mnStmt.run(mn.id, JSON.stringify(mn));
      }

      const pmStmt = this.db.prepare('INSERT INTO product_media (id, product_id, data) VALUES (?, ?, ?)');
      for (const pm of state.productMedia ?? []) {
        pmStmt.run(pm.id, pm.productId, JSON.stringify(pm));
      }

      const spStmt = this.db.prepare('INSERT INTO supplier_products (id, product_id, data) VALUES (?, ?, ?)');
      for (const sp of state.supplierProducts ?? []) {
        spStmt.run(sp.id, sp.productId, JSON.stringify(sp));
      }

      const ilStmt = this.db.prepare('INSERT INTO inventory_locations (id, store_id, data) VALUES (?, ?, ?)');
      for (const il of state.inventoryLocations ?? []) {
        ilStmt.run(il.id, il.storeId, JSON.stringify(il));
      }

      const slStmt = this.db.prepare('INSERT INTO stock_lots (id, product_id, data) VALUES (?, ?, ?)');
      for (const sl of state.stockLots ?? []) {
        slStmt.run(sl.id, sl.productId, JSON.stringify(sl));
      }

      const phStmt = this.db.prepare('INSERT INTO product_price_history (id, product_id, data) VALUES (?, ?, ?)');
      for (const ph of state.priceHistory ?? []) {
        phStmt.run(ph.id, ph.productId, JSON.stringify(ph));
      }

      const pubStmt = this.db.prepare('INSERT INTO product_publications (id, product_id, data) VALUES (?, ?, ?)');
      for (const pub of state.publications ?? []) {
        pubStmt.run(pub.id, pub.productId, JSON.stringify(pub));
      }

      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  close(): void {
    this.db.close();
  }
}
