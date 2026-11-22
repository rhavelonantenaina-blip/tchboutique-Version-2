import crypto from 'node:crypto';
import express, { type Express } from 'express';
import {
  calculateCheckoutTotals,
  canAccessStore,
  normalizeSearchText,
  ROLE_PERMISSIONS,
  sanitizeClientAccount,
  sanitizeCustomer,
  sanitizeUser,
  searchCatalog,
  slugify,
  validatePromoCode,
} from '../../../../shared/rules.ts';
import type {
  AfterSalesCase,
  ChannelType,
  Customer,
  Order,
  OrderFrequency,
  PaymentMethod,
  SeasonalTag,
  StaffRole,
} from '../../../../shared/types.ts';
import {
  checkLoginRateLimit,
  clearLoginFailures,
  createClientAuthGuard,
  createSlidingWindowRateLimiter,
  createStaffAuthGuard,
  explicitCors,
  hashPassword,
  maskEmail,
  maskPhone,
  maskReference,
  parseCookies,
  recordLoginFailure,
  requirePermissions,
  safeDownloadFileName,
  sanitizeText,
  securityHeaders,
  signSessionToken,
  validatePasswordStrength,
  verifyPassword,
  verifySessionToken,
  type AuthenticatedRequest,
  type ClientAuthenticatedRequest,
} from '../security/security.ts';
import { dbStore } from '../../infrastructure/persistence/techboutique.store.ts';

function setClientSessionCookies(res: express.Response, clientId: string, sessionId: string) {
  const token = signSessionToken({ userId: clientId, role: 'CLIENT', sessionId }, 7 * 24 * 3600);
  const csrfToken = crypto.randomBytes(24).toString('hex');
  const secure = process.env.NODE_ENV === 'production';

  res.cookie('tb_client_session', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
    maxAge: 7 * 24 * 3600 * 1000,
  });
  res.cookie('tb_csrf', csrfToken, {
    httpOnly: false,
    sameSite: 'lax',
    secure,
    path: '/',
    maxAge: 7 * 24 * 3600 * 1000,
  });
  return { token, csrfToken };
}

function resolveOptionalClientId(req: express.Request): { customerId?: string; clientId?: string } {
  const authHeader = req.headers.authorization;
  const cookies = parseCookies(req.headers.cookie);
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : cookies.tb_client_session;
  if (!token) return {};
  const payload = verifySessionToken(token);
  if (!payload || payload.role !== 'CLIENT') return {};
  const account = dbStore.resolveClientSession(payload.userId, payload.sessionId);
  if (!account) return {};
  return { customerId: account.customerId, clientId: account.id };
}

export function createApiRouter() {
  const router = express.Router();
  const staffAuthGuard = createStaffAuthGuard(
    (id) => dbStore.getPublicUserById(id),
    (userId, sessionId) => dbStore.resolveStaffSession(userId, sessionId),
  );
  const clientAuthGuard = createClientAuthGuard((id, sid) => dbStore.resolveClientSession(id, sid));
  const publicWriteLimiter = createSlidingWindowRateLimiter('public-write', 40, 60_000);
  const authWriteLimiter = createSlidingWindowRateLimiter('auth-write', 25, 60_000);

  router.use(securityHeaders);
  router.use(explicitCors);
  router.use(express.json({ limit: '2mb' }));

  // =========================================================================
  // PUBLIC ROUTES (health, snapshot, catalog, stores, Q&A, promo, checkout)
  // =========================================================================

  router.get('/health', (_req, res) => {
    const snap = dbStore.getPublicSnapshot();
    res.json({
      ok: true,
      service: 'techboutique-sync-api',
      version: snap.version,
      stores: snap.stores.length,
      categories: snap.categories.length,
      products: snap.products.length,
      variants: snap.variants.length,
      databaseMode: dbStore.databaseMode,
    });
  });

  router.get('/public/snapshot', (_req, res) => {
    res.json(dbStore.getPublicSnapshot());
  });

  router.get('/public/catalog', (req, res) => {
    const snap = dbStore.getPublicSnapshot();
    const validSorts = ['relevance', 'newest', 'price_asc', 'price_desc', 'best_selling', 'top_rated'] as const;
    const sortParam = typeof req.query.sort === 'string' && validSorts.includes(req.query.sort as (typeof validSorts)[number])
      ? (req.query.sort as (typeof validSorts)[number])
      : 'relevance';

    const seasonalParam =
      req.query.seasonal === 'rentree' ||
      req.query.seasonal === 'fetes' ||
      req.query.seasonal === 'soldes' ||
      req.query.seasonal === 'local'
        ? (req.query.seasonal as SeasonalTag)
        : undefined;

    const queryText = typeof req.query.q === 'string' ? req.query.q : undefined;

    const result = searchCatalog(snap, {
      query: queryText,
      categorySlug: typeof req.query.category === 'string' ? req.query.category : undefined,
      storeSlug: typeof req.query.store === 'string' ? req.query.store : undefined,
      city: typeof req.query.city === 'string' ? req.query.city : undefined,
      fastDeliveryOnly: req.query.fastDelivery === 'true',
      seasonalTag: seasonalParam,
      brand: typeof req.query.brand === 'string' ? req.query.brand : undefined,
      minPrice: req.query.minPrice ? Number(req.query.minPrice) : undefined,
      maxPrice: req.query.maxPrice ? Number(req.query.maxPrice) : undefined,
      inStockOnly: req.query.inStock === 'true',
      promoOnly: req.query.promo === 'true',
      newOnly: req.query.newOnly === 'true',
      minRating: req.query.minRating ? Number(req.query.minRating) : undefined,
      color: typeof req.query.color === 'string' ? req.query.color : undefined,
      size: typeof req.query.size === 'string' ? req.query.size : undefined,
      storage: typeof req.query.storage === 'string' ? req.query.storage : undefined,
      ram: typeof req.query.ram === 'string' ? req.query.ram : undefined,
      productType:
        req.query.type === 'physical' || req.query.type === 'digital' || req.query.type === 'service'
          ? req.query.type
          : undefined,
      sort: sortParam,
      page: req.query.page ? Number(req.query.page) : 1,
      pageSize: req.query.pageSize ? Number(req.query.pageSize) : 12,
      hideOutOfStock: snap.settings.hideOutOfStock,
    });
    if (queryText?.trim()) {
      dbStore.trackSearchEvent(queryText, result.total);
    }
    res.json(result);
  });

  router.get('/public/offers/:productId', (req, res) => {
    const offers = dbStore.offers.filter((o) => o.productId === req.params.productId);
    res.json({ offers });
  });

  router.post('/public/cart/reserve', (req, res) => {
    const body = req.body ?? {};
    const items = Array.isArray(body.items) ? body.items : [];
    const result = dbStore.reserveCartStock(String(body.cartSessionKey || ''), items);
    if (!result.ok) {
      res.status(409).json({ error: result.error });
      return;
    }
    res.json(result);
  });

  router.post('/public/analytics/search', (req, res) => {
    const query = String(req.body?.query ?? '').trim();
    const resultsCount = Number(req.body?.resultsCount ?? 0);
    if (query) {
      dbStore.trackSearchEvent(query, resultsCount);
    }
    res.json({ ok: true });
  });

  router.post('/public/reports', publicWriteLimiter, (req, res) => {
    const body = req.body ?? {};
    const targetType = body.targetType === 'review' || body.targetType === 'store' ? body.targetType : 'product';
    const targetId = sanitizeText(body.targetId, 80);
    const reason = sanitizeText(body.reason, 200);
    const details = sanitizeText(body.details, 1000);
    if (!targetId || !reason) {
      res.status(400).json({ error: 'Cible et motif du signalement obligatoires.' });
      return;
    }
    const report = dbStore.submitContentReport({
      targetType,
      targetId,
      reason,
      details,
      reporterContact: body.reporterContact ? sanitizeText(body.reporterContact, 120) : undefined,
    });
    res.status(201).json({ report });
  });

  // =========================================================================
  // B2B RFQ & NEGOTIATION ROUTES
  // =========================================================================

  router.get('/public/b2b/quotes', (req, res) => {
    const optClient = resolveOptionalClientId(req);
    const rfqs = dbStore.b2bRfqs.map((r) => {
      const isOwner = Boolean(optClient.clientId && r.clientId === optClient.clientId);
      const isProtected = Boolean(r.clientId);
      return {
        ...r,
        contact: !isProtected || isOwner ? r.contact : maskReference(r.contact),
        isOwner,
      };
    });
    res.json({ rfqs });
  });

  router.post('/public/b2b/quotes', publicWriteLimiter, (req, res) => {
    const optClient = resolveOptionalClientId(req);
    const body = req.body ?? {};
    const result = dbStore.submitB2BRfq({
      clientId: optClient.clientId,
      customerId: optClient.customerId,
      companyOrName: sanitizeText(body.companyOrName, 160),
      contact: sanitizeText(body.contact, 160),
      productId: body.productId ? sanitizeText(body.productId, 80) : undefined,
      categoryName: sanitizeText(body.categoryName || 'Équipement Pro', 100),
      quantity: Number(body.quantity ?? 1),
      specifications: sanitizeText(body.specifications, 2000),
      targetBudget: body.targetBudget ? Number(body.targetBudget) : undefined,
      desiredLeadTimeDays: Number(body.desiredLeadTimeDays ?? 5),
      deliveryLocation: sanitizeText(body.deliveryLocation || 'Antananarivo', 160),
      frequency: (body.frequency as OrderFrequency) || 'ponctuelle',
      attachmentName: body.attachmentName ? sanitizeText(body.attachmentName, 160) : undefined,
    });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(201).json({ rfq: result.rfq });
  });

  router.post('/public/b2b/quotes/:id/messages', publicWriteLimiter, (req, res) => {
    const optClient = resolveOptionalClientId(req);
    const existingRfq = dbStore.b2bRfqs.find((r) => r.id === req.params.id);
    if (!existingRfq) {
      res.status(404).json({ error: 'Demande de devis B2B introuvable.' });
      return;
    }
    if (existingRfq.clientId && existingRfq.clientId !== optClient.clientId) {
      res.status(403).json({ error: 'Authentification du compte propriétaire requise pour répondre à ce devis.' });
      return;
    }
    const body = req.body ?? {};
    const result = dbStore.addB2BMessage(String(req.params.id), {
      senderRole: 'buyer',
      senderName: sanitizeText(body.senderName || 'Acheteur Pro', 120),
      body: sanitizeText(body.body, 2000),
    });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(201).json({ rfq: result.rfq });
  });

  router.post('/public/b2b/quotes/:rfqId/accept/:offerId', publicWriteLimiter, (req, res) => {
    const optClient = resolveOptionalClientId(req);
    const existingRfq = dbStore.b2bRfqs.find((r) => r.id === req.params.rfqId);
    if (!existingRfq) {
      res.status(404).json({ error: 'Demande de devis introuvable.' });
      return;
    }
    if (existingRfq.clientId && existingRfq.clientId !== optClient.clientId) {
      res.status(403).json({ error: 'Authentification du propriétaire requise pour accepter ce devis.' });
      return;
    }
    const body = req.body ?? {};
    const result = dbStore.convertB2BQuoteToOrder({
      rfqId: String(req.params.rfqId),
      offerId: String(req.params.offerId),
      idempotencyKey: sanitizeText(body.idempotencyKey || `b2b-${req.params.rfqId}-${req.params.offerId}`, 120),
      customerId: optClient.customerId,
      customerName: body.customerName ? sanitizeText(body.customerName, 120) : undefined,
      customerPhone: body.customerPhone ? sanitizeText(body.customerPhone, 60) : undefined,
      customerEmail: body.customerEmail ? sanitizeText(body.customerEmail, 120) : undefined,
    });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(201).json({ order: result.order, rfq: result.rfq });
  });

  router.get('/public/stores', (req, res) => {
    const city = typeof req.query.city === 'string' ? req.query.city.trim().toLowerCase() : '';
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const stores = dbStore.stores.filter((s) => {
      if (s.status !== 'active') return false;
      if (city && !s.city.toLowerCase().includes(city)) return false;
      if (q && !`${s.name} ${s.city} ${s.specialty}`.toLowerCase().includes(q)) return false;
      return true;
    });
    res.json({ stores });
  });

  router.get('/public/stores/:slug', (req, res) => {
    const store = dbStore.stores.find((s) => s.slug === req.params.slug && s.status === 'active');
    if (!store) {
      res.status(404).json({ error: 'Boutique introuvable.' });
      return;
    }
    const storeProducts = dbStore.products.filter(
      (p) => p.storeId === store.id && p.status === 'active' && p.published && p.marketplaceVisible,
    );
    const promoCount = storeProducts.filter((p) => (p.discountPercent ?? 0) > 0).length;
    res.json({ store, productsCount: storeProducts.length, promoCount });
  });

  router.get('/public/products/:id/community', (req, res) => {
    const product = dbStore.products.find((p) => p.id === req.params.id);
    if (!product) {
      res.status(404).json({ error: 'Produit introuvable.' });
      return;
    }
    const reviews = dbStore.reviews.filter((r) => r.productId === product.id);
    const questions = dbStore.questions.filter((q) => q.productId === product.id);
    const optClient = resolveOptionalClientId(req);
    const hasPurchased = optClient.customerId
      ? dbStore.orders.some(
          (o) =>
            o.customerId === optClient.customerId &&
            o.status !== 'cancelled' &&
            o.status !== 'refunded' &&
            (o.paymentStatus === 'paid' || Boolean(o.cashOnDelivery)) &&
            o.items.some((i) => i.productId === product.id),
        )
      : false;
    const alreadyReviewed = optClient.customerId
      ? reviews.some((r) => r.customerId === optClient.customerId)
      : false;
    res.json({ reviews, questions, hasPurchased, alreadyReviewed });
  });

  router.post('/public/products/:id/questions', publicWriteLimiter, (req, res) => {
    const product = dbStore.products.find((p) => p.id === req.params.id);
    if (!product) {
      res.status(404).json({ error: 'Produit introuvable.' });
      return;
    }
    const authorName = sanitizeText(req.body?.authorName, 100);
    const questionText = sanitizeText(req.body?.question, 800);
    if (!authorName || questionText.length < 6) {
      res.status(400).json({ error: 'Nom et question (6 caractères minimum) obligatoires.' });
      return;
    }
    const qa = {
      id: `qa-${crypto.randomUUID().slice(0, 8)}`,
      productId: product.id,
      storeId: product.storeId,
      authorName,
      question: questionText,
      createdAt: new Date().toISOString(),
    };
    dbStore.questions.unshift(qa);
    dbStore.save();
    res.status(201).json({ question: qa });
  });

  router.post('/public/promo/validate', (req, res) => {
    const subtotal = Number(req.body?.subtotal ?? 0);
    const code = String(req.body?.code ?? '');
    const deliveryMethod = (req.body?.deliveryMethod as 'delivery' | 'pickup' | 'click_collect') || 'delivery';
    const deliveryVehicle = req.body?.deliveryVehicle === 'voiture' ? 'voiture' : 'moto';
    const hasPhysicalItems = req.body?.hasPhysicalItems !== false;
    const storeCount = Math.max(1, Number(req.body?.storeCount ?? 1));

    const check = validatePromoCode(code, subtotal);
    const totals = calculateCheckoutTotals({
      subtotal,
      hasPhysicalItems,
      storeCount,
      deliveryMethod,
      deliveryVehicle,
      promoCode: code,
    });
    res.json({ ...check, totals });
  });

  router.get('/public/faq', (req, res) => {
    const categoryFilter = String(req.query.category ?? '').trim().toLowerCase();
    const queryFilter = normalizeSearchText(String(req.query.q ?? ''));
    const filtered = dbStore.faqItems.filter((item) => {
      if (categoryFilter && categoryFilter !== 'all' && item.category.toLowerCase() !== categoryFilter) {
        return false;
      }
      if (queryFilter) {
        const hay = normalizeSearchText(`${item.category} ${item.question} ${item.answer}`);
        return hay.includes(queryFilter);
      }
      return true;
    });
    res.json({ faq: filtered, total: filtered.length });
  });

  router.post('/public/support', publicWriteLimiter, (req, res) => {
    const optClient = resolveOptionalClientId(req);
    const body = req.body ?? {};
    const customerName = sanitizeText(body.customerName, 120);
    const customerContact = sanitizeText(body.customerContact, 120);
    const subject = sanitizeText(body.subject, 200);
    const message = sanitizeText(body.message, 2000);

    if (!customerName || !customerContact || !subject || !message) {
      res.status(400).json({ error: 'Tous les champs du message sont obligatoires.' });
      return;
    }
    const ticket = {
      id: `sav-${crypto.randomUUID().slice(0, 8)}`,
      clientId: optClient.clientId,
      storeId: body.storeId ? sanitizeText(body.storeId, 80) : undefined,
      orderId: body.orderId ? sanitizeText(body.orderId, 80) : undefined,
      customerName,
      customerContact,
      subject,
      message,
      category: (body.category as 'sav' | 'seller_contact' | 'delivery' | 'billing') || 'sav',
      status: 'open' as const,
      replies: [],
      createdAt: new Date().toISOString(),
    };
    dbStore.supportTickets.unshift(ticket);
    dbStore.save();
    res.status(201).json({ ticket });
  });

  router.post('/public/quotes', publicWriteLimiter, (req, res) => {
    const optClient = resolveOptionalClientId(req);
    const body = req.body ?? {};
    const companyOrName = sanitizeText(body.companyOrName, 160);
    const contact = sanitizeText(body.contact, 160);
    const itemsSummary = sanitizeText(body.itemsSummary, 1000);
    if (!companyOrName || !contact || !itemsSummary) {
      res.status(400).json({ error: 'Nom/Entreprise, contact et détail des besoins requis.' });
      return;
    }
    const quote = {
      id: `dev-${crypto.randomUUID().slice(0, 8)}`,
      clientId: optClient.clientId,
      storeId: body.storeId ? sanitizeText(body.storeId, 80) : undefined,
      companyOrName,
      contact,
      itemsSummary,
      notes: sanitizeText(body.notes, 1000),
      status: 'submitted' as const,
      createdAt: new Date().toISOString(),
    };
    dbStore.quoteRequests.unshift(quote);
    dbStore.save();
    res.status(201).json({ quote });
  });

  router.post('/public/orders', publicWriteLimiter, (req, res) => {
    const body = req.body ?? {};
    const optClient = resolveOptionalClientId(req);
    const idempotencyKey = sanitizeText(body.idempotencyKey || crypto.randomUUID(), 120);
    const result = dbStore.createOrder({
      idempotencyKey,
      cartSessionKey: body.cartSessionKey ? sanitizeText(body.cartSessionKey, 120) : undefined,
      // Strictly ignore body.customerId to prevent IDOR / account attachment spoofing
      customerId: optClient.customerId,
      customerName: sanitizeText(body.customerName, 140),
      customerPhone: sanitizeText(body.customerPhone, 50),
      customerEmail: body.customerEmail ? sanitizeText(body.customerEmail, 160) : undefined,
      deliveryMethod: body.deliveryMethod || 'delivery',
      deliveryVehicle:
        body.deliveryVehicle === 'voiture'
          ? 'voiture'
          : body.deliveryVehicle === 'moto'
            ? 'moto'
            : undefined,
      deliveryAddress: sanitizeText(body.deliveryAddress, 300),
      billingAddress: body.billingAddress ? sanitizeText(body.billingAddress, 300) : undefined,
      pickupStoreId: body.pickupStoreId ? sanitizeText(body.pickupStoreId, 80) : undefined,
      promoCode: body.promoCode ? sanitizeText(body.promoCode, 40) : undefined,
      cashOnDelivery: Boolean(body.cashOnDelivery),
      notificationChannels:
        body.notificationChannels && typeof body.notificationChannels === 'object'
          ? {
              email: Boolean(body.notificationChannels.email),
              sms: Boolean(body.notificationChannels.sms),
              whatsapp: Boolean(body.notificationChannels.whatsapp),
            }
          : undefined,
      source: 'marketplace',
      items: Array.isArray(body.items) ? body.items : [],
    });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(result.deduplicated ? 200 : 201).json(result);
  });

  router.post('/public/payments', publicWriteLimiter, (req, res) => {
    const body = req.body ?? {};
    const result = dbStore.confirmPayment({
      orderId: sanitizeText(body.orderId, 80),
      idempotencyKey: sanitizeText(body.idempotencyKey || crypto.randomUUID(), 120),
      method: (body.method as PaymentMethod) || 'mobile_money',
      amount: Number(body.amount ?? 0),
      reference: body.reference ? sanitizeText(body.reference, 120) : undefined,
    });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(result.deduplicated ? 200 : 201).json(result);
  });

  router.get('/public/orders/lookup/:orderNumber', (req, res) => {
    const order = dbStore.orders.find((o) => o.orderNumber === req.params.orderNumber);
    if (!order) {
      res.status(404).json({ error: 'Commande introuvable.' });
      return;
    }
    const optClient = resolveOptionalClientId(req);
    const isOwner = Boolean(
      optClient.customerId &&
        order.customerId !== 'cust-guest' &&
        order.customerId === optClient.customerId,
    );
    const rawPayments = dbStore.payments.filter((p) => p.orderId === order.id);

    if (isOwner) {
      res.json({ order, payments: rawPayments });
      return;
    }

    const sanitizedOrder = {
      ...order,
      customerPhone: maskPhone(order.customerPhone),
      customerEmail: maskEmail(order.customerEmail),
      billingAddress: undefined,
      deliveryAddress: order.deliveryMethod === 'delivery' ? 'Adresse masquée (confidentialité)' : order.deliveryAddress,
    };
    const sanitizedPayments = rawPayments.map((p) => ({
      ...p,
      reference: maskReference(p.reference),
    }));
    res.json({ order: sanitizedOrder, payments: sanitizedPayments });
  });

  router.get('/public/orders/:orderNumber/tracking', (req, res) => {
    const result = dbStore.getOrderTrackingLocation(String(req.params.orderNumber ?? ''));
    if (!result.ok) {
      res.status(404).json({ error: result.error });
      return;
    }
    const optClient = resolveOptionalClientId(req);
    const order = dbStore.orders.find((o) => o.id === result.orderId);
    const isOwner = Boolean(optClient.customerId && order && order.customerId === optClient.customerId);
    if (!isOwner && result.tracking) {
      res.json({
        ...result,
        tracking: {
          ...result.tracking,
          courierPhone: maskPhone(result.tracking.courierPhone),
          destination: {
            ...result.tracking.destination,
            label: 'Zone de livraison confidentielle',
          },
        },
      });
      return;
    }
    res.json(result);
  });

  // =========================================================================
  // CLIENT AUTHENTICATION (Email or Phone, Rate Limiting, Revocable Sessions)
  // =========================================================================

  router.post('/client/auth/register', authWriteLimiter, (req, res) => {
    const body = req.body ?? {};
    const result = dbStore.registerClient({
      name: sanitizeText(body.name, 120),
      email: body.email ? sanitizeText(body.email, 160) : undefined,
      phone: body.phone ? sanitizeText(body.phone, 50) : undefined,
      password: String(body.password ?? ''),
      deviceLabel: sanitizeText(req.headers['user-agent'] || 'Navigateur Web', 64),
      ipAddress: req.ip || '127.0.0.1',
    });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    const { token, csrfToken } = setClientSessionCookies(res, result.account.id, result.session.id);
    res.status(201).json({ account: result.account, session: result.session, token, csrfToken });
  });

  router.post('/client/auth/login', (req, res) => {
    const identifier = sanitizeText(req.body?.identifier ?? req.body?.email ?? '', 160);
    const password = String(req.body?.password ?? '');
    if (!identifier || !password) {
      res.status(400).json({ error: 'Email ou numéro de téléphone et mot de passe requis.' });
      return;
    }

    const rateKey = `cli:${identifier.toLowerCase()}:${req.ip || 'local'}`;
    const limitCheck = checkLoginRateLimit(rateKey);
    if (!limitCheck.allowed) {
      res.status(429).json({
        error: `Trop de tentatives échouées. Réessayez dans ${limitCheck.retryAfterSec} seconde(s).`,
        retryAfterSec: limitCheck.retryAfterSec,
      });
      return;
    }

    const result = dbStore.loginClient({
      identifier,
      password,
      deviceLabel: sanitizeText(req.headers['user-agent'] || 'Navigateur Web', 64),
      ipAddress: req.ip || '127.0.0.1',
    });
    if (!result.ok) {
      const failState = recordLoginFailure(rateKey);
      res.status(failState.blocked ? 429 : 401).json({
        error: failState.blocked
          ? 'Compte temporairement verrouillé suite à plusieurs tentatives incorrectes.'
          : `${result.error} (${failState.remaining} essai(s) restant(s))`,
      });
      return;
    }

    clearLoginFailures(rateKey);
    const { token, csrfToken } = setClientSessionCookies(res, result.account.id, result.session.id);
    res.json({ account: result.account, session: result.session, token, csrfToken });
  });

  router.post('/client/auth/demo-signin', (req, res) => {
    if (process.env.ALLOW_DEMO_AUTH !== 'true' || process.env.NODE_ENV === 'production') {
      res.status(403).json({ error: 'Connexion sans mot de passe désactivée par politique de sécurité.' });
      return;
    }
    const email = sanitizeText(req.body?.email ?? '', 160).toLowerCase();
    const account = dbStore.clientAccounts.find((c) => c.email.toLowerCase() === email);
    if (!account) {
      res.status(404).json({ error: 'Compte client introuvable.' });
      return;
    }
    const session = {
      id: `csess-${crypto.randomUUID().slice(0, 8)}`,
      clientId: account.id,
      deviceLabel: 'Session Autorisée',
      ipAddress: req.ip || '127.0.0.1',
      createdAt: new Date().toISOString(),
      lastSeenAt: new Date().toISOString(),
      revokedAt: null,
    };
    dbStore.clientSessions.unshift(session);
    dbStore.save();
    const { token, csrfToken } = setClientSessionCookies(res, account.id, session.id);
    res.json({ account: sanitizeClientAccount(account), session, token, csrfToken });
  });

  router.post('/client/auth/forgot-password', authWriteLimiter, (req, res) => {
    const identifier = sanitizeText(req.body?.identifier ?? '', 160).toLowerCase();
    if (!identifier) {
      res.status(400).json({ error: 'Email ou téléphone requis.' });
      return;
    }
    const account = dbStore.clientAccounts.find(
      (c) => c.email.toLowerCase() === identifier || c.phone.replace(/\s+/g, '') === identifier.replace(/\s+/g, ''),
    );
    if (account) {
      const code = String(crypto.randomInt(100000, 1000000));
      dbStore.verificationChallenges.set(`reset:${identifier}`, {
        code,
        target: account.id,
        type: 'reset',
        expiresAt: Date.now() + 15 * 60 * 1000,
        attempts: 0,
      });
    }
    res.json({
      ok: true,
      message: 'Si un compte correspond à cet identifiant, un code sécurisé à usage unique vient d’être préparé.',
    });
  });

  router.post('/client/auth/reset-password', (req, res) => {
    const identifier = sanitizeText(req.body?.identifier ?? '', 160).toLowerCase();
    const code = sanitizeText(req.body?.code ?? '', 16);
    const newPassword = String(req.body?.newPassword ?? '');
    const strength = validatePasswordStrength(newPassword);
    if (!strength.ok) {
      res.status(400).json({ error: strength.error });
      return;
    }
    const challengeKey = `reset:${identifier}`;
    const challenge = dbStore.verificationChallenges.get(challengeKey);
    if (!challenge || challenge.expiresAt < Date.now()) {
      res.status(400).json({ error: 'Code de réinitialisation invalide ou expiré.' });
      return;
    }
    if (challenge.code !== code) {
      challenge.attempts += 1;
      if (challenge.attempts >= 5) {
        dbStore.verificationChallenges.delete(challengeKey);
        res.status(429).json({ error: 'Trop de codes erronés. Demandez un nouveau code.' });
        return;
      }
      res.status(400).json({ error: 'Code de réinitialisation invalide ou expiré.' });
      return;
    }
    const account = dbStore.clientAccounts.find((c) => c.id === challenge.target);
    if (!account) {
      res.status(404).json({ error: 'Compte introuvable.' });
      return;
    }
    account.passwordHash = hashPassword(newPassword);
    const now = new Date().toISOString();
    for (const s of dbStore.clientSessions) {
      if (s.clientId === account.id && !s.revokedAt) s.revokedAt = now;
    }
    dbStore.verificationChallenges.delete(challengeKey);
    dbStore.save();
    res.json({ ok: true, message: 'Mot de passe mis à jour et sessions précédentes révoquées.' });
  });

  router.post('/client/auth/change-password', clientAuthGuard, (req: ClientAuthenticatedRequest, res) => {
    const result = dbStore.changeClientPassword(
      req.clientAccount!.id,
      String(req.body?.currentPassword ?? ''),
      String(req.body?.newPassword ?? ''),
      req.clientSessionId,
    );
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({ ok: true, message: 'Mot de passe modifié. Vos autres appareils ont été déconnectés.' });
  });

  router.post('/client/auth/logout', (req, res) => {
    const cookies = parseCookies(req.headers.cookie);
    const token = req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice(7).trim()
      : cookies.tb_client_session;
    if (token) {
      const payload = verifySessionToken(token);
      if (payload?.sessionId) {
        const sess = dbStore.clientSessions.find((s) => s.id === payload.sessionId);
        if (sess) {
          sess.revokedAt = new Date().toISOString();
          dbStore.save();
        }
      }
    }
    res.clearCookie('tb_client_session', { path: '/' });
    res.json({ ok: true });
  });

  router.get('/client/auth/me', clientAuthGuard, (req: ClientAuthenticatedRequest, res) => {
    const account = req.clientAccount!;
    const customer = dbStore.customers.find((c) => c.id === account.customerId);
    res.json({ account, customer: customer ? sanitizeCustomer(customer) : null });
  });

  // =========================================================================
  // CLIENT PORTAL ROUTES (Authenticated)
  // =========================================================================

  router.put('/client/profile', clientAuthGuard, (req: ClientAuthenticatedRequest, res) => {
    const account = dbStore.clientAccounts.find((c) => c.id === req.clientAccount!.id);
    if (!account) {
      res.status(404).json({ error: 'Compte introuvable.' });
      return;
    }
    const body = req.body ?? {};
    if (typeof body.name === 'string' && body.name.trim()) {
      account.name = sanitizeText(body.name, 120);
    }
    if (typeof body.phone === 'string') {
      const nextPhone = sanitizeText(body.phone, 50);
      if (nextPhone !== account.phone) account.phoneVerified = false;
      account.phone = nextPhone;
    }
    if (typeof body.email === 'string' && body.email.trim()) {
      const nextEmail = sanitizeText(body.email, 160).toLowerCase();
      if (nextEmail !== account.email.toLowerCase()) {
        if (dbStore.clientAccounts.some((c) => c.id !== account.id && c.email.toLowerCase() === nextEmail)) {
          res.status(400).json({ error: 'Cet email est déjà utilisé par un autre compte.' });
          return;
        }
        account.email = nextEmail;
        account.emailVerified = false;
      }
    }
    if (body.preferences && typeof body.preferences === 'object') {
      const p = body.preferences as Record<string, unknown>;
      account.preferences = {
        emailPromos: typeof p.emailPromos === 'boolean' ? p.emailPromos : account.preferences.emailPromos,
        smsOrders: typeof p.smsOrders === 'boolean' ? p.smsOrders : account.preferences.smsOrders,
        digitalReleases:
          typeof p.digitalReleases === 'boolean' ? p.digitalReleases : account.preferences.digitalReleases,
        newsletter: typeof p.newsletter === 'boolean' ? p.newsletter : account.preferences.newsletter,
      };
    }
    const cust = dbStore.customers.find((c) => c.id === account.customerId);
    if (cust) {
      cust.name = account.name;
      cust.email = account.email;
      cust.phone = account.phone;
    }
    dbStore.save();
    res.json({ account: sanitizeClientAccount(account), customer: cust ? sanitizeCustomer(cust) : null });
  });

  router.post('/client/verify/request', authWriteLimiter, clientAuthGuard, (req: ClientAuthenticatedRequest, res) => {
    const type = req.body?.type === 'phone' ? 'phone' : 'email';
    const account = dbStore.clientAccounts.find((c) => c.id === req.clientAccount!.id)!;
    const code = String(crypto.randomInt(100000, 1000000));
    dbStore.verificationChallenges.set(`verify:${account.id}:${type}`, {
      code,
      target: account.id,
      type,
      expiresAt: Date.now() + 10 * 60 * 1000,
      attempts: 0,
    });
    res.json({
      ok: true,
      type,
      message: `Code de vérification envoyé via ${type === 'email' ? 'votre adresse email' : 'SMS'}. Consultez votre boîte de réception.`,
    });
  });

  router.post('/client/verify/confirm', clientAuthGuard, (req: ClientAuthenticatedRequest, res) => {
    const type = req.body?.type === 'phone' ? 'phone' : 'email';
    const code = sanitizeText(req.body?.code ?? '', 16);
    const account = dbStore.clientAccounts.find((c) => c.id === req.clientAccount!.id)!;
    const key = `verify:${account.id}:${type}`;
    const challenge = dbStore.verificationChallenges.get(key);
    if (!challenge || challenge.expiresAt < Date.now()) {
      res.status(400).json({ error: 'Code de vérification invalide ou expiré.' });
      return;
    }
    if (challenge.code !== code) {
      challenge.attempts += 1;
      if (challenge.attempts >= 5) {
        dbStore.verificationChallenges.delete(key);
        res.status(429).json({ error: 'Trop de codes erronés. Demandez un nouveau code.' });
        return;
      }
      res.status(400).json({ error: 'Code de vérification invalide ou expiré.' });
      return;
    }
    if (type === 'email') account.emailVerified = true;
    else account.phoneVerified = true;
    dbStore.verificationChallenges.delete(key);
    dbStore.save();
    res.json({ account: sanitizeClientAccount(account) });
  });

  router.post('/client/addresses', clientAuthGuard, (req: ClientAuthenticatedRequest, res) => {
    const cust = dbStore.customers.find((c) => c.id === req.clientAccount!.customerId);
    if (!cust) {
      res.status(404).json({ error: 'Profil client introuvable.' });
      return;
    }
    const body = req.body ?? {};
    const label = sanitizeText(body.label, 80);
    const street = sanitizeText(body.street, 200);
    const city = sanitizeText(body.city, 100);
    if (!label || !street || !city) {
      res.status(400).json({ error: 'Libellé, rue et ville requis.' });
      return;
    }
    const isDefault = Boolean(body.isDefault || cust.addresses.length === 0);
    if (isDefault) {
      cust.addresses.forEach((a) => {
        a.isDefault = false;
      });
    }
    cust.addresses.push({
      id: `addr-${crypto.randomUUID().slice(0, 8)}`,
      label,
      street,
      city,
      postalCode: sanitizeText(body.postalCode ?? '101', 20),
      isDefault,
      isBilling: Boolean(body.isBilling),
    });
    dbStore.save();
    res.status(201).json({ addresses: cust.addresses });
  });

  router.delete('/client/addresses/:id', clientAuthGuard, (req: ClientAuthenticatedRequest, res) => {
    const cust = dbStore.customers.find((c) => c.id === req.clientAccount!.customerId);
    if (!cust) {
      res.status(404).json({ error: 'Profil client introuvable.' });
      return;
    }
    cust.addresses = cust.addresses.filter((a) => a.id !== req.params.id);
    dbStore.save();
    res.json({ addresses: cust.addresses });
  });

  router.post('/client/favorites/products/:id', clientAuthGuard, (req: ClientAuthenticatedRequest, res) => {
    const account = dbStore.clientAccounts.find((c) => c.id === req.clientAccount!.id)!;
    const pid = String(req.params.id);
    if (account.favoriteProductIds.includes(pid)) {
      account.favoriteProductIds = account.favoriteProductIds.filter((x) => x !== pid);
    } else {
      account.favoriteProductIds.unshift(pid);
    }
    dbStore.save();
    res.json({ favoriteProductIds: account.favoriteProductIds });
  });

  router.post('/client/favorites/stores/:id', clientAuthGuard, (req: ClientAuthenticatedRequest, res) => {
    const account = dbStore.clientAccounts.find((c) => c.id === req.clientAccount!.id)!;
    const sid = String(req.params.id);
    if (account.favoriteStoreIds.includes(sid)) {
      account.favoriteStoreIds = account.favoriteStoreIds.filter((x) => x !== sid);
    } else {
      account.favoriteStoreIds.unshift(sid);
    }
    dbStore.save();
    res.json({ favoriteStoreIds: account.favoriteStoreIds });
  });

  router.get('/client/orders', clientAuthGuard, (req: ClientAuthenticatedRequest, res) => {
    const account = req.clientAccount!;
    const orders = dbStore.orders.filter(
      (o) =>
        o.customerId === account.customerId ||
        (account.email && o.customerEmail?.toLowerCase() === account.email.toLowerCase()),
    );
    const orderIds = new Set(orders.map((o) => o.id));
    const payments = dbStore.payments.filter((p) => orderIds.has(p.orderId));
    const returns = dbStore.returnRequests.filter((r) => r.clientId === account.id || orderIds.has(r.orderId));
    res.json({ orders, payments, returns });
  });

  router.get('/client/loyalty', clientAuthGuard, (req: ClientAuthenticatedRequest, res) => {
    const summary = dbStore.getClientLoyaltySummary(req.clientAccount!.id);
    res.json(summary);
  });

  router.get('/client/orders/:id/tracking', clientAuthGuard, (req: ClientAuthenticatedRequest, res) => {
    const account = req.clientAccount!;
    const result = dbStore.getOrderTrackingLocation(String(req.params.id ?? ''), {
      customerId: account.customerId,
      email: account.email,
    });
    if (!result.ok) {
      res.status(404).json({ error: result.error });
      return;
    }
    res.json(result);
  });

  router.post('/client/orders/:id/return', clientAuthGuard, (req: ClientAuthenticatedRequest, res) => {
    const account = req.clientAccount!;
    const order = dbStore.orders.find((o) => o.id === req.params.id && o.customerId === account.customerId);
    if (!order) {
      res.status(404).json({ error: 'Commande introuvable pour ce compte.' });
      return;
    }
    const reason = sanitizeText(req.body?.reason, 1000);
    if (reason.length < 5) {
      res.status(400).json({ error: 'Veuillez préciser le motif du retour (5 caractères min).' });
      return;
    }
    const reqObj = {
      id: `ret-${crypto.randomUUID().slice(0, 8)}`,
      clientId: account.id,
      orderId: order.id,
      orderNumber: order.orderNumber,
      itemSummary: sanitizeText(req.body?.itemSummary || order.items.map((i) => i.productName).join(', '), 300),
      reason,
      status: 'requested' as const,
      createdAt: new Date().toISOString(),
    };
    dbStore.returnRequests.unshift(reqObj);
    dbStore.save();
    res.status(201).json({ returnRequest: reqObj });
  });

  router.get('/client/products/:id/review-eligibility', clientAuthGuard, (req: ClientAuthenticatedRequest, res) => {
    const account = req.clientAccount!;
    const product = dbStore.products.find((p) => p.id === req.params.id);
    if (!product) {
      res.status(404).json({ error: 'Produit introuvable.' });
      return;
    }
    const hasPurchased = dbStore.orders.some(
      (o) =>
        o.customerId === account.customerId &&
        o.status !== 'cancelled' &&
        o.status !== 'refunded' &&
        (o.paymentStatus === 'paid' || Boolean(o.cashOnDelivery)) &&
        o.items.some((i) => i.productId === product.id),
    );
    const alreadyReviewed = dbStore.reviews.some(
      (r) => r.productId === product.id && r.customerId === account.customerId,
    );
    res.json({ hasPurchased, alreadyReviewed });
  });

  router.post('/client/products/:id/reviews', clientAuthGuard, (req: ClientAuthenticatedRequest, res) => {
    const account = req.clientAccount!;
    const product = dbStore.products.find((p) => p.id === req.params.id);
    if (!product) {
      res.status(404).json({ error: 'Produit introuvable.' });
      return;
    }
    const rating = Math.min(5, Math.max(1, Math.round(Number(req.body?.rating ?? 5))));
    const title = String(req.body?.title ?? '').trim();
    const comment = String(req.body?.comment ?? '').trim();
    if (!title || !comment) {
      res.status(400).json({ error: 'Titre et commentaire obligatoires.' });
      return;
    }

    const verifiedPurchase = dbStore.orders.some(
      (o) =>
        o.customerId === account.customerId &&
        o.status !== 'cancelled' &&
        o.status !== 'refunded' &&
        (o.paymentStatus === 'paid' || Boolean(o.cashOnDelivery)) &&
        o.items.some((i) => i.productId === product.id),
    );

    if (!verifiedPurchase) {
      res.status(403).json({
        error: 'Seuls les clients authentifiés ayant acheté ce produit peuvent laisser une note et un commentaire.',
      });
      return;
    }

    const review = {
      id: `rev-${crypto.randomUUID().slice(0, 8)}`,
      productId: product.id,
      customerId: account.customerId,
      authorName: account.name,
      rating,
      title,
      comment,
      verifiedPurchase: true,
      createdAt: new Date().toISOString(),
    };
    dbStore.reviews.unshift(review);

    const productReviews = dbStore.reviews.filter((r) => r.productId === product.id);
    const avg = productReviews.reduce((s, r) => s + r.rating, 0) / productReviews.length;
    product.rating = Number(avg.toFixed(1));
    product.reviewCount = productReviews.length;
    dbStore.save();

    res.status(201).json({ review });
  });

  router.get('/client/reviews', clientAuthGuard, (req: ClientAuthenticatedRequest, res) => {
    const reviews = dbStore.reviews.filter((r) => r.customerId === req.clientAccount!.customerId);
    res.json({ reviews });
  });

  router.get('/client/support', clientAuthGuard, (req: ClientAuthenticatedRequest, res) => {
    const tickets = dbStore.supportTickets.filter((t) => t.clientId === req.clientAccount!.id);
    res.json({ tickets });
  });

  router.get('/client/quotes', clientAuthGuard, (req: ClientAuthenticatedRequest, res) => {
    const quotes = dbStore.quoteRequests.filter((q) => q.clientId === req.clientAccount!.id);
    res.json({ quotes });
  });

  router.get('/client/b2b/quotes', clientAuthGuard, (req: ClientAuthenticatedRequest, res) => {
    const rfqs = dbStore.b2bRfqs.filter(
      (r) => r.clientId === req.clientAccount!.id || r.customerId === req.clientAccount!.customerId,
    );
    res.json({ rfqs });
  });

  router.get('/client/after-sales', clientAuthGuard, (req: ClientAuthenticatedRequest, res) => {
    const cases = dbStore.afterSalesCases.filter((c) => c.clientId === req.clientAccount!.id);
    res.json({ cases });
  });

  router.post('/client/after-sales', clientAuthGuard, (req: ClientAuthenticatedRequest, res) => {
    const account = req.clientAccount!;
    const body = req.body ?? {};
    const validTypes: AfterSalesCase['type'][] = ['return', 'exchange', 'repair', 'dispute'];
    const caseType = validTypes.includes(body.type) ? (body.type as AfterSalesCase['type']) : 'return';
    const result = dbStore.createAfterSalesCase({
      clientId: account.id,
      customerId: account.customerId,
      orderId: sanitizeText(body.orderId, 80),
      type: caseType,
      itemSummary: body.itemSummary ? sanitizeText(body.itemSummary, 300) : undefined,
      reason: sanitizeText(body.reason, 1000),
    });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(201).json({ afterSalesCase: result.afterSalesCase });
  });

  router.post('/client/after-sales/:id/messages', clientAuthGuard, (req: ClientAuthenticatedRequest, res) => {
    const account = req.clientAccount!;
    const result = dbStore.replyAfterSalesCase(
      String(req.params.id),
      account.id,
      account.name,
      sanitizeText(req.body?.body, 1500),
    );
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(201).json({ afterSalesCase: result.afterSalesCase });
  });

  router.post('/client/orders/:id/rate-delivery', clientAuthGuard, (req: ClientAuthenticatedRequest, res) => {
    const account = req.clientAccount!;
    const result = dbStore.rateOrderDelivery(
      String(req.params.id),
      account.customerId,
      Number(req.body?.rating ?? 5),
      sanitizeText(req.body?.comment, 800),
    );
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({ order: result.order });
  });

  router.get('/client/notifications', clientAuthGuard, (req: ClientAuthenticatedRequest, res) => {
    const notifications = dbStore.notifications.filter((n) => n.clientId === req.clientAccount!.id);
    res.json({ notifications });
  });

  router.post('/client/notifications/read-all', clientAuthGuard, (req: ClientAuthenticatedRequest, res) => {
    dbStore.notifications.forEach((n) => {
      if (n.clientId === req.clientAccount!.id) n.read = true;
    });
    dbStore.save();
    res.json({ ok: true });
  });

  router.get('/client/sessions', clientAuthGuard, (req: ClientAuthenticatedRequest, res) => {
    const sessions = dbStore.clientSessions
      .filter((s) => s.clientId === req.clientAccount!.id)
      .map((s) => ({ ...s, isCurrent: s.id === req.clientSessionId }));
    res.json({ sessions });
  });

  router.delete('/client/sessions/:id', clientAuthGuard, (req: ClientAuthenticatedRequest, res) => {
    const sess = dbStore.clientSessions.find(
      (s) => s.id === req.params.id && s.clientId === req.clientAccount!.id,
    );
    if (!sess) {
      res.status(404).json({ error: 'Session introuvable.' });
      return;
    }
    sess.revokedAt = new Date().toISOString();
    dbStore.save();
    res.json({ ok: true });
  });

  router.get('/client/library', clientAuthGuard, (req: ClientAuthenticatedRequest, res) => {
    const entries = dbStore.getClientDigitalLibrary(req.clientAccount!);
    const downloads = dbStore.downloadLogs.filter((d) => d.clientId === req.clientAccount!.id);
    res.json({ entries, downloads });
  });

  router.post('/client/library/:productId/progress', clientAuthGuard, (req: ClientAuthenticatedRequest, res) => {
    const account = req.clientAccount!;
    const entries = dbStore.getClientDigitalLibrary(account);
    const entry = entries.find((e) => e.productId === req.params.productId);
    if (!entry) {
      res.status(403).json({ error: 'Accès refusé : ce contenu numérique n’a pas été acheté.' });
      return;
    }

    const key = `${account.id}:${entry.productId}`;
    const curr = dbStore.digitalProgress.get(key) ?? { completedModuleIds: [] };
    const moduleId = req.body?.moduleId ? String(req.body.moduleId) : undefined;
    if (moduleId && req.body?.completed === true && !curr.completedModuleIds.includes(moduleId)) {
      curr.completedModuleIds.push(moduleId);
    }
    if (moduleId && typeof req.body?.playbackSeconds === 'number') {
      curr.lastVideoModuleId = moduleId;
      curr.lastPlaybackSeconds = Math.max(0, Math.round(req.body.playbackSeconds));
    }
    dbStore.digitalProgress.set(key, curr);
    dbStore.save();
    res.json({ entries: dbStore.getClientDigitalLibrary(account) });
  });

  router.get('/client/library/:productId/download/:moduleId', clientAuthGuard, (req: ClientAuthenticatedRequest, res) => {
    const account = req.clientAccount!;
    const entries = dbStore.getClientDigitalLibrary(account);
    const entry = entries.find((e) => e.productId === req.params.productId);
    if (!entry) {
      res.status(403).json({ error: 'Accès refusé : achat payé requis pour télécharger ce contenu.' });
      return;
    }
    const mod = entry.modules.find((m) => m.id === req.params.moduleId);
    if (!mod) {
      res.status(404).json({ error: 'Module ou fichier introuvable.' });
      return;
    }

    const cleanFileName = safeDownloadFileName(mod.downloadFileName);
    const log = {
      id: `dl-${crypto.randomUUID().slice(0, 8)}`,
      clientId: account.id,
      productId: entry.productId,
      moduleId: mod.id,
      fileName: cleanFileName,
      downloadedAt: new Date().toISOString(),
    };
    dbStore.downloadLogs.unshift(log);
    dbStore.save();

    const content = [
      `TECHBOUTIQUE — LICENCE NUMERIQUE NOMINATIVE`,
      `==========================================`,
      `Produit : ${entry.productName}`,
      `Boutique : ${entry.storeName}`,
      `Module : ${mod.title} (${mod.format.toUpperCase()} · ${mod.durationLabel})`,
      `Commande : ${entry.orderNumber}`,
      `Titulaire : ${account.name}`,
      `Date de téléchargement : ${log.downloadedAt}`,
      ``,
      `CONTENU / EXTRAIT DE TRAVAIL :`,
      mod.previewText,
    ].join('\n');

    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${cleanFileName}"`);
    res.send(content);
  });

  // =========================================================================
  // STAFF AUTHENTICATION (HttpOnly tb_session + Bearer + CSRF + Revocation)
  // =========================================================================

  router.post('/auth/login', (req, res) => {
    const email = sanitizeText(req.body?.email ?? '', 160).toLowerCase();
    const password = String(req.body?.password ?? '');
    if (!email || !password) {
      res.status(400).json({ error: 'Email et mot de passe requis.' });
      return;
    }

    const rateKey = `staff:${email}:${req.ip || 'local'}`;
    const limitCheck = checkLoginRateLimit(rateKey);
    if (!limitCheck.allowed) {
      res.status(429).json({
        error: `Trop de tentatives staff échouées. Réessayez dans ${limitCheck.retryAfterSec} seconde(s).`,
        retryAfterSec: limitCheck.retryAfterSec,
      });
      return;
    }

    const user = dbStore.staffUsers.find((u) => u.email.toLowerCase() === email);
    if (!user || !user.active || !verifyPassword(password, user.passwordHash)) {
      const failState = recordLoginFailure(rateKey);
      res.status(failState.blocked ? 429 : 401).json({
        error: failState.blocked
          ? 'Accès temporairement verrouillé suite à plusieurs tentatives incorrectes.'
          : `Identifiants invalides (${failState.remaining} essai(s) restant(s)).`,
      });
      return;
    }

    clearLoginFailures(rateKey);
    const staffSession = dbStore.createStaffSession(
      user,
      sanitizeText(req.headers['user-agent'] || 'Navigateur Back-Office', 64),
      req.ip || '127.0.0.1',
    );
    const token = signSessionToken({ userId: user.id, role: user.role, sessionId: staffSession.id });
    const csrfToken = crypto.randomBytes(24).toString('hex');

    res.cookie('tb_session', token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 8 * 3600 * 1000,
    });
    res.cookie('tb_csrf', csrfToken, {
      httpOnly: false,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 8 * 3600 * 1000,
    });

    res.json({
      user: sanitizeUser(user),
      token,
      csrfToken,
    });
  });

  router.post('/auth/demo-signin', (req, res) => {
    if (process.env.ALLOW_DEMO_AUTH !== 'true' || process.env.NODE_ENV === 'production') {
      res.status(403).json({ error: 'Connexion sans mot de passe désactivée par politique de sécurité.' });
      return;
    }
    const email = sanitizeText(req.body?.email ?? '', 160).toLowerCase();
    const user = dbStore.staffUsers.find((u) => u.email.toLowerCase() === email && u.active);
    if (!user) {
      res.status(404).json({ error: 'Profil introuvable.' });
      return;
    }

    const staffSession = dbStore.createStaffSession(user, 'Session Autorisée', req.ip || '127.0.0.1');
    const token = signSessionToken({ userId: user.id, role: user.role, sessionId: staffSession.id });
    const csrfToken = crypto.randomBytes(24).toString('hex');

    res.cookie('tb_session', token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 8 * 3600 * 1000,
    });
    res.cookie('tb_csrf', csrfToken, {
      httpOnly: false,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 8 * 3600 * 1000,
    });

    res.json({
      user: sanitizeUser(user),
      token,
      csrfToken,
    });
  });

  router.post('/auth/logout', (req, res) => {
    const cookies = parseCookies(req.headers.cookie);
    const token = req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice(7).trim()
      : cookies.tb_session;
    if (token) {
      const payload = verifySessionToken(token);
      if (payload?.sessionId) {
        dbStore.revokeStaffSession(payload.sessionId);
      }
    }
    res.clearCookie('tb_session', { path: '/' });
    res.clearCookie('tb_csrf', { path: '/' });
    res.json({ ok: true });
  });

  router.get('/auth/me', staffAuthGuard, (req: AuthenticatedRequest, res) => {
    res.json({ user: req.staffUser });
  });

  // =========================================================================
  // PROTECTED BACK-OFFICE & POS ROUTES
  // =========================================================================

  router.get('/categories', staffAuthGuard, requirePermissions('catalog.view'), (_req, res) => {
    res.json({ categories: dbStore.categories });
  });

  router.post('/categories', staffAuthGuard, requirePermissions('categories.manage'), (req: AuthenticatedRequest, res) => {
    const result = dbStore.createCategory(req.staffUser!, req.body ?? {});
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(201).json({ category: result.category });
  });

  router.put('/categories/:id', staffAuthGuard, requirePermissions('categories.manage'), (req: AuthenticatedRequest, res) => {
    const result = dbStore.updateCategory(req.staffUser!, String(req.params.id), req.body ?? {});
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({ category: result.category });
  });

  router.delete('/categories/:id', staffAuthGuard, requirePermissions('categories.manage'), (req: AuthenticatedRequest, res) => {
    const result = dbStore.deleteCategory(req.staffUser!, String(req.params.id));
    if (!result.ok) {
      res.status(409).json({ error: result.error });
      return;
    }
    res.json({ ok: true });
  });

  router.get('/products', staffAuthGuard, requirePermissions('catalog.view'), (req: AuthenticatedRequest, res) => {
    const actor = req.staffUser!;
    if (actor.role === 'SUPERADMIN') {
      res.status(403).json({ error: 'Le Superadmin ne gère pas le catalogue métier des boutiques.' });
      return;
    }
    const products = dbStore.products.filter((p) => canAccessStore(actor, p.storeId));
    const productIds = new Set(products.map((p) => p.id));
    const variants = dbStore.variants.filter((v) => productIds.has(v.productId));
    res.json({ products, variants });
  });

  router.post('/products', staffAuthGuard, requirePermissions('catalog.edit'), (req: AuthenticatedRequest, res) => {
    const actor = req.staffUser!;
    if (actor.role === 'SUPERADMIN') {
      res.status(403).json({ error: 'Le Superadmin ne crée pas de produits dans les boutiques.' });
      return;
    }
    const result = dbStore.createProduct(actor, req.body ?? {});
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(201).json({ product: result.product, variants: result.variants });
  });

  router.put('/products/:id', staffAuthGuard, requirePermissions('catalog.edit'), (req: AuthenticatedRequest, res) => {
    const actor = req.staffUser!;
    const idx = dbStore.products.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Produit introuvable.' });
      return;
    }
    const existing = dbStore.products[idx];
    if (!canAccessStore(actor, existing.storeId)) {
      res.status(403).json({ error: 'Accès boutique refusé.' });
      return;
    }
    const body = req.body ?? {};
    const nextPrice = body.price !== undefined ? Number(body.price) : existing.price;
    const nextTva = body.tvaRate !== undefined ? Number(body.tvaRate) : existing.tvaRate;
    if (!Number.isFinite(nextPrice) || nextPrice < 0) {
      res.status(400).json({ error: 'Prix produit invalide.' });
      return;
    }
    if (!Number.isFinite(nextTva) || nextTva < 0 || nextTva > 100) {
      res.status(400).json({ error: 'Taux de TVA invalide.' });
      return;
    }
    const validStatus = body.status === 'active' || body.status === 'draft' || body.status === 'archived'
      ? body.status
      : existing.status;

    dbStore.products[idx] = {
      ...existing,
      name: body.name ? sanitizeText(body.name, 160) : existing.name,
      brand: body.brand ? sanitizeText(body.brand, 100) : existing.brand,
      categoryId: body.categoryId ? sanitizeText(body.categoryId, 80) : existing.categoryId,
      price: nextPrice,
      tvaRate: nextTva,
      status: validStatus,
      published: body.published !== undefined ? Boolean(body.published) : existing.published,
      marketplaceVisible:
        body.marketplaceVisible !== undefined ? Boolean(body.marketplaceVisible) : existing.marketplaceVisible,
      channels: Array.isArray(body.channels) ? (body.channels as ChannelType[]) : existing.channels,
      description: body.description !== undefined ? sanitizeText(body.description, 2000) : existing.description,
      updatedAt: new Date().toISOString(),
    };
    dbStore.addAudit({
      entityType: 'product',
      entityId: existing.id,
      action: 'update',
      actorId: actor.id,
      actorName: actor.name,
      storeId: existing.storeId,
      summary: `Mise à jour produit ${dbStore.products[idx].name}`,
    });
    dbStore.save();
    res.json({ product: dbStore.products[idx] });
  });

  router.post(
    '/products/:id/duplicate',
    staffAuthGuard,
    requirePermissions('catalog.edit'),
    (req: AuthenticatedRequest, res) => {
      const result = dbStore.duplicateProduct(req.staffUser!, String(req.params.id));
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      res.status(201).json({ product: result.product, variants: result.variants });
    },
  );

  router.get('/stock', staffAuthGuard, requirePermissions('stock.view'), (req: AuthenticatedRequest, res) => {
    const actor = req.staffUser!;
    const stock = dbStore.stock.filter((s) => canAccessStore(actor, s.storeId));
    const movements = dbStore.stockMovements.filter((m) => canAccessStore(actor, m.storeId));
    res.json({ stock, movements });
  });

  router.post('/stock/movements', staffAuthGuard, requirePermissions('stock.edit'), (req: AuthenticatedRequest, res) => {
    const result = dbStore.recordStockMovement(req.staffUser!, req.body ?? {});
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(201).json(result);
  });

  router.get('/pos/sessions', staffAuthGuard, requirePermissions('pos.sell'), (req: AuthenticatedRequest, res) => {
    const actor = req.staffUser!;
    const sessions = dbStore.posSessions.filter((s) => canAccessStore(actor, s.storeId));
    res.json({ sessions });
  });

  router.post('/pos/sessions', staffAuthGuard, requirePermissions('pos.sell'), (req: AuthenticatedRequest, res) => {
    const actor = req.staffUser!;
    const storeId = String(req.body?.storeId || actor.storeIds[0] || '');
    if (!canAccessStore(actor, storeId)) {
      res.status(403).json({ error: 'Boutique non autorisée pour ouvrir une caisse.' });
      return;
    }
    const session = {
      id: `pos-sess-${crypto.randomUUID().slice(0, 8)}`,
      storeId,
      cashierId: actor.id,
      cashierName: actor.name,
      openedAt: new Date().toISOString(),
      closedAt: null,
      openingFloat: Math.max(0, Number(req.body?.openingFloat ?? 0)),
      closingFloat: null,
      salesCount: 0,
      totalCash: 0,
      totalCard: 0,
      totalMobileMoney: 0,
      totalCredit: 0,
      status: 'open' as const,
    };
    dbStore.posSessions.unshift(session);
    dbStore.addAudit({
      entityType: 'pos',
      entityId: session.id,
      action: 'session.open',
      actorId: actor.id,
      actorName: actor.name,
      storeId,
      summary: `Ouverture session caisse (${session.openingFloat} Ar)`,
    });
    dbStore.save();
    res.status(201).json({ session });
  });

  router.post('/pos/sessions/:id/close', staffAuthGuard, requirePermissions('pos.sell'), (req: AuthenticatedRequest, res) => {
    const session = dbStore.posSessions.find((s) => s.id === req.params.id);
    if (!session) {
      res.status(404).json({ error: 'Session de caisse introuvable.' });
      return;
    }
    if (!canAccessStore(req.staffUser!, session.storeId)) {
      res.status(403).json({ error: 'Accès boutique refusé.' });
      return;
    }
    session.status = 'closed';
    session.closedAt = new Date().toISOString();
    session.closingFloat = Number(req.body?.closingFloat ?? session.openingFloat + session.totalCash);
    dbStore.save();
    res.json({ session });
  });

  router.post('/pos/sales', staffAuthGuard, requirePermissions('pos.sell'), (req: AuthenticatedRequest, res) => {
    const actor = req.staffUser!;
    const body = req.body ?? {};
    const session = dbStore.posSessions.find((s) => s.id === body.sessionId && s.status === 'open');
    if (!session) {
      res.status(400).json({ error: 'Aucune session de caisse ouverte sélectionnée.' });
      return;
    }
    if (!canAccessStore(actor, session.storeId)) {
      res.status(403).json({ error: 'Accès boutique refusé.' });
      return;
    }

    const idempotencyKey = sanitizeText(body.idempotencyKey || crypto.randomUUID(), 120);
    const orderRes = dbStore.createOrder({
      idempotencyKey,
      customerId: body.customerId ? sanitizeText(body.customerId, 80) : undefined,
      customerName: sanitizeText(body.customerName || 'Client Comptoir', 140),
      customerPhone: sanitizeText(body.customerPhone || '', 50),
      deliveryMethod: 'pickup',
      deliveryAddress: 'Comptoir boutique',
      source: 'pos',
      items: Array.isArray(body.items) ? body.items : [],
    });

    if (!orderRes.ok) {
      res.status(400).json({ error: orderRes.error });
      return;
    }

    const method = (body.paymentMethod as PaymentMethod) || 'cash';
    const payRes = dbStore.confirmPayment({
      orderId: orderRes.order.id,
      idempotencyKey: `pay-${idempotencyKey}`,
      method,
      amount: orderRes.order.totalAmount,
      reference: `POS-${orderRes.order.orderNumber}`,
    });

    if (!payRes.ok) {
      res.status(400).json({ error: payRes.error });
      return;
    }

    if (!orderRes.deduplicated) {
      session.salesCount += 1;
      if (method === 'cash') session.totalCash += orderRes.order.totalAmount;
      if (method === 'card') session.totalCard += orderRes.order.totalAmount;
      if (method === 'mobile_money') session.totalMobileMoney += orderRes.order.totalAmount;
      if (method === 'credit') session.totalCredit += orderRes.order.totalAmount;

      dbStore.addAudit({
        entityType: 'pos',
        entityId: orderRes.order.id,
        action: 'sale',
        actorId: actor.id,
        actorName: actor.name,
        storeId: session.storeId,
        summary: `Vente POS ${orderRes.order.orderNumber} (${orderRes.order.totalAmount} Ar, ${method})`,
      });
      dbStore.save();
    }

    res.status(orderRes.deduplicated ? 200 : 201).json({
      order: payRes.order,
      payment: payRes.payment,
      session,
      deduplicated: orderRes.deduplicated,
    });
  });

  router.get('/customers', staffAuthGuard, requirePermissions('customers.view'), (_req, res) => {
    res.json({ customers: dbStore.customers.map(sanitizeCustomer) });
  });

  router.post('/customers', staffAuthGuard, requirePermissions('customers.edit'), (req: AuthenticatedRequest, res) => {
    const body = req.body ?? {};
    const name = sanitizeText(body.name, 140);
    if (!name) {
      res.status(400).json({ error: 'Le nom du client est obligatoire.' });
      return;
    }
    const customer: Customer = {
      id: `cust-${crypto.randomUUID().slice(0, 8)}`,
      type: body.type === 'business' ? 'business' : 'individual',
      name,
      email: sanitizeText(body.email, 160),
      phone: sanitizeText(body.phone, 50),
      addresses: Array.isArray(body.addresses) ? body.addresses : [],
      storeIds: Array.isArray(body.storeIds) ? body.storeIds : req.staffUser!.storeIds,
      status: body.status === 'inactive' || body.status === 'blocked' ? body.status : 'active',
      notes: sanitizeText(body.notes, 500),
      creditBalance: 0,
      totalSpent: 0,
      orderCount: 0,
      createdAt: new Date().toISOString(),
    };
    dbStore.customers.unshift(customer);
    dbStore.addAudit({
      entityType: 'customer',
      entityId: customer.id,
      action: 'create',
      actorId: req.staffUser!.id,
      actorName: req.staffUser!.name,
      storeId: null,
      summary: `Création client ${customer.name}`,
    });
    dbStore.save();
    res.status(201).json({ customer: sanitizeCustomer(customer) });
  });

  router.put('/customers/:id', staffAuthGuard, requirePermissions('customers.edit'), (req: AuthenticatedRequest, res) => {
    const idx = dbStore.customers.findIndex((c) => c.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Client introuvable.' });
      return;
    }
    const curr = dbStore.customers[idx];
    const body = req.body ?? {};
    // Whitelist editable fields strictly — never allow overwriting totalSpent, orderCount, creditBalance, id
    const validStatus =
      body.status === 'active' ||
      body.status === 'inactive' ||
      body.status === 'blocked' ||
      body.status === 'archived'
        ? body.status
        : curr.status;
    dbStore.customers[idx] = {
      ...curr,
      type: body.type === 'business' || body.type === 'individual' ? body.type : curr.type,
      name: typeof body.name === 'string' && body.name.trim() ? sanitizeText(body.name, 140) : curr.name,
      email: typeof body.email === 'string' ? sanitizeText(body.email, 160) : curr.email,
      phone: typeof body.phone === 'string' ? sanitizeText(body.phone, 50) : curr.phone,
      addresses: Array.isArray(body.addresses) ? body.addresses : curr.addresses,
      storeIds: Array.isArray(body.storeIds) ? body.storeIds.map(String) : curr.storeIds,
      status: validStatus,
      notes: typeof body.notes === 'string' ? sanitizeText(body.notes, 500) : curr.notes,
    };
    dbStore.addAudit({
      entityType: 'customer',
      entityId: curr.id,
      action: 'update',
      actorId: req.staffUser!.id,
      actorName: req.staffUser!.name,
      storeId: null,
      summary: `Mise à jour fiche client ${dbStore.customers[idx].name}`,
    });
    dbStore.save();
    res.json({ customer: sanitizeCustomer(dbStore.customers[idx]) });
  });

  router.get('/customers/duplicates', staffAuthGuard, requirePermissions('customers.view'), (_req, res) => {
    res.json({ duplicates: dbStore.findCustomerDuplicates() });
  });

  router.post('/customers/merge', staffAuthGuard, requirePermissions('customers.edit'), (req: AuthenticatedRequest, res) => {
    const result = dbStore.mergeCustomers(
      req.staffUser!,
      String(req.body?.primaryId ?? ''),
      String(req.body?.duplicateId ?? ''),
    );
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({ customer: result.customer });
  });

  router.get('/orders', staffAuthGuard, requirePermissions('orders.view'), (req: AuthenticatedRequest, res) => {
    const actor = req.staffUser!;
    const orders = dbStore.orders.filter((o) =>
      actor.role === 'SUPERADMIN'
        ? true
        : o.storeAllocations.some((alloc) => canAccessStore(actor, alloc.storeId)),
    );
    res.json({ orders, payments: dbStore.payments });
  });

  router.patch('/orders/:id/status', staffAuthGuard, requirePermissions('orders.manage'), (req: AuthenticatedRequest, res) => {
    const result = dbStore.updateOrderStatus(
      req.staffUser!,
      String(req.params.id),
      String(req.body?.status ?? '') as Order['status'],
    );
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json(result);
  });

  router.post('/orders/:id/payment', staffAuthGuard, requirePermissions('orders.manage'), (req: AuthenticatedRequest, res) => {
    const result = dbStore.confirmPayment({
      orderId: String(req.params.id),
      idempotencyKey: sanitizeText(req.body?.idempotencyKey || crypto.randomUUID(), 120),
      method: (req.body?.method as PaymentMethod) || 'card',
      amount: Number(req.body?.amount ?? 0),
      reference: req.body?.reference ? sanitizeText(req.body.reference, 120) : undefined,
    });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json(result);
  });

  router.post('/orders/:id/refund', staffAuthGuard, requirePermissions('orders.manage'), (req: AuthenticatedRequest, res) => {
    const result = dbStore.refundOrder(
      req.staffUser!,
      String(req.params.id),
      sanitizeText(req.body?.reason ?? 'Retour client', 200),
    );
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json(result);
  });

  // =========================================================================
  // SUPERADMIN ROUTES (Stores & Subscriptions)
  // =========================================================================

  router.get('/stores', staffAuthGuard, requirePermissions('stores.manage'), (_req, res) => {
    res.json({ stores: dbStore.stores });
  });

  router.post('/stores', staffAuthGuard, requirePermissions('stores.manage'), (req: AuthenticatedRequest, res) => {
    const body = req.body ?? {};
    const name = sanitizeText(body.name, 140);
    if (!name) {
      res.status(400).json({ error: 'Nom de boutique requis.' });
      return;
    }
    const slug = slugify(body.slug || name);
    if (dbStore.stores.some((s) => s.slug === slug)) {
      res.status(400).json({ error: 'Ce slug boutique existe déjà.' });
      return;
    }
    const store = {
      id: `store-${crypto.randomUUID().slice(0, 8)}`,
      slug,
      name,
      city: sanitizeText(body.city || 'Antananarivo', 100),
      specialty: sanitizeText(body.specialty || 'Commerce multi-catégories', 140),
      description: sanitizeText(body.description || '', 1000),
      status: 'active' as const,
      image: dbStore.stores[0].image,
      subscriptionPlan: (body.subscriptionPlan as 'starter' | 'pro' | 'enterprise') || 'pro',
      createdAt: new Date().toISOString(),
    };
    dbStore.stores.push(store);
    dbStore.subscriptions.push({
      id: `sub-${crypto.randomUUID().slice(0, 8)}`,
      storeId: store.id,
      storeName: store.name,
      plan: store.subscriptionPlan,
      monthlyFee: store.subscriptionPlan === 'enterprise' ? 320000 : store.subscriptionPlan === 'pro' ? 150000 : 75000,
      status: 'active',
      renewalDate: '2026-12-31',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    dbStore.addAudit({
      entityType: 'store',
      entityId: store.id,
      action: 'create',
      actorId: req.staffUser!.id,
      actorName: req.staffUser!.name,
      storeId: store.id,
      summary: `Création boutique ${store.name} par Superadmin`,
    });
    dbStore.save();
    res.status(201).json({ store });
  });

  router.get('/subscriptions', staffAuthGuard, requirePermissions('subscriptions.manage'), (_req, res) => {
    res.json({ subscriptions: dbStore.subscriptions });
  });

  router.put('/subscriptions/:id', staffAuthGuard, requirePermissions('subscriptions.manage'), (req, res) => {
    const idx = dbStore.subscriptions.findIndex((s) => s.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Abonnement introuvable.' });
      return;
    }
    const curr = dbStore.subscriptions[idx];
    const body = req.body ?? {};
    const validPlan =
      body.plan === 'starter' || body.plan === 'pro' || body.plan === 'enterprise' ? body.plan : curr.plan;
    const validStatus =
      body.status === 'active' || body.status === 'past_due' || body.status === 'suspended'
        ? body.status
        : curr.status;
    const nextFee = body.monthlyFee !== undefined ? Number(body.monthlyFee) : curr.monthlyFee;
    if (!Number.isFinite(nextFee) || nextFee < 0) {
      res.status(400).json({ error: 'Montant mensuel invalide.' });
      return;
    }
    dbStore.subscriptions[idx] = {
      ...curr,
      plan: validPlan,
      status: validStatus,
      monthlyFee: nextFee,
      renewalDate: typeof body.renewalDate === 'string' && body.renewalDate.trim() ? sanitizeText(body.renewalDate, 40) : curr.renewalDate,
    };
    dbStore.save();
    res.json({ subscription: dbStore.subscriptions[idx] });
  });

  // =========================================================================
  // USERS, REPORTS & AUDIT
  // =========================================================================

  router.get('/users', staffAuthGuard, requirePermissions('users.manage'), (req: AuthenticatedRequest, res) => {
    const actor = req.staffUser!;
    const users = dbStore.staffUsers
      .filter((u) => (actor.role === 'SUPERADMIN' ? true : u.role !== 'SUPERADMIN'))
      .map(sanitizeUser);
    res.json({ users });
  });

  router.post('/users', staffAuthGuard, requirePermissions('users.manage'), (req: AuthenticatedRequest, res) => {
    const actor = req.staffUser!;
    const body = req.body ?? {};
    const validRoles: StaffRole[] = ['SUPERADMIN', 'ADMIN', 'MANAGER', 'CASHIER'];
    const role = validRoles.includes(body.role as StaffRole) ? (body.role as StaffRole) : 'CASHIER';
    if (actor.role !== 'SUPERADMIN' && (role === 'SUPERADMIN' || role === 'ADMIN')) {
      res.status(403).json({ error: 'Seul le Superadmin peut créer des administrateurs de boutique.' });
      return;
    }
    const email = sanitizeText(body.email, 160).toLowerCase();
    if (!email || !email.includes('@') || dbStore.staffUsers.some((u) => u.email.toLowerCase() === email)) {
      res.status(400).json({ error: 'Email invalide ou déjà utilisé.' });
      return;
    }
    const password = String(body.password ?? '');
    const strength = validatePasswordStrength(password);
    if (!strength.ok) {
      res.status(400).json({ error: strength.error });
      return;
    }
    const newUser = {
      id: `usr-${crypto.randomUUID().slice(0, 8)}`,
      name: sanitizeText(body.name, 120) || email,
      email,
      role,
      storeIds: Array.isArray(body.storeIds) ? body.storeIds.map(String) : actor.storeIds,
      permissions: ROLE_PERMISSIONS[role],
      active: true,
      passwordHash: hashPassword(password),
    };
    dbStore.staffUsers.push(newUser);
    dbStore.addAudit({
      entityType: 'user',
      entityId: newUser.id,
      action: 'create',
      actorId: actor.id,
      actorName: actor.name,
      storeId: null,
      summary: `Création compte ${newUser.email} (${newUser.role})`,
    });
    dbStore.save();
    res.status(201).json({ user: sanitizeUser(newUser) });
  });

  router.get('/reports/summary', staffAuthGuard, requirePermissions('reports.view'), (_req, res) => {
    dbStore.releaseExpiredReservations();
    const paidOrders = dbStore.orders.filter((o) => o.paymentStatus === 'paid');
    const revenueTotal = paidOrders.reduce((sum, o) => sum + o.totalAmount, 0);
    const avgBasket = paidOrders.length > 0 ? Math.round(revenueTotal / paidOrders.length) : 0;
    const lowStockCount = dbStore.stock.filter((s) => s.available <= s.alertThreshold).length;
    const activeStores = dbStore.stores.filter((s) => s.status === 'active');
    const avgStoreResponseRate = activeStores.length
      ? Number(
          (
            activeStores.reduce((sum, s) => sum + (s.responseRate ?? 95), 0) / activeStores.length
          ).toFixed(1),
        )
      : 95;
    res.json({
      storesCount: dbStore.stores.length,
      categoriesCount: dbStore.categories.length,
      productsCount: dbStore.products.length,
      variantsCount: dbStore.variants.length,
      ordersCount: dbStore.orders.length,
      customersCount: dbStore.customers.length,
      revenueTotal,
      avgBasket,
      lowStockCount,
      searchAnalytics: dbStore.getSearchAnalyticsSummary(),
      avgStoreResponseRate,
      activeReservationsCount: dbStore.stockReservations.length,
      afterSalesOpenCount: dbStore.afterSalesCases.filter(
        (c) => c.status !== 'resolved' && c.status !== 'rejected',
      ).length,
      b2bRfqsCount: dbStore.b2bRfqs.length,
    });
  });

  // =========================================================================
  // PROMOTIONS CALENDAR & FLASH SALES (Admin / Superadmin / Manager view)
  // =========================================================================

  router.get('/promotions', staffAuthGuard, requirePermissions('reports.view'), (req: AuthenticatedRequest, res) => {
    const promotions = dbStore.listPromoCampaigns(req.staffUser!);
    res.json({ promotions });
  });

  router.post('/promotions', staffAuthGuard, requirePermissions('settings.edit'), (req: AuthenticatedRequest, res) => {
    const result = dbStore.createPromoCampaign(req.staffUser!, (req.body ?? {}) as Record<string, unknown>);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(201).json({ promotion: result.promotion });
  });

  router.put('/promotions/:id', staffAuthGuard, requirePermissions('settings.edit'), (req: AuthenticatedRequest, res) => {
    const result = dbStore.updatePromoCampaign(
      req.staffUser!,
      String(req.params.id),
      (req.body ?? {}) as Record<string, unknown>,
    );
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ promotion: result.promotion });
  });

  router.delete(
    '/promotions/:id',
    staffAuthGuard,
    requirePermissions('settings.edit'),
    (req: AuthenticatedRequest, res) => {
      const result = dbStore.deletePromoCampaign(req.staffUser!, String(req.params.id));
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json({ ok: true });
    },
  );

  router.get('/audit', staffAuthGuard, requirePermissions('reports.view'), (_req, res) => {
    res.json({ logs: dbStore.auditLogs });
  });

  return router;
}

export function createApiApp(): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use('/api/v1', createApiRouter());
  return app;
}
