import crypto from 'node:crypto';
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
  StockLot,
  StockMovement,
  StockRecord,
  StockReservation,
  Store,
  SubscriptionRecord,
  SupplierProduct,
  SupportTicket,
} from '../../../../shared/types.ts';
import type { PersistedStoreState } from './sqlite.persistence.ts';
import { PostgresDatabase } from './postgres.database.ts';

/**
 * PostgreSQL persistence mirroring the SqlitePersistence contract.
 * Each entity family is stored as one JSONB document row per record,
 * so loadState/saveState are identical in shape to the SQLite variant and
 * TechBoutiqueStore needs no changes. Full ACID via BEGIN/COMMIT/ROLLBACK.
 */
export class PostgresPersistence {
  readonly db: PostgresDatabase;
  readonly isMemory: boolean;

  constructor(readonly dbPath?: string) {
    this.db = new PostgresDatabase(dbPath);
    this.isMemory = false;
  }

  async initialize(): Promise<void> {
    await this.db.connect();
    await this.migrate();
  }

  private async migrate(): Promise<void> {
    await this.db.raw(`
      CREATE TABLE IF NOT EXISTS tb_app_meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tb_stores (
        id TEXT PRIMARY KEY, slug TEXT NOT NULL, status TEXT NOT NULL, data JSONB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tb_categories (
        id TEXT PRIMARY KEY, slug TEXT NOT NULL, parent_id TEXT, data JSONB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tb_products (
        id TEXT PRIMARY KEY, store_id TEXT NOT NULL, category_id TEXT NOT NULL, sku TEXT NOT NULL, status TEXT NOT NULL, data JSONB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tb_variants (
        id TEXT PRIMARY KEY, product_id TEXT NOT NULL, store_id TEXT NOT NULL, sku TEXT NOT NULL, data JSONB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tb_stock (
        id TEXT PRIMARY KEY, variant_id TEXT NOT NULL, product_id TEXT NOT NULL, store_id TEXT NOT NULL, available INTEGER NOT NULL, reserved INTEGER NOT NULL, data JSONB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tb_offers (
        id TEXT PRIMARY KEY, product_id TEXT NOT NULL, store_id TEXT NOT NULL, data JSONB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tb_stock_movements (
        id TEXT PRIMARY KEY, store_id TEXT NOT NULL, created_at TEXT NOT NULL, data JSONB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tb_stock_reservations (
        id TEXT PRIMARY KEY, cart_session_key TEXT NOT NULL, variant_id TEXT NOT NULL, expires_at TEXT NOT NULL, data JSONB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tb_customers (
        id TEXT PRIMARY KEY, email TEXT NOT NULL, phone TEXT NOT NULL, status TEXT NOT NULL, data JSONB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tb_staff_users (
        id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, role TEXT NOT NULL, active INTEGER NOT NULL, data JSONB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tb_staff_sessions (
        id TEXT PRIMARY KEY, user_id TEXT NOT NULL, revoked_at TEXT, data JSONB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tb_client_accounts (
        id TEXT PRIMARY KEY, customer_id TEXT NOT NULL, email TEXT NOT NULL, phone TEXT NOT NULL, data JSONB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tb_client_sessions (
        id TEXT PRIMARY KEY, client_id TEXT NOT NULL, revoked_at TEXT, data JSONB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tb_orders (
        id TEXT PRIMARY KEY, order_number TEXT NOT NULL UNIQUE, idempotency_key TEXT NOT NULL UNIQUE, customer_id TEXT NOT NULL, status TEXT NOT NULL, payment_status TEXT NOT NULL, created_at TEXT NOT NULL, data JSONB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tb_payments (
        id TEXT PRIMARY KEY, order_id TEXT NOT NULL, idempotency_key TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL, data JSONB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tb_pos_sessions (
        id TEXT PRIMARY KEY, store_id TEXT NOT NULL, status TEXT NOT NULL, data JSONB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tb_payment_destinations (
        id TEXT PRIMARY KEY, store_id TEXT NOT NULL, method TEXT NOT NULL, active INTEGER NOT NULL, data JSONB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tb_subscriptions (
        id TEXT PRIMARY KEY, store_id TEXT NOT NULL, status TEXT NOT NULL, data JSONB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tb_audit_logs (
        id TEXT PRIMARY KEY, entity_type TEXT NOT NULL, actor_id TEXT NOT NULL, created_at TEXT NOT NULL, data JSONB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tb_reviews (
        id TEXT PRIMARY KEY, product_id TEXT NOT NULL, customer_id TEXT NOT NULL, data JSONB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tb_questions (
        id TEXT PRIMARY KEY, product_id TEXT NOT NULL, store_id TEXT NOT NULL, data JSONB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tb_support_tickets (
        id TEXT PRIMARY KEY, client_id TEXT, status TEXT NOT NULL, data JSONB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tb_return_requests (
        id TEXT PRIMARY KEY, order_id TEXT NOT NULL, client_id TEXT, data JSONB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tb_after_sales_cases (
        id TEXT PRIMARY KEY, order_id TEXT NOT NULL, client_id TEXT, data JSONB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tb_content_reports (
        id TEXT PRIMARY KEY, target_type TEXT NOT NULL, target_id TEXT NOT NULL, data JSONB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tb_quote_requests (
        id TEXT PRIMARY KEY, client_id TEXT, data JSONB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tb_b2b_rfqs (
        id TEXT PRIMARY KEY, rfq_number TEXT NOT NULL, client_id TEXT, status TEXT NOT NULL, data JSONB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tb_search_events (
        seq BIGSERIAL PRIMARY KEY, query TEXT NOT NULL, results_count INTEGER NOT NULL, created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tb_notifications (
        id TEXT PRIMARY KEY, client_id TEXT NOT NULL, read INTEGER NOT NULL, data JSONB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tb_download_logs (
        id TEXT PRIMARY KEY, client_id TEXT NOT NULL, product_id TEXT NOT NULL, data JSONB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tb_digital_progress (
        key TEXT PRIMARY KEY, data JSONB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tb_tracking_state (
        order_id TEXT PRIMARY KEY, poll_count INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tb_loyalty_transactions (
        id TEXT PRIMARY KEY, client_id TEXT NOT NULL, order_id TEXT, created_at TEXT NOT NULL, data JSONB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tb_promo_campaigns (
        id TEXT PRIMARY KEY, kind TEXT NOT NULL, start_date TEXT NOT NULL, end_date TEXT NOT NULL, active INTEGER NOT NULL, data JSONB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tb_staff_messages (
        id TEXT PRIMARY KEY, sender_id TEXT NOT NULL, recipient_id TEXT NOT NULL, created_at TEXT NOT NULL, data JSONB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tb_push_subscriptions (
        id TEXT PRIMARY KEY, data JSONB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tb_product_media (
        id TEXT PRIMARY KEY, product_id TEXT NOT NULL, data JSONB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tb_supplier_products (
        id TEXT PRIMARY KEY, product_id TEXT NOT NULL, data JSONB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tb_inventory_locations (
        id TEXT PRIMARY KEY, store_id TEXT NOT NULL, data JSONB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tb_stock_lots (
        id TEXT PRIMARY KEY, product_id TEXT NOT NULL, data JSONB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tb_product_price_history (
        id TEXT PRIMARY KEY, product_id TEXT NOT NULL, data JSONB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tb_product_publications (
        id TEXT PRIMARY KEY, product_id TEXT NOT NULL, data JSONB NOT NULL
      );
    `);
  }

  async getOrCreateSessionSecret(): Promise<string> {
    const row = (await this.db.rawOne(
      "SELECT value FROM tb_app_meta WHERE key = 'session_secret'",
    )) as { value: string } | undefined;
    if (row && row.value.length >= 32) return row.value;
    const secret = crypto.randomBytes(48).toString('hex');
    await this.db.raw(
      "INSERT INTO tb_app_meta (key, value) VALUES ('session_secret', $1) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value",
      [secret],
    );
    return secret;
  }

  async isInitialized(): Promise<boolean> {
    const row = (await this.db.rawOne(
      "SELECT value FROM tb_app_meta WHERE key = 'initialized_v1'",
    )) as { value: string } | undefined;
    return row?.value === '1';
  }

  async loadState(): Promise<PersistedStoreState | null> {
    if (!(await this.isInitialized())) return null;

    const rows = async <T>(table: string): Promise<T[]> => {
      const res = (await this.db.raw(
        `SELECT data FROM ${table}`,
      )) as { data: unknown }[];
      return res.map((r) => (typeof r.data === 'string' ? JSON.parse(r.data) : r.data) as T);
    };

    const metaVersion = (await this.db.rawOne(
      "SELECT value FROM tb_app_meta WHERE key = 'catalog_version'",
    )) as { value: string } | undefined;
    const metaSettings = (await this.db.rawOne(
      "SELECT value FROM tb_app_meta WHERE key = 'settings_json'",
    )) as { value: string } | undefined;

    const searchRows = (await this.db.raw(
      'SELECT query, results_count, created_at FROM tb_search_events ORDER BY seq ASC',
    )) as { query: string; results_count: number; created_at: string }[];

    const progressRows = (await this.db.raw(
      'SELECT key, data FROM tb_digital_progress',
    )) as { key: string; data: unknown }[];

    const trackingRows = (await this.db.raw(
      'SELECT order_id, poll_count FROM tb_tracking_state',
    )) as { order_id: string; poll_count: number }[];

    return {
      catalogVersion: metaVersion?.value || 'v1-postgres',
      settings: metaSettings
        ? (JSON.parse(metaSettings.value) as { hideOutOfStock: boolean })
        : { hideOutOfStock: false },
      stores: await rows<Store>('tb_stores'),
      categories: await rows<Category>('tb_categories'),
      products: await rows<Product>('tb_products'),
      variants: await rows<ProductVariant>('tb_variants'),
      stock: await rows<StockRecord>('tb_stock'),
      offers: await rows<ProductOffer>('tb_offers'),
      stockMovements: await rows<StockMovement>('tb_stock_movements'),
      stockReservations: await rows<StockReservation>('tb_stock_reservations'),
      customers: await rows<Customer>('tb_customers'),
      staffUsers: await rows<StaffUser>('tb_staff_users'),
      staffSessions: await rows<StaffSessionRecord>('tb_staff_sessions'),
      clientAccounts: await rows<ClientAccount>('tb_client_accounts'),
      clientSessions: await rows<ClientSessionRecord>('tb_client_sessions'),
      orders: await rows<Order>('tb_orders'),
      payments: await rows<PaymentRecord>('tb_payments'),
      posSessions: await rows<PosSession>('tb_pos_sessions'),
      paymentDestinations: await rows<PaymentDestination>('tb_payment_destinations'),
      subscriptions: await rows<SubscriptionRecord>('tb_subscriptions'),
      auditLogs: await rows<AuditLog>('tb_audit_logs'),
      reviews: await rows<ProductReview>('tb_reviews'),
      questions: await rows<ProductQuestion>('tb_questions'),
      supportTickets: await rows<SupportTicket>('tb_support_tickets'),
      returnRequests: await rows<ReturnRequest>('tb_return_requests'),
      afterSalesCases: await rows<AfterSalesCase>('tb_after_sales_cases'),
      contentReports: await rows<ContentReport>('tb_content_reports'),
      quoteRequests: await rows<QuoteRequest>('tb_quote_requests'),
      b2bRfqs: await rows<B2BRfqRequest>('tb_b2b_rfqs'),
      searchEvents: searchRows.map((r) => ({
        query: r.query,
        resultsCount: r.results_count,
        createdAt: r.created_at,
      })),
      notifications: await rows<ClientNotification>('tb_notifications'),
      downloadLogs: await rows<DownloadLog>('tb_download_logs'),
      loyaltyTransactions: await rows<LoyaltyTransaction>('tb_loyalty_transactions'),
      digitalProgress: progressRows.map((r) => [
        r.key,
        (typeof r.data === 'string'
          ? JSON.parse(r.data)
          : r.data) as {
          completedModuleIds: string[];
          lastVideoModuleId?: string;
          lastPlaybackSeconds?: number;
        },
      ]),
      trackingPollCounts: trackingRows.map((r) => [r.order_id, r.poll_count]),
      promoCampaigns: await rows<PromoCampaign>('tb_promo_campaigns'),
      staffMessages: await rows<StaffMessage>('tb_staff_messages'),
      pushSubscriptions: await rows<PushSubscription>('tb_push_subscriptions'),
      productMedia: await rows<ProductMedia>('tb_product_media'),
      supplierProducts: await rows<SupplierProduct>('tb_supplier_products'),
      inventoryLocations: await rows<InventoryLocation>('tb_inventory_locations'),
      stockLots: await rows<StockLot>('tb_stock_lots'),
      priceHistory: await rows<ProductPriceHistory>('tb_product_price_history'),
      publications: await rows<ProductPublication>('tb_product_publications'),
    };
  }

  async hasActiveStaffSession(userId: string, sessionId: string): Promise<boolean> {
    const row = await this.db.rawOne<{ id: string }>(
      'SELECT id FROM tb_staff_sessions WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL LIMIT 1',
      [sessionId, userId],
    );
    return row !== undefined;
  }

  async saveState(state: PersistedStoreState): Promise<void> {
    const client = await this.db.getClient();
    try {
      await client.query('BEGIN');
      const tables = [
        'tb_stores',
        'tb_categories',
        'tb_products',
        'tb_variants',
        'tb_stock',
        'tb_offers',
        'tb_stock_movements',
        'tb_stock_reservations',
        'tb_customers',
        'tb_staff_users',
        'tb_staff_sessions',
        'tb_client_accounts',
        'tb_client_sessions',
        'tb_orders',
        'tb_payments',
        'tb_pos_sessions',
        'tb_payment_destinations',
        'tb_subscriptions',
        'tb_audit_logs',
        'tb_reviews',
        'tb_questions',
        'tb_support_tickets',
        'tb_return_requests',
        'tb_after_sales_cases',
        'tb_content_reports',
        'tb_quote_requests',
        'tb_b2b_rfqs',
        'tb_search_events',
        'tb_notifications',
        'tb_download_logs',
        'tb_loyalty_transactions',
        'tb_promo_campaigns',
        'tb_staff_messages',
        'tb_push_subscriptions',
        'tb_digital_progress',
        'tb_tracking_state',
        'tb_product_media',
        'tb_supplier_products',
        'tb_inventory_locations',
        'tb_stock_lots',
        'tb_product_price_history',
        'tb_product_publications',
      ];
      for (const tbl of tables) {
        await client.query(`DELETE FROM ${tbl}`);
      }

      const upsertMeta = (key: string, value: string) =>
        client.query(
          'INSERT INTO tb_app_meta (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value',
          [key, value],
        );
      await upsertMeta('catalog_version', state.catalogVersion);
      await upsertMeta('settings_json', JSON.stringify(state.settings));
      await upsertMeta('initialized_v1', '1');

      const insert = async (
        table: string,
        cols: string[],
        rows: unknown[][],
      ): Promise<void> => {
        if (rows.length === 0) return;
        const placeholders = rows
          .map(
            (_row, rIdx) =>
              `(${cols.map((_c, cIdx) => `$${rIdx * cols.length + cIdx + 1}`).join(', ')})`,
          )
          .join(', ');
        const flat: unknown[] = [];
        for (const row of rows) {
          for (const val of row) flat.push(val);
        }
        await client.query(
          `INSERT INTO ${table} (${cols.join(', ')}) VALUES ${placeholders} ON CONFLICT DO NOTHING`,
          flat,
        );
      };

      const jsonB = (obj: unknown): unknown =>
        typeof obj === 'string' ? obj : JSON.stringify(obj);

      await insert('tb_stores', ['id', 'slug', 'status', 'data'], state.stores.map((s) => [s.id, s.slug, s.status, jsonB(s)]));
      await insert('tb_categories', ['id', 'slug', 'parent_id', 'data'], state.categories.map((c) => [c.id, c.slug, c.parentId ?? null, jsonB(c)]));
      await insert('tb_products', ['id', 'store_id', 'category_id', 'sku', 'status', 'data'], state.products.map((p) => [p.id, p.storeId, p.categoryId, p.sku, p.status, jsonB(p)]));
      await insert('tb_variants', ['id', 'product_id', 'store_id', 'sku', 'data'], state.variants.map((v) => [v.id, v.productId, v.storeId, v.sku, jsonB(v)]));
      await insert('tb_stock', ['id', 'variant_id', 'product_id', 'store_id', 'available', 'reserved', 'data'], state.stock.map((st) => [st.id, st.variantId, st.productId, st.storeId, st.available, st.reserved, jsonB(st)]));
      await insert('tb_offers', ['id', 'product_id', 'store_id', 'data'], state.offers.map((o) => [o.id, o.productId, o.storeId, jsonB(o)]));
      await insert('tb_stock_movements', ['id', 'store_id', 'created_at', 'data'], state.stockMovements.map((m) => [m.id, m.storeId, m.createdAt, jsonB(m)]));
      await insert('tb_stock_reservations', ['id', 'cart_session_key', 'variant_id', 'expires_at', 'data'], state.stockReservations.map((r) => [r.id, r.cartSessionKey, r.variantId, r.expiresAt, jsonB(r)]));
      await insert('tb_customers', ['id', 'email', 'phone', 'status', 'data'], state.customers.map((c) => [c.id, c.email, c.phone, c.status, jsonB(c)]));
      await insert('tb_staff_users', ['id', 'email', 'role', 'active', 'data'], state.staffUsers.map((u) => [u.id, u.email, u.role, u.active ? 1 : 0, jsonB(u)]));
      await insert('tb_staff_sessions', ['id', 'user_id', 'revoked_at', 'data'], state.staffSessions.map((s) => [s.id, s.userId, s.revokedAt ?? null, jsonB(s)]));
      await insert('tb_client_accounts', ['id', 'customer_id', 'email', 'phone', 'data'], state.clientAccounts.map((c) => [c.id, c.customerId, c.email, c.phone, jsonB(c)]));
      await insert('tb_client_sessions', ['id', 'client_id', 'revoked_at', 'data'], state.clientSessions.map((s) => [s.id, s.clientId, s.revokedAt ?? null, jsonB(s)]));
      await insert('tb_orders', ['id', 'order_number', 'idempotency_key', 'customer_id', 'status', 'payment_status', 'created_at', 'data'], state.orders.map((o) => [o.id, o.orderNumber, o.idempotencyKey, o.customerId, o.status, o.paymentStatus, o.createdAt, jsonB(o)]));
      await insert('tb_payments', ['id', 'order_id', 'idempotency_key', 'created_at', 'data'], state.payments.map((p) => [p.id, p.orderId, p.idempotencyKey, p.createdAt, jsonB(p)]));
      await insert('tb_pos_sessions', ['id', 'store_id', 'status', 'data'], state.posSessions.map((s) => [s.id, s.storeId, s.status, jsonB(s)]));
      await insert('tb_payment_destinations', ['id', 'store_id', 'method', 'active', 'data'], state.paymentDestinations.map((p) => [p.id, p.storeId, p.method, p.active ? 1 : 0, jsonB(p)]));
      await insert('tb_subscriptions', ['id', 'store_id', 'status', 'data'], state.subscriptions.map((s) => [s.id, s.storeId, s.status, jsonB(s)]));
      await insert('tb_audit_logs', ['id', 'entity_type', 'actor_id', 'created_at', 'data'], state.auditLogs.map((a) => [a.id, a.entityType, a.actorId, a.createdAt, jsonB(a)]));
      await insert('tb_reviews', ['id', 'product_id', 'customer_id', 'data'], state.reviews.map((r) => [r.id, r.productId, r.customerId, jsonB(r)]));
      await insert('tb_questions', ['id', 'product_id', 'store_id', 'data'], state.questions.map((q) => [q.id, q.productId, q.storeId, jsonB(q)]));
      await insert('tb_support_tickets', ['id', 'client_id', 'status', 'data'], state.supportTickets.map((t) => [t.id, t.clientId ?? null, t.status, jsonB(t)]));
      await insert('tb_return_requests', ['id', 'order_id', 'client_id', 'data'], state.returnRequests.map((r) => [r.id, r.orderId, r.clientId ?? null, jsonB(r)]));
      await insert('tb_after_sales_cases', ['id', 'order_id', 'client_id', 'data'], state.afterSalesCases.map((c) => [c.id, c.orderId, c.clientId ?? null, jsonB(c)]));
      await insert('tb_content_reports', ['id', 'target_type', 'target_id', 'data'], state.contentReports.map((r) => [r.id, r.targetType, r.targetId, jsonB(r)]));
      await insert('tb_quote_requests', ['id', 'client_id', 'data'], state.quoteRequests.map((q) => [q.id, q.clientId ?? null, jsonB(q)]));
      await insert('tb_b2b_rfqs', ['id', 'rfq_number', 'client_id', 'status', 'data'], state.b2bRfqs.map((r) => [r.id, r.rfqNumber, r.clientId ?? null, r.status, jsonB(r)]));
      await insert('tb_search_events', ['query', 'results_count', 'created_at'], state.searchEvents.map((e) => [e.query, e.resultsCount, e.createdAt]));
      await insert('tb_notifications', ['id', 'client_id', 'read', 'data'], state.notifications.map((n) => [n.id, n.clientId, n.read ? 1 : 0, jsonB(n)]));
      await insert('tb_download_logs', ['id', 'client_id', 'product_id', 'data'], state.downloadLogs.map((d) => [d.id, d.clientId, d.productId, jsonB(d)]));
      await insert('tb_digital_progress', ['key', 'data'], state.digitalProgress.map(([k, v]) => [k, jsonB(v)]));
      await insert('tb_tracking_state', ['order_id', 'poll_count'], state.trackingPollCounts.map(([orderId, count]) => [orderId, count]));
      await insert('tb_loyalty_transactions', ['id', 'client_id', 'order_id', 'created_at', 'data'], state.loyaltyTransactions.map((t) => [t.id, t.clientId, t.orderId ?? null, t.createdAt, jsonB(t)]));
      await insert('tb_promo_campaigns', ['id', 'kind', 'start_date', 'end_date', 'active', 'data'], state.promoCampaigns.map((p) => [p.id, p.kind, p.startDate, p.endDate, p.active ? 1 : 0, jsonB(p)]));
      await insert('tb_staff_messages', ['id', 'sender_id', 'recipient_id', 'created_at', 'data'], (state.staffMessages ?? []).map((m) => [m.id, m.senderId, m.recipientId, m.createdAt, jsonB(m)]));
      await insert('tb_push_subscriptions', ['id', 'data'], (state.pushSubscriptions ?? []).map((s) => [s.id, jsonB(s)]));
      await insert('tb_product_media', ['id', 'product_id', 'data'], (state.productMedia ?? []).map((m) => [m.id, m.productId, jsonB(m)]));
      await insert('tb_supplier_products', ['id', 'product_id', 'data'], (state.supplierProducts ?? []).map((s) => [s.id, s.productId, jsonB(s)]));
      await insert('tb_inventory_locations', ['id', 'store_id', 'data'], (state.inventoryLocations ?? []).map((l) => [l.id, l.storeId, jsonB(l)]));
      await insert('tb_stock_lots', ['id', 'product_id', 'data'], (state.stockLots ?? []).map((l) => [l.id, l.productId, jsonB(l)]));
      await insert('tb_product_price_history', ['id', 'product_id', 'data'], (state.priceHistory ?? []).map((h) => [h.id, h.productId, jsonB(h)]));
      await insert('tb_product_publications', ['id', 'product_id', 'data'], (state.publications ?? []).map((p) => [p.id, p.productId, jsonB(p)]));

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async close(): Promise<void> {
    await this.db.close();
  }
}