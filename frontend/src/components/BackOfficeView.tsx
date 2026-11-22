import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Archive,
  BarChart3,
  Boxes,
  CalendarDays,
  CheckCircle2,
  Copy,
  CreditCard,
  Download,
  Eye,
  FolderTree,
  Layers,
  LogOut,
  Menu,
  Package,
  Plus,
  RefreshCw,
  Search,
  Shield,
  ShoppingCart,
  Store as StoreIcon,
  Users,
  X,
} from 'lucide-react';
import {
  categorySupportsSizes,
  formatAriary,
  getEffectiveCategoryAttributes,
  hasPermission,
  slugify,
  validateCategoryDeletion,
} from '../../../shared/rules.ts';
import type {
  AuditLog,
  CatalogSnapshot,
  Category,
  CategoryStatus,
  Customer,
  Order,
  OrderStatus,
  PosSession,
  Product,
  ProductVariant,
  PromoCampaign,
  PublicStaffUser,
  SearchAnalyticsSummary,
  StaffRole,
  StockMovement,
  StockRecord,
  Store,
  SubscriptionRecord,
} from '../../../shared/types.ts';
import { apiRequest, setAuthToken } from '../lib/api.ts';
import { DashCapsuleBarChartCard, DashLineChartCard, DashTrendAreaCard } from './DashboardWidgets.tsx';
import { PromoCalendar } from './PromoCalendar.tsx';
import { StaffLoginGate } from './StaffLoginGate.tsx';

interface BackOfficeViewProps {
  snapshot: CatalogSnapshot;
  staffUser: PublicStaffUser | null;
  initialSection?: string;
  onAuthenticated: (user: PublicStaffUser) => void;
  onLogout: () => void;
  onRefreshSnapshot: () => Promise<void>;
}

type ModuleId =
  | 'dashboard'
  | 'categories'
  | 'products'
  | 'stock'
  | 'orders'
  | 'promotions'
  | 'customers'
  | 'pos_reports'
  | 'users'
  | 'stores'
  | 'subscriptions'
  | 'audit';

export const BackOfficeView: React.FC<BackOfficeViewProps> = ({
  snapshot,
  staffUser,
  initialSection,
  onAuthenticated,
  onLogout,
  onRefreshSnapshot,
}) => {
  const [activeModule, setActiveModule] = useState<ModuleId>((initialSection as ModuleId) || 'dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [variants, setVariants] = useState<ProductVariant[]>([]);
  const [stock, setStock] = useState<StockRecord[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [duplicates, setDuplicates] = useState<{ primary: Customer; duplicate: Customer; reason: string }[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [users, setUsers] = useState<PublicStaffUser[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [posSessions, setPosSessions] = useState<PosSession[]>([]);
  const [promotions, setPromotions] = useState<PromoCampaign[]>([]);
  const [loading, setLoading] = useState(false);
  const [bannerMsg, setBannerMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadBackOfficeData = useCallback(async () => {
    if (!staffUser) return;
    setLoading(true);
    try {
      const tasks: Promise<void>[] = [];

      if (hasPermission(staffUser, 'catalog.view')) {
        tasks.push(
          apiRequest<{ categories: Category[] }>('/categories').then((r) => setCategories(r.categories)),
        );
        if (staffUser.role !== 'SUPERADMIN') {
          tasks.push(
            apiRequest<{ products: Product[]; variants: ProductVariant[] }>('/products').then((r) => {
              setProducts(r.products);
              setVariants(r.variants);
            }),
          );
        }
      }

      if (hasPermission(staffUser, 'stock.view')) {
        tasks.push(
          apiRequest<{ stock: StockRecord[]; movements: StockMovement[] }>('/stock').then((r) => {
            setStock(r.stock);
            setMovements(r.movements);
          }),
        );
      }

      if (hasPermission(staffUser, 'customers.view')) {
        tasks.push(
          apiRequest<{ customers: Customer[] }>('/customers').then((r) => setCustomers(r.customers)),
          apiRequest<{ duplicates: { primary: Customer; duplicate: Customer; reason: string }[] }>(
            '/customers/duplicates',
          ).then((r) => setDuplicates(r.duplicates)),
        );
      }

      if (hasPermission(staffUser, 'orders.view')) {
        tasks.push(apiRequest<{ orders: Order[] }>('/orders').then((r) => setOrders(r.orders)));
      }

      if (hasPermission(staffUser, 'pos.sell')) {
        tasks.push(apiRequest<{ sessions: PosSession[] }>('/pos/sessions').then((r) => setPosSessions(r.sessions)));
      }

      if (hasPermission(staffUser, 'users.manage')) {
        tasks.push(apiRequest<{ users: PublicStaffUser[] }>('/users').then((r) => setUsers(r.users)));
      }

      if (hasPermission(staffUser, 'stores.manage')) {
        tasks.push(apiRequest<{ stores: Store[] }>('/stores').then((r) => setStores(r.stores)));
      }

      if (hasPermission(staffUser, 'subscriptions.manage')) {
        tasks.push(
          apiRequest<{ subscriptions: SubscriptionRecord[] }>('/subscriptions').then((r) =>
            setSubscriptions(r.subscriptions),
          ),
        );
      }

      if (hasPermission(staffUser, 'reports.view')) {
        tasks.push(
          apiRequest<{ logs: AuditLog[] }>('/audit').then((r) => setAuditLogs(r.logs)),
          apiRequest<{ promotions: PromoCampaign[] }>('/promotions').then((r) => setPromotions(r.promotions)),
        );
      }

      await Promise.all(tasks);
    } catch (err) {
      setBannerMsg({ type: 'err', text: err instanceof Error ? err.message : 'Erreur chargement back-office.' });
    } finally {
      setLoading(false);
    }
  }, [staffUser]);

  useEffect(() => {
    void loadBackOfficeData();
  }, [loadBackOfficeData]);

  const navItems = useMemo(() => {
    if (!staffUser) return [];
    const items: { id: ModuleId; label: string; icon: React.ComponentType<{ className?: string }>; isSuperadmin?: boolean }[] = [
      { id: 'dashboard', label: 'Tableau de bord', icon: BarChart3 },
    ];

    if (staffUser.role !== 'SUPERADMIN' && hasPermission(staffUser, 'catalog.view')) {
      items.push({ id: 'categories', label: 'Catégories', icon: FolderTree });
      items.push({ id: 'products', label: 'Produits & Variantes', icon: Package });
    }
    if (staffUser.role !== 'SUPERADMIN' && hasPermission(staffUser, 'stock.view')) {
      items.push({ id: 'stock', label: 'Stocks & Mouvements', icon: Boxes });
    }
    if (hasPermission(staffUser, 'orders.view')) {
      items.push({ id: 'orders', label: 'Commandes & Paiements', icon: ShoppingCart });
    }
    if (hasPermission(staffUser, 'reports.view')) {
      items.push({ id: 'promotions', label: 'Promotions', icon: CalendarDays });
    }
    if (hasPermission(staffUser, 'customers.view')) {
      items.push({ id: 'customers', label: 'CRM Clients', icon: Users });
    }
    if (hasPermission(staffUser, 'pos.sell') || hasPermission(staffUser, 'reports.view')) {
      items.push({ id: 'pos_reports', label: 'Caisse & Rapports', icon: CreditCard });
    }
    if (hasPermission(staffUser, 'users.manage')) {
      items.push({ id: 'users', label: 'Utilisateurs & Rôles', icon: Shield });
    }
    // Strictly hidden for store ADMIN / MANAGER / CASHIER — visible ONLY to SUPERADMIN
    if (staffUser.role === 'SUPERADMIN' && hasPermission(staffUser, 'stores.manage')) {
      items.push({ id: 'stores', label: 'Boutiques (Superadmin)', icon: StoreIcon, isSuperadmin: true });
    }
    if (staffUser.role === 'SUPERADMIN' && hasPermission(staffUser, 'subscriptions.manage')) {
      items.push({ id: 'subscriptions', label: 'Abonnements (Superadmin)', icon: Layers, isSuperadmin: true });
    }
    if (hasPermission(staffUser, 'reports.view')) {
      items.push({ id: 'audit', label: 'Audit & Système', icon: Archive });
    }
    return items;
  }, [staffUser]);

  if (!staffUser) {
    return (
      <StaffLoginGate
        title="Back-Office TechBoutique"
        subtitle="Accès sécurisé par rôle et permissions explicites."
        onAuthenticated={onAuthenticated}
      />
    );
  }

  async function handleLogout() {
    await apiRequest('/auth/logout', { method: 'POST' }).catch(() => undefined);
    setAuthToken(null);
    onLogout();
  }

  const isSuperadmin = staffUser.role === 'SUPERADMIN';
  const isEmployeeRole = staffUser.role === 'CASHIER' || staffUser.role === 'MANAGER';
  const staffInitials = staffUser.name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <div className="tb-dash-canvas min-h-[calc(100vh-65px)] px-3 py-6 sm:px-6 lg:px-8">
      <div className="tb-dash-shell mx-auto max-w-[1400px] p-4 sm:p-7 space-y-6">
        {/* Top 3-Zone Workspace Header (Youcare-inspired) */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E8EDF5] pb-5 dark:border-slate-800">
          <div className="flex items-center gap-3 shrink-0">
            <span
              className={`flex h-9 w-9 items-center justify-center rounded-2xl text-white shadow-sm ${
                isSuperadmin ? 'bg-[#6D28D9]' : 'bg-[#3B6AF7]'
              }`}
            >
              <Shield className="h-4 w-4" />
            </span>
            <div className="leading-tight">
              <span className="block font-display text-sm font-bold tracking-tight text-[#0A2540] dark:text-slate-100 whitespace-nowrap">
                {isEmployeeRole ? 'Espace Employé' : 'Console Admin'}
              </span>
              <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
                {staffUser.role}
              </span>
            </div>
          </div>

          {/* Desktop Capsule Navigation */}
          <nav
            aria-label="Modules Back-Office"
            className="hidden lg:flex flex-wrap items-center gap-1 rounded-full bg-[#F3F6FB] p-1 dark:bg-slate-800/90"
          >
            {navItems.slice(0, 6).map((item) => {
              const active = activeModule === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveModule(item.id)}
                  className={`whitespace-nowrap shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all ${
                    active
                      ? item.isSuperadmin
                        ? 'bg-[#6D28D9] text-white shadow-[0_6px_18px_rgba(109,40,217,0.3)]'
                        : 'tb-dash-pill-active'
                      : 'text-slate-600 hover:bg-white hover:text-[#0A2540] dark:text-slate-300 dark:hover:bg-slate-900 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Menu Back-Office"
              className="flex h-9 items-center gap-1.5 rounded-full border border-[#E8EDF5] bg-white px-3 text-xs font-semibold text-[#0A2540] lg:hidden dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              <Menu className="h-4 w-4 text-[#3B6AF7]" />
              Modules
            </button>
            <button
              type="button"
              onClick={() => void loadBackOfficeData()}
              aria-label="Actualiser les données"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E8EDF5] bg-white text-slate-600 transition-colors hover:border-[#DBEAFE] hover:text-[#2563EB] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-blue-500"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin text-[#3B6AF7]' : ''}`} />
            </button>
            <div
              title={staffUser.name}
              className={`flex h-9 w-9 items-center justify-center rounded-full font-display text-xs font-bold ${
                isSuperadmin
                  ? 'bg-[#6D28D9]/15 text-[#6D28D9] dark:bg-violet-950/70 dark:text-violet-300'
                  : 'bg-[#DBEAFE] text-[#2563EB] dark:bg-blue-950/70 dark:text-blue-300'
              }`}
            >
              {staffInitials || 'BO'}
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-full border border-[#E8EDF5] bg-white px-3.5 py-2 text-xs font-semibold text-[#0A2540] transition-colors hover:border-[#DC2626]/40 hover:text-[#DC2626] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              <LogOut className="h-3.5 w-3.5" />
              Déconnexion
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="grid grid-cols-2 gap-2 rounded-2xl border border-[#E8EDF5] bg-white p-3 lg:hidden dark:border-slate-800 dark:bg-slate-900">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveModule(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`rounded-full px-3 py-2 text-left text-xs font-semibold ${
                  activeModule === item.id
                    ? item.isSuperadmin
                      ? 'bg-[#6D28D9] text-white'
                      : 'tb-dash-pill-active'
                    : 'bg-[#F4F7FC] text-[#0A2540] dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}

        {/* Greeting & Secondary Action Toolbar */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight text-[#0A2540] sm:text-[32px] dark:text-white">
                Bonjour,{' '}
                <span className={isSuperadmin ? 'text-[#6D28D9] dark:text-violet-400' : 'text-[#3B6AF7] dark:text-blue-400'}>
                  {staffUser.name}!
                </span>
              </h1>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {isSuperadmin
                  ? 'Supervision multi-boutiques · Abonnements · Audit système'
                  : isEmployeeRole
                    ? 'Suivi quotidien des opérations, ventes et préparation des colis'
                    : 'Pilotage boutique, catalogue, commandes et équipe'}
              </p>
            </div>
            {isSuperadmin && hasPermission(staffUser, 'stores.manage') ? (
              <button
                type="button"
                onClick={() => setActiveModule('stores')}
                className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-full bg-[#6D28D9] px-5 py-2.5 text-xs font-semibold text-white shadow-[0_8px_20px_rgba(109,40,217,0.28)] transition-all hover:bg-[#5B21B6]"
              >
                <Plus className="h-3.5 w-3.5" />
                Gérer les boutiques
              </button>
            ) : hasPermission(staffUser, 'catalog.view') ? (
              <button
                type="button"
                onClick={() => setActiveModule('products')}
                className="tb-dash-pill-active inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 px-5 py-2.5 text-xs font-semibold"
              >
                <Plus className="h-3.5 w-3.5" />
                Catalogue &amp; Produits
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setActiveModule('orders')}
                className="tb-dash-pill-active inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 px-5 py-2.5 text-xs font-semibold"
              >
                <ShoppingCart className="h-3.5 w-3.5" />
                Voir les commandes
              </button>
            )}
          </div>

          {/* All Available Role Modules Filter Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeModule === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveModule(item.id)}
                    className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-full border px-3.5 py-1.5 transition-colors ${
                      active
                        ? item.isSuperadmin
                          ? 'border-[#6D28D9] bg-[#6D28D9]/10 font-semibold text-[#6D28D9] dark:border-violet-500 dark:bg-violet-950/60 dark:text-violet-300'
                          : 'border-[#3B6AF7] bg-[#EFF6FF] font-semibold text-[#3B6AF7] dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-300'
                        : 'border-[#E8EDF5] bg-white text-slate-600 hover:border-[#DBEAFE] hover:text-[#0A2540] dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {bannerMsg && (
          <div
            className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-sm font-medium ${
              bannerMsg.type === 'ok'
                ? 'border-[#22C55E]/40 bg-emerald-50 text-[#16A34A] dark:bg-emerald-950/50 dark:text-emerald-300'
                : 'border-[#EF4444]/40 bg-red-50 text-[#DC2626] dark:bg-red-950/50 dark:text-red-300'
            }`}
          >
            <span>{bannerMsg.text}</span>
            <button type="button" onClick={() => setBannerMsg(null)} aria-label="Fermer le message">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {loading && (
          <div className="rounded-2xl border border-[#DBEAFE] bg-[#EFF6FF] px-4 py-2.5 text-xs font-medium text-[#2563EB] dark:border-blue-900/50 dark:bg-blue-950/50 dark:text-blue-300">
            Synchronisation des données back-office...
          </div>
        )}

        {activeModule === 'dashboard' && (
          <DashboardSection
            staffUser={staffUser}
            snapshot={snapshot}
            products={products}
            stock={stock}
            orders={orders}
            customers={customers}
            users={users}
            promotions={promotions}
            canManagePromotions={hasPermission(staffUser, 'settings.edit')}
            onReloadPromotions={loadBackOfficeData}
            onNotify={setBannerMsg}
            onSelectModule={setActiveModule}
          />
        )}

        {activeModule === 'categories' && (
          <CategoriesSection
            categories={categories}
            products={products.length ? products : snapshot.products}
            canManage={hasPermission(staffUser, 'categories.manage')}
            onReload={async () => {
              await Promise.all([loadBackOfficeData(), onRefreshSnapshot()]);
            }}
            onNotify={setBannerMsg}
          />
        )}

        {activeModule === 'products' && (
          <ProductsSection
            staffUser={staffUser}
            stores={snapshot.stores}
            categories={categories.length ? categories : snapshot.categories}
            products={products}
            variants={variants}
            canEdit={hasPermission(staffUser, 'catalog.edit')}
            onReload={async () => {
              await Promise.all([loadBackOfficeData(), onRefreshSnapshot()]);
            }}
            onNotify={setBannerMsg}
          />
        )}

        {activeModule === 'stock' && (
          <StockSection
            stock={stock}
            movements={movements}
            products={products.length ? products : snapshot.products}
            variants={variants.length ? variants : snapshot.variants}
            stores={snapshot.stores}
            canEdit={hasPermission(staffUser, 'stock.edit')}
            onReload={async () => {
              await Promise.all([loadBackOfficeData(), onRefreshSnapshot()]);
            }}
            onNotify={setBannerMsg}
          />
        )}

        {activeModule === 'orders' && (
          <OrdersSection
            orders={orders}
            canManage={hasPermission(staffUser, 'orders.manage')}
            onReload={async () => {
              await Promise.all([loadBackOfficeData(), onRefreshSnapshot()]);
            }}
            onNotify={setBannerMsg}
          />
        )}

        {activeModule === 'promotions' && hasPermission(staffUser, 'reports.view') && (
          <PromoCalendar
            promotions={promotions}
            stores={stores.length ? stores : snapshot.stores}
            staffUser={staffUser}
            canManage={hasPermission(staffUser, 'settings.edit')}
            onReload={loadBackOfficeData}
            onNotify={setBannerMsg}
          />
        )}

        {activeModule === 'customers' && (
          <CustomersSection
            customers={customers}
            duplicates={duplicates}
            canEdit={hasPermission(staffUser, 'customers.edit')}
            onReload={loadBackOfficeData}
            onNotify={setBannerMsg}
          />
        )}

        {activeModule === 'pos_reports' && <PosReportsSection sessions={posSessions} orders={orders} />}

        {activeModule === 'users' && (
          <UsersSection
            staffUser={staffUser}
            users={users}
            stores={snapshot.stores}
            onReload={loadBackOfficeData}
            onNotify={setBannerMsg}
          />
        )}

        {activeModule === 'stores' && staffUser.role === 'SUPERADMIN' && (
          <SuperadminStoresSection
            stores={stores}
            onReload={async () => {
              await Promise.all([loadBackOfficeData(), onRefreshSnapshot()]);
            }}
            onNotify={setBannerMsg}
          />
        )}

        {activeModule === 'subscriptions' && staffUser.role === 'SUPERADMIN' && (
          <SuperadminSubscriptionsSection subscriptions={subscriptions} onReload={loadBackOfficeData} />
        )}

        {activeModule === 'audit' && <AuditSection logs={auditLogs} />}
      </div>
    </div>
  );
};

/* ============================================================================
 * SUB-MODULES
 * ========================================================================== */

const DashboardSection: React.FC<{
  staffUser: PublicStaffUser;
  snapshot: CatalogSnapshot;
  products: Product[];
  stock: StockRecord[];
  orders: Order[];
  customers: Customer[];
  users: PublicStaffUser[];
  promotions: PromoCampaign[];
  canManagePromotions: boolean;
  onReloadPromotions: () => Promise<void>;
  onNotify: (msg: { type: 'ok' | 'err'; text: string }) => void;
  onSelectModule: (m: ModuleId) => void;
}> = ({
  staffUser,
  snapshot,
  products,
  stock,
  orders,
  customers,
  users,
  promotions,
  canManagePromotions,
  onReloadPromotions,
  onNotify,
  onSelectModule,
}) => {
  const [spotIdx, setSpotIdx] = useState(0);
  const [channelFilter, setChannelFilter] = useState<'all' | 'marketplace' | 'pos' | 'b2b'>('all');
  const [storeFilter, setStoreFilter] = useState<string>('all');
  const [dashQuery, setDashQuery] = useState('');
  const [rosterTab, setRosterTab] = useState<'stores' | 'team'>('stores');

  const isSuperadmin = staffUser.role === 'SUPERADMIN';

  const scopedStores = useMemo(
    () => (isSuperadmin ? snapshot.stores : snapshot.stores.filter((s) => staffUser.storeIds.includes(s.id))),
    [isSuperadmin, snapshot.stores, staffUser.storeIds],
  );

  const filteredOrders = useMemo(() => {
    const q = dashQuery.trim().toLowerCase();
    return orders.filter((o) => {
      if (channelFilter !== 'all' && o.source !== channelFilter) return false;
      if (storeFilter !== 'all' && !o.storeAllocations.some((a) => a.storeId === storeFilter)) return false;
      if (q) {
        const hay = `${o.orderNumber} ${o.customerName} ${o.storeAllocations.map((a) => a.storeName).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [orders, channelFilter, storeFilter, dashQuery]);

  const scopedStock = useMemo(() => {
    if (storeFilter === 'all') return stock;
    return stock.filter((s) => s.storeId === storeFilter);
  }, [stock, storeFilter]);

  const lowStock = scopedStock.filter((s) => s.available <= s.alertThreshold).length;
  const healthyStockPct =
    scopedStock.length > 0 ? Math.round(((scopedStock.length - lowStock) / scopedStock.length) * 100) : 100;
  const paidOrders = filteredOrders.filter((o) => o.paymentStatus === 'paid');
  const pendingOrders = filteredOrders.filter((o) => o.paymentStatus !== 'paid');
  const paidRatePct = filteredOrders.length > 0 ? Math.round((paidOrders.length / filteredOrders.length) * 100) : 100;
  const fulfilledCount = filteredOrders.filter(
    (o) => o.status === 'ready' || o.status === 'completed',
  ).length;
  const fulfillmentPct = filteredOrders.length > 0 ? Math.round((fulfilledCount / filteredOrders.length) * 100) : 0;
  const paidRevenue = paidOrders.reduce((s, o) => s + o.totalAmount, 0);

  const initials = staffUser.name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  const spotlightCards = [
    {
      tag: isSuperadmin ? 'Supervision' : 'Opérations',
      title: isSuperadmin
        ? `${scopedStores.length} boutiques actives`
        : `${filteredOrders.length} commandes suivies`,
      body: isSuperadmin
        ? `Gouvernance multi-enseignes active sur ${snapshot.categories.length} catégories et ${snapshot.products.length} fiches produits.`
        : `${paidOrders.length} commande(s) encaissée(s) et ${lowStock} alerte(s) de réapprovisionnement sur votre périmètre.`,
      action: () => onSelectModule(isSuperadmin ? 'stores' : 'orders'),
    },
    {
      tag: 'CRM & Ventes',
      title: `${customers.length} clients actifs`,
      body: `Total encaissé : ${formatAriary(paidRevenue)} sur les canaux sélectionnés.`,
      action: () => onSelectModule(hasPermission(staffUser, 'customers.view') ? 'customers' : 'pos_reports'),
    },
    {
      tag: 'Conformité',
      title: 'Journal d’audit vérifié',
      body: 'Contrôle RBAC strict et traçabilité de chaque action back-office et encaissement.',
      action: () => onSelectModule(hasPermission(staffUser, 'reports.view') ? 'audit' : 'dashboard'),
    },
  ];
  const currentSpot = spotlightCards[spotIdx % spotlightCards.length];

  const barSourceStores = scopedStores.length > 0 ? scopedStores : snapshot.stores;
  const storeRevenueBars =
    barSourceStores.length >= 2 && storeFilter === 'all'
      ? barSourceStores.slice(0, 6).map((st) => {
          const rev = paidOrders.reduce((sum, o) => {
            const alloc = o.storeAllocations.find((a) => a.storeId === st.id);
            return sum + (alloc?.subtotal ?? 0);
          }, 0);
          return {
            label: st.name.split(' ')[0],
            value: rev,
            displayValue: rev > 0 ? formatAriary(rev) : '0 Ar encaissé',
            detailText: `${st.name} · ${st.city}`,
            highlight: rev > 0,
          };
        })
      : [
          {
            label: 'Mkt',
            value: paidOrders.filter((o) => o.source === 'marketplace').reduce((s, o) => s + o.totalAmount, 0),
            displayValue: formatAriary(
              paidOrders.filter((o) => o.source === 'marketplace').reduce((s, o) => s + o.totalAmount, 0),
            ),
            detailText: 'Commandes Marketplace',
            highlight: true,
          },
          {
            label: 'POS',
            value: paidOrders.filter((o) => o.source === 'pos').reduce((s, o) => s + o.totalAmount, 0),
            displayValue: formatAriary(
              paidOrders.filter((o) => o.source === 'pos').reduce((s, o) => s + o.totalAmount, 0),
            ),
            detailText: 'Ventes Caisse Comptoir',
          },
          {
            label: 'B2B',
            value: paidOrders.filter((o) => o.source === 'b2b').reduce((s, o) => s + o.totalAmount, 0),
            displayValue: formatAriary(
              paidOrders.filter((o) => o.source === 'b2b').reduce((s, o) => s + o.totalAmount, 0),
            ),
            detailText: 'Devis & Commandes Pro',
          },
          {
            label: 'Prêtes',
            value: filteredOrders.filter((o) => o.status === 'ready').reduce((s, o) => s + o.totalAmount, 0),
            displayValue: formatAriary(
              filteredOrders.filter((o) => o.status === 'ready').reduce((s, o) => s + o.totalAmount, 0),
            ),
            detailText: 'Expédiées / Retrait prêt',
          },
          {
            label: 'Livrées',
            value: filteredOrders.filter((o) => o.status === 'completed').reduce((s, o) => s + o.totalAmount, 0),
            displayValue: formatAriary(
              filteredOrders.filter((o) => o.status === 'completed').reduce((s, o) => s + o.totalAmount, 0),
            ),
            detailText: 'Commandes clôturées',
          },
        ];

  const orderLinePoints =
    filteredOrders.length >= 2
      ? filteredOrders
          .slice(0, 4)
          .reverse()
          .map((o, i) => ({
            label: o.orderNumber.replace('CMD-', '#'),
            primary: Math.max(1, Math.round(o.totalAmount / 100000)),
            secondary: i + 1,
          }))
      : [
          {
            label: 'Mkt',
            primary: filteredOrders.filter((o) => o.source === 'marketplace').length,
            secondary: filteredOrders.filter((o) => o.source === 'marketplace' && o.paymentStatus === 'paid').length,
          },
          {
            label: 'POS',
            primary: filteredOrders.filter((o) => o.source === 'pos').length,
            secondary: filteredOrders.filter((o) => o.source === 'pos' && o.paymentStatus === 'paid').length,
          },
          {
            label: 'B2B',
            primary: filteredOrders.filter((o) => o.source === 'b2b').length,
            secondary: filteredOrders.filter((o) => o.source === 'b2b' && o.paymentStatus === 'paid').length,
          },
          {
            label: 'Total',
            primary: filteredOrders.length,
            secondary: pendingOrders.length,
          },
        ];

  function handleExportSummaryCsv() {
    const rows = [
      ['Commande', 'Canal', 'Client', 'Statut', 'Paiement', 'Montant Ar', 'Date'].join(';'),
      ...filteredOrders.map((o) =>
        [
          o.orderNumber,
          o.source,
          `"${o.customerName}"`,
          o.status,
          o.paymentStatus,
          o.totalAmount,
          o.createdAt,
        ].join(';'),
      ),
    ];
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `techboutique-dashboard-${staffUser.role.toLowerCase()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      {/* Interactive Filter & Data Export Row (Mirrors Screenshot Filter Bar) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Filtrer par canal"
            className="inline-flex items-center gap-1 rounded-full border border-[#E8EDF5] bg-white p-1 dark:border-slate-800 dark:bg-slate-900"
          >
            {(
              [
                { id: 'all', label: 'Tous canaux' },
                { id: 'marketplace', label: 'Marketplace' },
                { id: 'pos', label: 'POS' },
                { id: 'b2b', label: 'B2B' },
              ] as const
            ).map((ch) => (
              <button
                key={ch.id}
                type="button"
                onClick={() => setChannelFilter(ch.id)}
                className={`whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                  channelFilter === ch.id
                    ? 'bg-[#3B6AF7] text-white'
                    : 'text-slate-600 hover:text-[#0A2540] dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {ch.label}
              </button>
            ))}
          </div>

          {scopedStores.length > 1 && (
            <select
              value={storeFilter}
              onChange={(e) => setStoreFilter(e.target.value)}
              aria-label="Filtrer par boutique"
              className="rounded-full border border-[#E8EDF5] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0A2540] focus:border-[#3B6AF7] focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
            >
              <option value="all">Toutes boutiques ({scopedStores.length})</option>
              {scopedStores.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.name}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={handleExportSummaryCsv}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[#E8EDF5] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0A2540] transition-colors hover:border-[#DBEAFE] hover:text-[#2563EB] dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
          >
            <Download className="h-3.5 w-3.5 text-[#3B6AF7]" />
            Exporter CSV
          </button>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-2.5 left-3.5 h-3.5 w-3.5 text-slate-400" />
          <input
            type="search"
            value={dashQuery}
            onChange={(e) => setDashQuery(e.target.value)}
            placeholder="Filtrer commande ou client..."
            className="w-full rounded-full border border-[#E8EDF5] bg-white py-1.5 pr-3.5 pl-9 text-xs text-[#0A2540] focus:border-[#3B6AF7] focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>
      </div>

      {/* Row 1: 4-Column Bento Cards */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-12">
        <div className="xl:col-span-3">
          <DashLineChartCard
            title="Flux Commandes"
            actionLabel="Détails"
            onAction={() => onSelectModule('orders')}
            primaryLabel={`${paidOrders.length} Payées`}
            secondaryLabel={`${pendingOrders.length} Attente`}
            points={orderLinePoints}
          />
        </div>

        <div
          className={`${isSuperadmin ? 'tb-dash-spotlight-violet' : 'tb-dash-spotlight'} flex flex-col justify-between p-5 xl:col-span-3`}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className={`flex h-10 w-10 items-center justify-center rounded-full bg-white shadow-sm ${
                isSuperadmin ? 'text-[#6D28D9]' : 'text-[#3B6AF7]'
              }`}
            >
              <BarChart3 className="h-5 w-5" />
            </span>
            <button
              type="button"
              onClick={currentSpot.action}
              className={`rounded-full bg-white px-3.5 py-1.5 text-[11px] font-bold shadow-sm transition-transform hover:scale-[1.02] ${
                isSuperadmin ? 'text-[#6D28D9]' : 'text-[#2563EB]'
              }`}
            >
              {currentSpot.tag}
            </button>
          </div>
          <div className="mt-4">
            <h2 className="font-display text-base font-bold text-white">{currentSpot.title}</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#DBEAFE]">{currentSpot.body}</p>
          </div>
          <div className="mt-4 flex items-center gap-1.5">
            {spotlightCards.map((c, idx) => (
              <button
                key={c.tag}
                type="button"
                aria-label={c.tag}
                onClick={() => setSpotIdx(idx)}
                className={`h-1.5 flex-1 rounded-full transition-all ${
                  spotIdx % spotlightCards.length === idx ? 'bg-white' : 'bg-white/35 hover:bg-white/60'
                }`}
              />
            ))}
          </div>
        </div>

        <div className="xl:col-span-3">
          <DashTrendAreaCard
            title="Chiffre d’Affaires"
            headlineValue={formatAriary(paidRevenue)}
            deltaText={`${paidRatePct}% encaissé`}
            values={
              paidOrders.length >= 2
                ? paidOrders.slice(0, 5).reverse().map((o) => o.totalAmount)
                : paidOrders.length === 1
                  ? [0, paidOrders[0].totalAmount]
                  : [0, 0]
            }
            labels={
              paidOrders.length >= 2
                ? paidOrders.slice(0, 5).reverse().map((o) => o.orderNumber.replace('CMD-', '#'))
                : paidOrders.length === 1
                  ? ['Départ', paidOrders[0].orderNumber.replace('CMD-', '#')]
                  : ['Départ', 'Total']
            }
            onMore={() => onSelectModule('pos_reports')}
          />
        </div>

        {/* Operational Progress Card (Mirrors Screenshot "Checkup progress") */}
        <div className="tb-dash-card tb-dash-card-hover flex flex-col justify-between p-5 xl:col-span-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-[#0A2540] dark:text-slate-100">
              Avancement Opérations
            </h3>
            <button
              type="button"
              onClick={() => onSelectModule(isSuperadmin ? 'subscriptions' : 'stock')}
              aria-label="Voir le détail des opérations"
              className="flex h-7 w-7 items-center justify-center rounded-full border border-[#E8EDF5] text-xs font-bold text-slate-400 hover:bg-[#F4F7FC] hover:text-[#2563EB] dark:border-slate-700 dark:hover:bg-slate-800"
            >
              •••
            </button>
          </div>

          <div className="mt-4 space-y-4">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#EFF6FF] text-[#3B6AF7] dark:bg-blue-950/70 dark:text-blue-400">
                <Boxes className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between text-xs font-semibold text-[#0A2540] dark:text-slate-100">
                  <span className="truncate">{isSuperadmin ? 'Boutiques actives' : 'Stocks disponibles'}</span>
                  <span className="ml-2 tabular-nums text-[#3B6AF7] dark:text-blue-400">
                    {isSuperadmin ? '100%' : `${healthyStockPct}%`}
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#EFF6FF] dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#2563EB] to-[#60A5FA]"
                    style={{ width: `${isSuperadmin ? 100 : Math.max(12, healthyStockPct)}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#EFF6FF] text-[#3B6AF7] dark:bg-blue-950/70 dark:text-blue-400">
                <Package className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between text-xs font-semibold text-[#0A2540] dark:text-slate-100">
                  <span className="truncate">
                    {isSuperadmin ? `Catégories (${snapshot.categories.length})` : 'Expéditions / Prêtes'}
                  </span>
                  <span className="ml-2 tabular-nums text-[#3B6AF7] dark:text-blue-400">
                    {isSuperadmin ? `${products.length || snapshot.products.length} fiches` : `${fulfillmentPct}%`}
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#EFF6FF] dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#3B6AF7] to-[#60A5FA]"
                    style={{ width: `${isSuperadmin ? 85 : Math.max(14, fulfillmentPct)}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onSelectModule(isSuperadmin ? 'stores' : 'stock')}
            className="tb-dash-outline-btn mt-4 w-full py-1.5 text-[11px]"
          >
            {isSuperadmin ? 'Superviser les boutiques' : `Alertes réapprovisionnement (${lowStock})`}
          </button>
        </div>
      </div>

      {/* Row 2: Staff Identity + Revenue Capsule Bar Chart + Team / Boutiques */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="tb-dash-card flex flex-col justify-between p-5 lg:col-span-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-[#0A2540] dark:text-slate-100">
              Profil &amp; Périmètre RBAC
            </h3>
            {hasPermission(staffUser, 'users.manage') && (
              <button
                type="button"
                onClick={() => onSelectModule('users')}
                className="tb-dash-outline-btn px-3 py-1 text-[11px]"
              >
                Voir détails
              </button>
            )}
          </div>

          <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-[#F8FAFC] p-3.5 dark:bg-slate-800/70">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full font-display text-sm font-bold text-white ${
                  isSuperadmin
                    ? 'bg-gradient-to-br from-[#6D28D9] to-[#8B5CF6]'
                    : 'bg-gradient-to-br from-[#2563EB] to-[#60A5FA]'
                }`}
              >
                {initials || 'ST'}
              </div>
              <div className="min-w-0">
                <p className="truncate font-display text-sm font-bold text-[#0A2540] dark:text-slate-100">
                  {staffUser.name}
                </p>
                <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                  {staffUser.role} · {staffUser.email}
                </p>
              </div>
            </div>
            {/* Compact Staff Access Pass Matrix (Mirrors Screenshot QR Element) */}
            <svg
              aria-label={`Badge accès ${staffUser.role}`}
              viewBox="0 0 28 28"
              className="h-10 w-10 shrink-0 rounded-lg border border-[#E2E8F0] bg-white p-1 text-[#0A2540] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              <rect x="2" y="2" width="8" height="8" rx="1.5" fill="none" stroke="currentColor" strokeWidth="2" />
              <rect x="4.5" y="4.5" width="3" height="3" fill="currentColor" />
              <rect x="18" y="2" width="8" height="8" rx="1.5" fill="none" stroke="currentColor" strokeWidth="2" />
              <rect x="20.5" y="4.5" width="3" height="3" fill="currentColor" />
              <rect x="2" y="18" width="8" height="8" rx="1.5" fill="none" stroke="currentColor" strokeWidth="2" />
              <rect x="4.5" y="20.5" width="3" height="3" fill="currentColor" />
              <rect x="13" y="4" width="2.5" height="2.5" fill="currentColor" />
              <rect x="13" y="13" width="3" height="3" fill="#3B6AF7" />
              <rect x="18" y="14" width="3" height="3" fill="currentColor" />
              <rect x="14" y="19" width="3" height="3" fill="currentColor" />
              <rect x="20" y="20" width="5" height="5" fill="#3B6AF7" />
            </svg>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-4 text-xs">
            <div>
              <p className="text-[11px] text-slate-400">Boutiques affectées</p>
              <p className="mt-0.5 font-semibold tabular-nums text-[#0A2540] dark:text-slate-100">
                {staffUser.storeIds.length} enseigne(s)
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-400">Clients CRM</p>
              <p className="mt-0.5 font-semibold tabular-nums text-[#0A2540] dark:text-slate-100">
                {customers.length} fiches
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-400">Permissions RBAC</p>
              <p className="mt-0.5 font-semibold tabular-nums text-[#2563EB] dark:text-blue-400">
                {staffUser.permissions.length} actives
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-400">Alertes seuil stock</p>
              <p
                className={`mt-0.5 font-semibold tabular-nums ${
                  lowStock > 0 ? 'text-[#EA580C] dark:text-orange-400' : 'text-[#16A34A] dark:text-emerald-400'
                }`}
              >
                {lowStock} alerte(s)
              </p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5">
          <DashCapsuleBarChartCard
            title="Rapport Performance Ventes"
            actionLabel="Rapports POS"
            onAction={() => onSelectModule('pos_reports')}
            legendLeft="Référence"
            legendRight="Encaissé"
            items={storeRevenueBars}
          />
        </div>

        {/* Team / Boutiques Directory (Mirrors Screenshot "My Doctor") */}
        <div className="tb-dash-card flex flex-col justify-between p-5 lg:col-span-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-[#0A2540] dark:text-slate-100">
              {rosterTab === 'team' && users.length > 0 ? 'Équipe active' : 'Boutiques gérées'}
            </h3>
            <div className="flex items-center gap-1.5">
              {users.length > 0 && (
                <button
                  type="button"
                  onClick={() => setRosterTab((t) => (t === 'stores' ? 'team' : 'stores'))}
                  className="tb-dash-outline-btn px-2.5 py-1 text-[11px]"
                >
                  {rosterTab === 'stores' ? 'Équipe' : 'Boutiques'}
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  onSelectModule(
                    rosterTab === 'team' && hasPermission(staffUser, 'users.manage')
                      ? 'users'
                      : isSuperadmin
                        ? 'stores'
                        : 'orders',
                  )
                }
                className="tb-dash-outline-btn px-2.5 py-1 text-[11px]"
              >
                Voir
              </button>
            </div>
          </div>

          <div className="mt-4 space-y-2.5">
            {rosterTab === 'team' && users.length > 0
              ? users.slice(0, 3).map((member) => {
                  const mInitials = member.name
                    .split(' ')
                    .filter(Boolean)
                    .slice(0, 2)
                    .map((p) => p[0]?.toUpperCase() ?? '')
                    .join('');
                  return (
                    <div
                      key={member.id}
                      className="flex items-center gap-3 rounded-2xl p-2 transition-colors hover:bg-[#F4F7FC] dark:hover:bg-slate-800/70"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#EFF6FF] font-display text-xs font-bold text-[#2563EB] dark:bg-blue-950/70 dark:text-blue-300">
                        {mInitials || 'EM'}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-[#0A2540] dark:text-slate-100">{member.name}</p>
                        <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {member.role} · {member.storeIds.length} boutique(s)
                        </p>
                      </div>
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16A34A] dark:text-emerald-400" />
                    </div>
                  );
                })
              : (scopedStores.length > 0 ? scopedStores : snapshot.stores).slice(0, 3).map((st) => (
                  <div
                    key={st.id}
                    className="flex items-center gap-3 rounded-2xl p-2 transition-colors hover:bg-[#F4F7FC] dark:hover:bg-slate-800/70"
                  >
                    <img
                      src={st.image}
                      alt={st.name}
                      referrerPolicy="no-referrer"
                      className="h-10 w-10 shrink-0 rounded-full border border-[#E8EDF5] object-cover dark:border-slate-700"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-[#0A2540] dark:text-slate-100">{st.name}</p>
                      <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {st.city} · {st.specialty}
                      </p>
                    </div>
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16A34A] dark:text-emerald-400" />
                  </div>
                ))}
          </div>
        </div>
      </div>

      {/* Row 3: Calendrier des promotions (Campagnes marketing & Ventes flash) */}
      {hasPermission(staffUser, 'reports.view') && (
        <PromoCalendar
          promotions={promotions}
          stores={snapshot.stores}
          staffUser={staffUser}
          canManage={canManagePromotions}
          onReload={onReloadPromotions}
          onNotify={onNotify}
          onExpandModule={() => onSelectModule('promotions')}
        />
      )}
    </div>
  );
};

const CategoriesSection: React.FC<{
  categories: Category[];
  products: Product[];
  canManage: boolean;
  onReload: () => Promise<void>;
  onNotify: (msg: { type: 'ok' | 'err'; text: string }) => void;
}> = ({ categories, products, canManage, onReload, onNotify }) => {
  const [viewMode, setViewMode] = useState<'table' | 'tree'>('table');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | CategoryStatus>('all');
  const [levelFilter, setLevelFilter] = useState<string>('all');
  const [hasProductsFilter, setHasProductsFilter] = useState<'all' | 'yes' | 'no'>('all');
  const [previewCat, setPreviewCat] = useState<Category | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  const [newName, setNewName] = useState('');
  const [newCode, setNewCode] = useState('');
  const [newParentId, setNewParentId] = useState('');
  const [newSupportsSize, setNewSupportsSize] = useState(false);

  const prodCountByCat = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of products) {
      map.set(p.categoryId, (map.get(p.categoryId) ?? 0) + 1);
    }
    return map;
  }, [products]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return categories.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (levelFilter !== 'all' && c.level !== Number(levelFilter)) return false;
      const count = prodCountByCat.get(c.id) ?? 0;
      if (hasProductsFilter === 'yes' && count === 0) return false;
      if (hasProductsFilter === 'no' && count > 0) return false;
      if (q && !`${c.name} ${c.code} ${c.slug}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [categories, query, statusFilter, levelFilter, hasProductsFilter, prodCountByCat]);

  async function handleCreateCategory(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/categories', {
        method: 'POST',
        body: JSON.stringify({
          name: newName,
          code: newCode,
          slug: slugify(newName),
          parentId: newParentId || null,
          supportsSize: newSupportsSize,
        }),
      });
      setNewName('');
      setNewCode('');
      setShowCreate(false);
      await onReload();
      onNotify({ type: 'ok', text: 'Catégorie créée avec succès.' });
    } catch (err) {
      onNotify({ type: 'err', text: err instanceof Error ? err.message : 'Erreur création catégorie.' });
    }
  }

  async function handleStatusChange(cat: Category, status: CategoryStatus) {
    try {
      await apiRequest(`/categories/${cat.id}`, {
        method: 'PUT',
        body: JSON.stringify({ status }),
      });
      await onReload();
      onNotify({ type: 'ok', text: `Statut de "${cat.name}" mis à jour (${status}).` });
    } catch (err) {
      onNotify({ type: 'err', text: err instanceof Error ? err.message : 'Erreur mise à jour.' });
    }
  }

  async function handleDelete(cat: Category) {
    const check = validateCategoryDeletion(cat.id, categories, products);
    if (!check.allowed) {
      onNotify({ type: 'err', text: check.reason || 'Suppression bloquée par les dépendances.' });
      return;
    }
    try {
      await apiRequest(`/categories/${cat.id}`, { method: 'DELETE' });
      await onReload();
      onNotify({ type: 'ok', text: `Catégorie "${cat.name}" supprimée.` });
    } catch (err) {
      onNotify({ type: 'err', text: err instanceof Error ? err.message : 'Suppression refusée.' });
    }
  }

  function exportCsv() {
    const rows = [
      ['Code', 'Nom', 'Slug', 'Niveau', 'Statut', 'Produits'].join(';'),
      ...filtered.map((c) =>
        [c.code, `"${c.name}"`, c.slug, c.level, c.status, prodCountByCat.get(c.id) ?? 0].join(';'),
      ),
    ];
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'techboutique-categories.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0A2540]">Catégories ({categories.length})</h1>
          <p className="text-sm text-slate-600">
            Arborescence hiérarchique, héritage d’attributs, SEO, canaux et validation de dépendances.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setViewMode(viewMode === 'table' ? 'tree' : 'table')}
            className="rounded-[12px] border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#0A2540] transition-colors hover:bg-[#EFF6FF]"
          >
            {viewMode === 'table' ? 'Vue arborescente' : 'Vue tableau'}
          </button>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-[12px] border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#0A2540] transition-colors hover:bg-[#EFF6FF]"
          >
            <Download className="h-3.5 w-3.5 text-[#2563EB]" />
            Exporter CSV
          </button>
          {canManage && (
            <button
              type="button"
              onClick={() => setShowCreate((v) => !v)}
              className="tb-active-btn inline-flex items-center gap-1.5 rounded-[12px] px-4 py-2 text-xs font-semibold"
            >
              <Plus className="h-3.5 w-3.5" />
              Nouvelle catégorie
            </button>
          )}
        </div>
      </div>

      {showCreate && canManage && (
        <form onSubmit={handleCreateCategory} className="tb-dash-card border-[#DBEAFE] p-5">
          <h2 className="text-sm font-bold text-[#0A2540]">Créer une catégorie</h2>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-4">
            <input
              type="text"
              required
              placeholder="Nom (ex: Moniteurs Gaming)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              type="text"
              required
              placeholder="Code unique (ex: CAT-069)"
              value={newCode}
              onChange={(e) => setNewCode(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono uppercase"
            />
            <select
              value={newParentId}
              onChange={(e) => setNewParentId(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
            >
              <option value="">Racine (niveau 0)</option>
              {categories
                .filter((c) => c.level < 2)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.level === 1 ? '↳ ' : ''}
                    {c.name}
                  </option>
                ))}
            </select>
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={newSupportsSize}
                onChange={(e) => setNewSupportsSize(e.target.checked)}
              />
              Tailles (vêtements/chaussures)
            </label>
          </div>
          {newName && (
            <p className="mt-3 text-xs text-slate-500">
              Résumé avant enregistrement : Slug généré <span className="font-mono">{slugify(newName)}</span> · Canaux
              par défaut : POS, Web, Mobile, Marketplace.
            </p>
          )}
          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            >
              Annuler
            </button>
            <button type="submit" className="tb-active-btn rounded-[12px] px-4 py-1.5 text-xs font-semibold">
              Enregistrer
            </button>
          </div>
        </form>
      )}

      {/* Filters */}
      <div className="tb-dash-card flex flex-wrap items-center gap-3 p-4">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-[#2563EB]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher par nom, code ou slug..."
            className="w-full rounded-[12px] border border-[#E2E8F0] py-1.5 pr-3 pl-8 text-xs text-[#0A2540] focus:border-[#2563EB] focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | CategoryStatus)}
          className="rounded-[12px] border border-[#E2E8F0] px-3 py-1.5 text-xs text-[#0A2540]"
        >
          <option value="all">Tous statuts</option>
          <option value="active">Actives</option>
          <option value="inactive">Inactives</option>
          <option value="archived">Archivées</option>
        </select>
        <select
          value={levelFilter}
          onChange={(e) => setLevelFilter(e.target.value)}
          className="rounded-[12px] border border-[#E2E8F0] px-3 py-1.5 text-xs text-[#0A2540]"
        >
          <option value="all">Tous niveaux</option>
          <option value="0">Niveau 0 (Racines)</option>
          <option value="1">Niveau 1</option>
          <option value="2">Niveau 2 (Feuilles)</option>
        </select>
        <select
          value={hasProductsFilter}
          onChange={(e) => setHasProductsFilter(e.target.value as 'all' | 'yes' | 'no')}
          className="rounded-[12px] border border-[#E2E8F0] px-3 py-1.5 text-xs text-[#0A2540]"
        >
          <option value="all">Avec ou sans produits</option>
          <option value="yes">Avec produits</option>
          <option value="no">Vides</option>
        </select>
      </div>

      {viewMode === 'tree' ? (
        <div className="tb-dash-card p-5">
          <div className="space-y-2">
            {filtered.map((c) => (
              <div
                key={c.id}
                style={{ paddingLeft: `${c.level * 24}px` }}
                className="flex items-center justify-between border-b border-[#E2E8F0] py-2 text-xs last:border-b-0"
              >
                <div>
                  <span className="font-mono text-slate-400">{c.code}</span>{' '}
                  <span className="font-semibold text-[#0A2540]">{c.name}</span>{' '}
                  <span className="text-slate-400">/{c.slug}</span>
                </div>
                <span className="tabular-nums font-medium text-[#2563EB]">{prodCountByCat.get(c.id) ?? 0} produit(s)</span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="tb-dash-card overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E2E8F0] bg-[#EFF6FF] text-[#0A2540]">
              <tr>
                <th className="px-4 py-3 font-bold">Code</th>
                <th className="px-4 py-3 font-bold">Nom &amp; Slug</th>
                <th className="px-4 py-3 font-bold">Niveau</th>
                <th className="px-4 py-3 font-bold text-right">Produits</th>
                <th className="px-4 py-3 font-bold">Statut</th>
                <th className="px-4 py-3 font-bold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {filtered.map((c) => (
                <tr key={c.id} className="transition-colors hover:bg-[#EFF6FF]/40">
                  <td className="px-4 py-2.5 font-mono text-slate-600">{c.code}</td>
                  <td className="px-4 py-2.5">
                    <p className="font-semibold text-[#0A2540]">{c.name}</p>
                    <p className="font-mono text-[11px] text-slate-400">/{c.slug}</p>
                  </td>
                  <td className="px-4 py-2.5 tabular-nums text-slate-600">Niv. {c.level}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums font-semibold text-[#0A2540]">
                    {prodCountByCat.get(c.id) ?? 0}
                  </td>
                  <td className="px-4 py-2.5">
                    <span
                      className={`inline-flex rounded-[12px] px-2.5 py-0.5 text-[11px] font-semibold ${
                        c.status === 'active'
                          ? 'bg-emerald-50 text-[#16A34A]'
                          : c.status === 'inactive'
                            ? 'bg-orange-50 text-[#F97316]'
                            : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {c.status}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <div className="inline-flex items-center gap-2.5 font-semibold">
                      <button
                        type="button"
                        onClick={() => setPreviewCat(c)}
                        className="text-[#2563EB] hover:underline"
                      >
                        Aperçu
                      </button>
                      {canManage && c.status === 'active' && (
                        <button
                          type="button"
                          onClick={() => handleStatusChange(c, 'inactive')}
                          className="text-[#F97316] hover:underline"
                        >
                          Désactiver
                        </button>
                      )}
                      {canManage && c.status !== 'active' && (
                        <button
                          type="button"
                          onClick={() => handleStatusChange(c, 'active')}
                          className="text-[#16A34A] hover:underline"
                        >
                          Activer
                        </button>
                      )}
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => handleDelete(c)}
                          className="text-[#DC2626] hover:underline"
                        >
                          Supprimer
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {previewCat && (
        <div className="tb-dash-card border-[#DBEAFE] bg-[#EFF6FF]/60 p-5">
          <div className="flex items-start justify-between">
            <div>
              <h3 className="font-display text-base font-bold text-[#0A2540]">
                Prévisualisation : {previewCat.name}
              </h3>
              <p className="text-xs text-slate-600">
                SEO : {previewCat.seoTitle} · Canaux : {previewCat.channels.join(', ')}
              </p>
            </div>
            <button type="button" onClick={() => setPreviewCat(null)} className="text-slate-400 hover:text-[#0A2540]">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-3 text-xs text-slate-600">
            {(() => {
              const eff = getEffectiveCategoryAttributes(previewCat.id, categories);
              return (
                <p>
                  Attributs propres : {eff.own.map((a) => a.label).join(', ') || 'Aucun'} · Attributs hérités du
                  parent : {eff.inherited.map((a) => a.label).join(', ') || 'Aucun'}
                </p>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
};

const ProductsSection: React.FC<{
  staffUser: PublicStaffUser;
  stores: Store[];
  categories: Category[];
  products: Product[];
  variants: ProductVariant[];
  canEdit: boolean;
  onReload: () => Promise<void>;
  onNotify: (msg: { type: 'ok' | 'err'; text: string }) => void;
}> = ({ staffUser, stores, categories, products, variants, canEdit, onReload, onNotify }) => {
  const [query, setQuery] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [sku, setSku] = useState('');
  const [reference, setReference] = useState('');
  const [storeId, setStoreId] = useState(staffUser.storeIds[0] || '');
  const [categoryId, setCategoryId] = useState(categories[0]?.id || '');
  const [price, setPrice] = useState('150000');
  const [color, setColor] = useState('Noir Mat');
  const [size, setSize] = useState('');
  const [initialStock, setInitialStock] = useState('10');

  const allowSizes = useMemo(() => categorySupportsSizes(categoryId, categories), [categoryId, categories]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => !q || `${p.name} ${p.sku} ${p.brand} ${p.reference}`.toLowerCase().includes(q));
  }, [products, query]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/products', {
        method: 'POST',
        body: JSON.stringify({
          product: {
            name,
            brand,
            sku,
            reference,
            storeId,
            categoryId,
            price: Number(price),
            published: true,
            status: 'active',
          },
          variants: [
            {
              color,
              ...(allowSizes && size ? { size } : {}),
              price: Number(price),
            },
          ],
          initialStock: Number(initialStock),
        }),
      });
      setShowForm(false);
      setName('');
      setSku('');
      setReference('');
      await onReload();
      onNotify({ type: 'ok', text: 'Produit créé et publié dans le catalogue.' });
    } catch (err) {
      onNotify({ type: 'err', text: err instanceof Error ? err.message : 'Erreur création produit.' });
    }
  }

  async function handleDuplicate(id: string) {
    try {
      await apiRequest(`/products/${id}/duplicate`, { method: 'POST' });
      await onReload();
      onNotify({ type: 'ok', text: 'Produit dupliqué en brouillon.' });
    } catch (err) {
      onNotify({ type: 'err', text: err instanceof Error ? err.message : 'Erreur duplication.' });
    }
  }

  async function togglePublish(p: Product) {
    try {
      await apiRequest(`/products/${p.id}`, {
        method: 'PUT',
        body: JSON.stringify({ published: !p.published }),
      });
      await onReload();
    } catch (err) {
      onNotify({ type: 'err', text: err instanceof Error ? err.message : 'Erreur publication.' });
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0A2540]">Produits ({products.length})</h1>
          <p className="text-sm text-slate-600">
            Gestion des fiches produits, variantes ({variants.length}), codes-barres et canaux de publication.
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-[12px] bg-[#6D28D9] px-4 py-2 text-xs font-semibold text-white shadow-[0_6px_18px_rgba(109,40,217,0.25)] transition-all duration-180 hover:bg-[#5B21B6]"
          >
            <Plus className="h-3.5 w-3.5" />
            Nouveau produit
          </button>
        )}
      </div>

      {showForm && canEdit && (
        <form onSubmit={handleCreate} className="tb-dash-card border-[#8B5CF6]/40 p-5 space-y-3">
          <h2 className="text-sm font-bold text-[#0A2540]">Création produit</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              type="text"
              required
              placeholder="Nom produit"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="rounded-[12px] border border-[#E2E8F0] px-3 py-2 text-xs text-[#0A2540]"
            />
            <input
              type="text"
              required
              placeholder="Marque"
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              className="rounded-[12px] border border-[#E2E8F0] px-3 py-2 text-xs text-[#0A2540]"
            />
            <select
              value={storeId}
              onChange={(e) => setStoreId(e.target.value)}
              className="rounded-[12px] border border-[#E2E8F0] px-3 py-2 text-xs text-[#0A2540]"
            >
              {stores
                .filter((s) => staffUser.storeIds.includes(s.id))
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
            </select>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="rounded-[12px] border border-[#E2E8F0] px-3 py-2 text-xs text-[#0A2540]"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              placeholder="SKU (ex: TB-NEW-01)"
              value={sku}
              onChange={(e) => setSku(e.target.value)}
              className="rounded-[12px] border border-[#E2E8F0] px-3 py-2 text-xs font-mono text-[#0A2540]"
            />
            <input
              type="text"
              required
              placeholder="Référence (ex: REF-9001)"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              className="rounded-[12px] border border-[#E2E8F0] px-3 py-2 text-xs font-mono text-[#0A2540]"
            />
            <input
              type="number"
              required
              placeholder="Prix (Ar)"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              className="rounded-[12px] border border-[#E2E8F0] px-3 py-2 text-xs tabular-nums text-[#0A2540]"
            />
            <input
              type="text"
              placeholder="Couleur / Édition"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="rounded-[12px] border border-[#E2E8F0] px-3 py-2 text-xs text-[#0A2540]"
            />
            <input
              type="number"
              placeholder="Stock initial"
              value={initialStock}
              onChange={(e) => setInitialStock(e.target.value)}
              className="rounded-[12px] border border-[#E2E8F0] px-3 py-2 text-xs tabular-nums text-[#0A2540]"
            />
          </div>
          {allowSizes ? (
            <input
              type="text"
              placeholder="Taille (ex: M, L, 41 — Vêtements/Chaussures uniquement)"
              value={size}
              onChange={(e) => setSize(e.target.value)}
              className="w-full rounded-[12px] border border-[#E2E8F0] px-3 py-2 text-xs text-[#0A2540] sm:w-80"
            />
          ) : (
            <p className="text-[11px] text-slate-500">
              Tailles désactivées pour cette catégorie (réservées exclusivement aux vêtements et chaussures).
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-[12px] border border-[#E2E8F0] px-3 py-1.5 text-xs font-medium"
            >
              Annuler
            </button>
            <button type="submit" className="tb-active-btn rounded-[12px] px-4 py-1.5 text-xs font-semibold">
              Créer le produit
            </button>
          </div>
        </form>
      )}

      <div className="tb-dash-card p-4">
        <div className="relative max-w-sm">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-[#2563EB]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filtrer produits par nom, SKU, marque..."
            className="w-full rounded-[12px] border border-[#E2E8F0] py-1.5 pr-3 pl-8 text-xs text-[#0A2540] focus:border-[#2563EB] focus:outline-none"
          />
        </div>
      </div>

      <div className="tb-dash-card overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#E2E8F0] bg-[#EFF6FF] text-[#0A2540]">
            <tr>
              <th className="px-4 py-3 font-bold">SKU / Réf.</th>
              <th className="px-4 py-3 font-bold">Produit</th>
              <th className="px-4 py-3 font-bold">Type</th>
              <th className="px-4 py-3 font-bold text-right">Prix</th>
              <th className="px-4 py-3 font-bold">Publication</th>
              <th className="px-4 py-3 font-bold text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {filtered.slice(0, 40).map((p) => (
              <tr key={p.id} className="transition-colors hover:bg-[#EFF6FF]/40">
                <td className="px-4 py-2.5 font-mono text-slate-600">{p.sku}</td>
                <td className="px-4 py-2.5">
                  <p className="font-semibold text-[#0A2540]">{p.name}</p>
                  <p className="text-[11px] text-slate-400">{p.brand}</p>
                </td>
                <td className="px-4 py-2.5 text-slate-600">{p.type}</td>
                <td className="px-4 py-2.5 text-right font-bold tabular-nums text-[#0A2540]">{formatAriary(p.price)}</td>
                <td className="px-4 py-2.5">
                  <span
                    className={`rounded-[12px] px-2.5 py-0.5 text-[11px] font-semibold ${
                      p.published ? 'bg-emerald-50 text-[#16A34A]' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {p.published ? 'Publié' : 'Brouillon'}
                  </span>
                </td>
                <td className="px-4 py-2.5 text-right">
                  {canEdit && (
                    <div className="inline-flex items-center gap-2.5 font-semibold">
                      <button type="button" onClick={() => togglePublish(p)} className="text-[#2563EB] hover:underline">
                        <Eye className="inline h-3.5 w-3.5 mr-0.5" />
                        {p.published ? 'Masquer' : 'Publier'}
                      </button>
                      <button type="button" onClick={() => handleDuplicate(p.id)} className="text-[#6D28D9] hover:underline">
                        <Copy className="inline h-3.5 w-3.5 mr-0.5" />
                        Dupliquer
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

const StockSection: React.FC<{
  stock: StockRecord[];
  movements: StockMovement[];
  products: Product[];
  variants: ProductVariant[];
  stores: Store[];
  canEdit: boolean;
  onReload: () => Promise<void>;
  onNotify: (msg: { type: 'ok' | 'err'; text: string }) => void;
}> = ({ stock, movements, products, variants, stores, canEdit, onReload, onNotify }) => {
  const [variantId, setVariantId] = useState(stock[0]?.variantId || '');
  const [type, setType] = useState<StockMovement['type']>('in');
  const [quantity, setQuantity] = useState('5');
  const [reference, setReference] = useState('MVT-2026');
  const [note, setNote] = useState('Réapprovisionnement boutique');

  const prodMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const varMap = useMemo(() => new Map(variants.map((v) => [v.id, v])), [variants]);
  const storeMap = useMemo(() => new Map(stores.map((s) => [s.id, s])), [stores]);

  async function handleMovement(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/stock/movements', {
        method: 'POST',
        body: JSON.stringify({
          variantId: variantId || stock[0]?.variantId,
          type,
          quantity: Number(quantity),
          reference,
          note,
        }),
      });
      await onReload();
      onNotify({ type: 'ok', text: 'Mouvement de stock enregistré.' });
    } catch (err) {
      onNotify({ type: 'err', text: err instanceof Error ? err.message : 'Erreur mouvement stock.' });
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#0A2540]">Stock &amp; Mouvements</h1>
        <p className="text-sm text-slate-600">
          Stock disponible, réservé, en réception et bloqué par boutique et variante (aucun stock fictif numérique).
        </p>
      </div>

      {canEdit && stock.length > 0 && (
        <form onSubmit={handleMovement} className="tb-dash-card grid grid-cols-1 gap-3 border-[#F97316]/30 p-4 sm:grid-cols-5">
          <select
            value={variantId || stock[0]?.variantId}
            onChange={(e) => setVariantId(e.target.value)}
            className="rounded-[12px] border border-[#E2E8F0] px-3 py-2 text-xs text-[#0A2540] sm:col-span-2"
          >
            {stock.slice(0, 40).map((s) => {
              const p = prodMap.get(s.productId);
              const v = varMap.get(s.variantId);
              return (
                <option key={s.id} value={s.variantId}>
                  {p?.name} — {v?.name} (Dispo: {s.available})
                </option>
              );
            })}
          </select>
          <select
            value={type}
            onChange={(e) => setType(e.target.value as StockMovement['type'])}
            className="rounded-[12px] border border-[#E2E8F0] px-3 py-2 text-xs text-[#0A2540]"
          >
            <option value="in">Entrée (+)</option>
            <option value="out">Sortie (-)</option>
            <option value="adjustment">Ajustement (=)</option>
            <option value="transfer">Transfert (-)</option>
          </select>
          <input
            type="number"
            min={1}
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            className="rounded-[12px] border border-[#E2E8F0] px-3 py-2 text-xs tabular-nums text-[#0A2540]"
          />
          <button
            type="submit"
            className="rounded-[12px] bg-[#F97316] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#EA580C]"
          >
            Enregistrer
          </button>
        </form>
      )}

      <div className="tb-dash-card overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#E2E8F0] bg-[#EFF6FF] text-[#0A2540]">
            <tr>
              <th className="px-4 py-3 font-bold">Produit / Variante</th>
              <th className="px-4 py-3 font-bold">Boutique</th>
              <th className="px-4 py-3 font-bold text-right">Disponible</th>
              <th className="px-4 py-3 font-bold text-right">Réservé</th>
              <th className="px-4 py-3 font-bold text-right">Réception</th>
              <th className="px-4 py-3 font-bold text-right">Seuil alerte</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {stock.slice(0, 30).map((s) => (
              <tr key={s.id} className="transition-colors hover:bg-[#EFF6FF]/40">
                <td className="px-4 py-2.5">
                  <p className="font-semibold text-[#0A2540]">{prodMap.get(s.productId)?.name}</p>
                  <p className="text-[11px] text-slate-400">{varMap.get(s.variantId)?.name}</p>
                </td>
                <td className="px-4 py-2.5 text-slate-600">{storeMap.get(s.storeId)?.name}</td>
                <td
                  className={`px-4 py-2.5 text-right font-bold tabular-nums ${
                    s.available <= 0
                      ? 'text-[#DC2626]'
                      : s.available <= s.alertThreshold
                        ? 'text-[#F97316]'
                        : 'text-[#16A34A]'
                  }`}
                >
                  {s.available}
                </td>
                <td className="px-4 py-2.5 text-right tabular-nums text-slate-600">{s.reserved}</td>
                <td className="px-4 py-2.5 text-right tabular-nums text-slate-600">{s.incoming}</td>
                <td className="px-4 py-2.5 text-right tabular-nums text-slate-500">{s.alertThreshold}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="tb-dash-card p-5">
        <h3 className="text-sm font-bold text-[#0A2540]">Derniers mouvements ({movements.length})</h3>
        <div className="mt-3 space-y-2 text-xs">
          {movements.slice(0, 8).map((m) => (
            <div key={m.id} className="flex items-center justify-between border-b border-[#E2E8F0] pb-2 last:border-b-0">
              <span>
                <span className="font-mono font-bold text-[#0A2540]">{m.reference}</span> · {m.type} ({m.quantity}) ·{' '}
                {m.note}
              </span>
              <span className="text-slate-400">{m.userName}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

const OrdersSection: React.FC<{
  orders: Order[];
  canManage: boolean;
  onReload: () => Promise<void>;
  onNotify: (msg: { type: 'ok' | 'err'; text: string }) => void;
}> = ({ orders, canManage, onReload, onNotify }) => {
  async function handleConfirmPayment(order: Order) {
    try {
      await apiRequest(`/orders/${order.id}/payment`, {
        method: 'POST',
        body: JSON.stringify({
          idempotencyKey: `admin-pay-${order.id}`,
          method: 'card',
          amount: order.totalAmount,
        }),
      });
      await onReload();
      onNotify({ type: 'ok', text: `Paiement confirmé pour ${order.orderNumber}.` });
    } catch (err) {
      onNotify({ type: 'err', text: err instanceof Error ? err.message : 'Erreur confirmation.' });
    }
  }

  async function handleStatusChange(order: Order, nextStatus: OrderStatus) {
    try {
      await apiRequest(`/orders/${order.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      await onReload();
      onNotify({ type: 'ok', text: `Statut de ${order.orderNumber} mis à jour (${nextStatus}).` });
    } catch (err) {
      onNotify({ type: 'err', text: err instanceof Error ? err.message : 'Erreur mise à jour du statut.' });
    }
  }

  async function handleRefund(order: Order) {
    try {
      await apiRequest(`/orders/${order.id}/refund`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Remboursement back-office' }),
      });
      await onReload();
      onNotify({ type: 'ok', text: `Commande ${order.orderNumber} remboursée.` });
    } catch (err) {
      onNotify({ type: 'err', text: err instanceof Error ? err.message : 'Erreur remboursement.' });
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#0A2540]">Commandes &amp; Paiements ({orders.length})</h1>
        <p className="text-sm text-slate-600">
          Ventilation multi-boutiques, confirmation séparée des paiements, avancement et avoirs.
        </p>
      </div>

      {orders.length === 0 ? (
        <div className="tb-dash-card p-10 text-center text-sm text-slate-500">
          Aucune commande enregistrée pour le moment.
        </div>
      ) : (
        <div className="tb-dash-card overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E2E8F0] bg-[#EFF6FF] text-[#0A2540]">
              <tr>
                <th className="px-4 py-3 font-bold">N° Commande</th>
                <th className="px-4 py-3 font-bold">Client</th>
                <th className="px-4 py-3 font-bold">Boutiques</th>
                <th className="px-4 py-3 font-bold text-right">Total</th>
                <th className="px-4 py-3 font-bold">Statut</th>
                <th className="px-4 py-3 font-bold">Paiement</th>
                <th className="px-4 py-3 font-bold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {orders.map((o) => (
                <tr key={o.id} className="transition-colors hover:bg-[#EFF6FF]/40">
                  <td className="px-4 py-3 font-mono font-bold text-[#0A2540]">{o.orderNumber}</td>
                  <td className="px-4 py-3">{o.customerName}</td>
                  <td className="px-4 py-3 text-slate-600">{o.storeAllocations.map((a) => a.storeName).join(', ')}</td>
                  <td className="px-4 py-3 text-right font-bold tabular-nums text-[#0A2540]">
                    {formatAriary(o.totalAmount)}
                  </td>
                  <td className="px-4 py-3">
                    {canManage && o.status !== 'refunded' ? (
                      <select
                        value={o.status}
                        aria-label={`Statut commande ${o.orderNumber}`}
                        onChange={(e) => void handleStatusChange(o, e.target.value as OrderStatus)}
                        className="rounded-lg border border-[#E2E8F0] bg-white px-2 py-1 text-[11px] font-semibold text-[#0A2540]"
                      >
                        <option value="pending">pending</option>
                        <option value="confirmed">confirmed</option>
                        <option value="preparing">preparing</option>
                        <option value="ready">ready</option>
                        <option value="completed">completed</option>
                        <option value="cancelled">cancelled</option>
                      </select>
                    ) : (
                      <span className="rounded-[12px] bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                        {o.status}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-[12px] px-2.5 py-0.5 text-[11px] font-semibold ${
                        o.paymentStatus === 'paid'
                          ? 'bg-emerald-50 text-[#16A34A]'
                          : o.paymentStatus === 'refunded'
                            ? 'bg-red-50 text-[#DC2626]'
                            : 'bg-orange-50 text-[#F97316]'
                      }`}
                    >
                      {o.paymentStatus}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {canManage && (
                      <div className="inline-flex gap-2.5 font-semibold">
                        {o.paymentStatus === 'pending' && o.status !== 'cancelled' && (
                          <button
                            type="button"
                            onClick={() => handleConfirmPayment(o)}
                            className="text-[#2563EB] hover:underline"
                          >
                            Confirmer paiement
                          </button>
                        )}
                        {o.status !== 'refunded' && (
                          <button type="button" onClick={() => handleRefund(o)} className="text-[#DC2626] hover:underline">
                            Rembourser
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

const CustomersSection: React.FC<{
  customers: Customer[];
  duplicates: { primary: Customer; duplicate: Customer; reason: string }[];
  canEdit: boolean;
  onReload: () => Promise<void>;
  onNotify: (msg: { type: 'ok' | 'err'; text: string }) => void;
}> = ({ customers, duplicates, canEdit, onReload, onNotify }) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [type, setType] = useState<'individual' | 'business'>('individual');

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/customers', {
        method: 'POST',
        body: JSON.stringify({ name, email, phone, type }),
      });
      setName('');
      setEmail('');
      setPhone('');
      await onReload();
      onNotify({ type: 'ok', text: 'Client ajouté au CRM.' });
    } catch (err) {
      onNotify({ type: 'err', text: err instanceof Error ? err.message : 'Erreur création client.' });
    }
  }

  async function handleMerge(primaryId: string, duplicateId: string) {
    try {
      await apiRequest('/customers/merge', {
        method: 'POST',
        body: JSON.stringify({ primaryId, duplicateId }),
      });
      await onReload();
      onNotify({ type: 'ok', text: 'Doublons fusionnés avec conservation de l’historique.' });
    } catch (err) {
      onNotify({ type: 'err', text: err instanceof Error ? err.message : 'Erreur fusion.' });
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#0A2540]">CRM Clients ({customers.length})</h1>
        <p className="text-sm text-slate-600">
          Fiches particuliers/professionnels, adresses multiples, détection de doublons et fusion contrôlée.
        </p>
      </div>

      {duplicates.length > 0 && canEdit && (
        <div className="rounded-[16px] border border-[#F97316]/40 bg-orange-50 p-4">
          <h3 className="text-xs font-bold text-[#F97316]">Doublons détectés ({duplicates.length})</h3>
          <div className="mt-2 space-y-2 text-xs">
            {duplicates.map((d, idx) => (
              <div key={idx} className="flex items-center justify-between text-[#0A2540]">
                <span>
                  {d.primary.name} ↔ {d.duplicate.name} ({d.reason})
                </span>
                <button
                  type="button"
                  onClick={() => handleMerge(d.primary.id, d.duplicate.id)}
                  className="rounded-[12px] bg-[#F97316] px-3 py-1 font-semibold text-white hover:bg-[#EA580C]"
                >
                  Fusionner
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {canEdit && (
        <form onSubmit={handleCreate} className="tb-dash-card grid grid-cols-1 gap-3 p-4 sm:grid-cols-5">
          <input
            type="text"
            required
            placeholder="Nom / Raison sociale"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="rounded-[12px] border border-[#E2E8F0] px-3 py-2 text-xs text-[#0A2540]"
          />
          <input
            type="email"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="rounded-[12px] border border-[#E2E8F0] px-3 py-2 text-xs text-[#0A2540]"
          />
          <input
            type="tel"
            placeholder="Téléphone"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="rounded-[12px] border border-[#E2E8F0] px-3 py-2 text-xs text-[#0A2540]"
          />
          <select
            value={type}
            onChange={(e) => setType(e.target.value as 'individual' | 'business')}
            className="rounded-[12px] border border-[#E2E8F0] px-3 py-2 text-xs text-[#0A2540]"
          >
            <option value="individual">Particulier</option>
            <option value="business">Professionnel</option>
          </select>
          <button
            type="submit"
            className="rounded-[12px] bg-[#6D28D9] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#5B21B6]"
          >
            Ajouter client
          </button>
        </form>
      )}

      <div className="tb-dash-card overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#E2E8F0] bg-[#EFF6FF] text-[#0A2540]">
            <tr>
              <th className="px-4 py-3 font-bold">Client</th>
              <th className="px-4 py-3 font-bold">Contact</th>
              <th className="px-4 py-3 font-bold">Type</th>
              <th className="px-4 py-3 font-bold text-right">Commandes</th>
              <th className="px-4 py-3 font-bold text-right">CA Total</th>
              <th className="px-4 py-3 font-bold">Statut</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {customers.map((c) => (
              <tr key={c.id} className="transition-colors hover:bg-[#EFF6FF]/40">
                <td className="px-4 py-3 font-semibold text-[#0A2540]">{c.name}</td>
                <td className="px-4 py-3 text-slate-600">
                  {c.phone} · {c.email}
                </td>
                <td className="px-4 py-3 text-slate-600">{c.type === 'business' ? 'Pro' : 'Particulier'}</td>
                <td className="px-4 py-3 text-right tabular-nums">{c.orderCount}</td>
                <td className="px-4 py-3 text-right font-bold tabular-nums text-[#0A2540]">
                  {formatAriary(c.totalSpent)}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded-[12px] px-2.5 py-0.5 text-[11px] font-semibold ${
                      c.status === 'active' ? 'bg-emerald-50 text-[#16A34A]' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {c.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

interface ReportsSummaryResponse {
  revenueTotal: number;
  avgBasket: number;
  lowStockCount: number;
  searchAnalytics: SearchAnalyticsSummary;
  avgStoreResponseRate: number;
  activeReservationsCount: number;
  afterSalesOpenCount: number;
  b2bRfqsCount: number;
}

const PosReportsSection: React.FC<{ sessions: PosSession[]; orders: Order[] }> = ({ sessions, orders }) => {
  const [summary, setSummary] = useState<ReportsSummaryResponse | null>(null);

  useEffect(() => {
    void apiRequest<ReportsSummaryResponse>('/reports/summary')
      .then((res) => setSummary(res))
      .catch(() => undefined);
  }, []);

  function exportOrdersCsv() {
    const header = ['OrderNumber', 'Date', 'Source', 'Client', 'Status', 'Payment', 'TotalAr'];
    const rows = orders.map((o) => [
      o.orderNumber,
      o.createdAt,
      o.source,
      `"${o.customerName.replace(/"/g, '""')}"`,
      o.status,
      o.paymentStatus,
      String(o.totalAmount),
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `techboutique-commandes-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0A2540]">Caisse, KPI Marketplace &amp; Rapports</h1>
          <p className="text-sm text-slate-600">
            Suivi des encaissements POS, performance recherche, réservations stock et activité B2B / SAV.
          </p>
        </div>
        <button
          type="button"
          onClick={exportOrdersCsv}
          className="tb-active-btn inline-flex items-center gap-1.5 rounded-[12px] px-4 py-2 text-xs font-semibold"
        >
          <Download className="h-3.5 w-3.5" />
          Exporter commandes CSV ({orders.length})
        </button>
      </div>

      {summary && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="tb-dash-card p-4">
              <p className="text-xs text-slate-500">CA confirmé (GMV)</p>
              <p className="mt-1 font-display text-xl font-bold tabular-nums text-[#0A2540]">
                {formatAriary(summary.revenueTotal)}
              </p>
            </div>
            <div className="tb-dash-card p-4">
              <p className="text-xs text-slate-500">Panier moyen</p>
              <p className="mt-1 font-display text-xl font-bold tabular-nums text-[#2563EB]">
                {formatAriary(summary.avgBasket)}
              </p>
            </div>
            <div className="tb-dash-card p-4">
              <p className="text-xs text-slate-500">Recherches sans résultat</p>
              <p className="mt-1 font-display text-xl font-bold tabular-nums text-[#F97316]">
                {summary.searchAnalytics.zeroResultRate}% ({summary.searchAnalytics.zeroResultCount}/
                {summary.searchAnalytics.totalSearches})
              </p>
            </div>
            <div className="tb-dash-card p-4">
              <p className="text-xs text-slate-500">Taux réponse moyen boutiques</p>
              <p className="mt-1 font-display text-xl font-bold tabular-nums text-[#16A34A]">
                {summary.avgStoreResponseRate}%
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="tb-dash-card p-4 text-xs">
              <p className="text-slate-500">Réservations panier actives (15 min)</p>
              <p className="mt-1 font-display text-lg font-bold text-[#0A2540]">{summary.activeReservationsCount}</p>
            </div>
            <div className="tb-dash-card p-4 text-xs">
              <p className="text-slate-500">Dossiers SAV ouverts</p>
              <p className="mt-1 font-display text-lg font-bold text-[#6D28D9]">{summary.afterSalesOpenCount}</p>
            </div>
            <div className="tb-dash-card p-4 text-xs">
              <p className="text-slate-500">Appels d’offres B2B (RFQ)</p>
              <p className="mt-1 font-display text-lg font-bold text-[#2563EB]">{summary.b2bRfqsCount}</p>
            </div>
          </div>

          {summary.searchAnalytics.topZeroQueries.length > 0 && (
            <div className="tb-dash-card p-4 text-xs">
              <h2 className="font-bold text-[#0A2540]">Top requêtes sans résultat (opportunités catalogue)</h2>
              <div className="mt-2 flex flex-wrap gap-2">
                {summary.searchAnalytics.topZeroQueries.map((item) => (
                  <span
                    key={item.query}
                    className="rounded-xl border border-[#F97316]/30 bg-orange-50 px-3 py-1 font-semibold text-[#F97316]"
                  >
                    « {item.query} » · {item.count}×
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {sessions.map((s) => (
          <div key={s.id} className="tb-dash-card p-5 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[#0A2540]">{s.cashierName}</span>
              <span
                className={`rounded-[12px] px-2.5 py-0.5 font-semibold ${
                  s.status === 'open' ? 'bg-emerald-50 text-[#16A34A]' : 'bg-[#EFF6FF] text-[#2563EB]'
                }`}
              >
                {s.status}
              </span>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 text-slate-600">
              <span>Fond initial : {formatAriary(s.openingFloat)}</span>
              <span>Ventes : {s.salesCount}</span>
              <span>Espèces : {formatAriary(s.totalCash)}</span>
              <span>Mobile Money : {formatAriary(s.totalMobileMoney)}</span>
              <span>Carte : {formatAriary(s.totalCard)}</span>
              <span>Crédit : {formatAriary(s.totalCredit)}</span>
            </div>
          </div>
        ))}
      </div>
      <p className="text-xs font-medium text-slate-500 tabular-nums">Total commandes traitées : {orders.length}</p>
    </div>
  );
};

const UsersSection: React.FC<{
  staffUser: PublicStaffUser;
  users: PublicStaffUser[];
  stores: Store[];
  onReload: () => Promise<void>;
  onNotify: (msg: { type: 'ok' | 'err'; text: string }) => void;
}> = ({ staffUser, users, stores, onReload, onNotify }) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<StaffRole>('CASHIER');
  const [selectedStoreIds, setSelectedStoreIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  // Stores an ADMIN can assign are limited to their own; a SUPERADMIN can assign any.
  const assignableStores = useMemo(
    () => (staffUser.role === 'SUPERADMIN' ? stores : stores.filter((s) => staffUser.storeIds.includes(s.id))),
    [stores, staffUser],
  );

  function toggleStore(storeId: string) {
    setSelectedStoreIds((prev) =>
      prev.includes(storeId) ? prev.filter((id) => id !== storeId) : [...prev, storeId],
    );
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    if (selectedStoreIds.length === 0) {
      onNotify({ type: 'err', text: 'Sélectionnez au moins une boutique à attribuer.' });
      return;
    }
    setSubmitting(true);
    try {
      await apiRequest('/users', {
        method: 'POST',
        body: JSON.stringify({ name, email, password, role, storeIds: selectedStoreIds }),
      });
      setName('');
      setEmail('');
      setPassword('');
      setSelectedStoreIds([]);
      setRole('CASHIER');
      await onReload();
      onNotify({ type: 'ok', text: 'Compte créé avec mot de passe haché et boutiques attribuées.' });
    } catch (err) {
      onNotify({ type: 'err', text: err instanceof Error ? err.message : 'Erreur création utilisateur.' });
    } finally {
      setSubmitting(false);
    }
  }

  const storeNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of stores) map.set(s.id, s.name);
    return map;
  }, [stores]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#0A2540]">Utilisateurs &amp; Permissions RBAC</h1>
        <p className="text-sm text-slate-600">
          Gestion des accès par boutique et permissions explicites.
          {staffUser.role === 'SUPERADMIN' && ' Seul le superadmin peut créer un administrateur de boutique.'}
        </p>
      </div>

      <form onSubmit={handleCreateUser} className="tb-dash-card space-y-3 p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <input
            type="text"
            required
            placeholder="Nom complet"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="rounded-[12px] border border-[#E2E8F0] px-3 py-2 text-xs text-[#0A2540]"
          />
          <input
            type="email"
            required
            placeholder="email@techboutique.mg"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="rounded-[12px] border border-[#E2E8F0] px-3 py-2 text-xs text-[#0A2540]"
          />
          <input
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            placeholder="Mot de passe (8+ car., lettres & chiffres)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="rounded-[12px] border border-[#E2E8F0] px-3 py-2 text-xs text-[#0A2540]"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as StaffRole)}
            className="rounded-[12px] border border-[#E2E8F0] px-3 py-2 text-xs text-[#0A2540]"
          >
            <option value="CASHIER">CASHIER</option>
            <option value="MANAGER">MANAGER</option>
            {staffUser.role === 'SUPERADMIN' && <option value="ADMIN">ADMIN (Boutique)</option>}
          </select>
        </div>

        <div>
          <p className="mb-1.5 text-xs font-semibold text-[#0A2540]">Boutiques attribuées</p>
          <div className="flex flex-wrap gap-2">
            {assignableStores.map((s) => {
              const active = selectedStoreIds.includes(s.id);
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => toggleStore(s.id)}
                  className={`rounded-[12px] border px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'border-[#2563EB] bg-[#2563EB] text-white'
                      : 'border-[#E2E8F0] bg-white text-[#0A2540] hover:bg-[#EFF6FF]'
                  }`}
                >
                  {s.name}
                </button>
              );
            })}
            {assignableStores.length === 0 && (
              <span className="text-xs text-slate-400">Aucune boutique disponible à attribuer.</span>
            )}
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="tb-active-btn rounded-[12px] px-4 py-2 text-xs font-semibold disabled:opacity-50"
        >
          {submitting ? 'Création…' : 'Créer compte'}
        </button>
      </form>

      <div className="tb-dash-card overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#E2E8F0] bg-[#EFF6FF] text-[#0A2540]">
            <tr>
              <th className="px-4 py-3 font-bold">Nom</th>
              <th className="px-4 py-3 font-bold">Email</th>
              <th className="px-4 py-3 font-bold">Rôle</th>
              <th className="px-4 py-3 font-bold">Boutiques</th>
              <th className="px-4 py-3 font-bold">Permissions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {users.map((u) => (
              <tr key={u.id} className="transition-colors hover:bg-[#EFF6FF]/40">
                <td className="px-4 py-3 font-semibold text-[#0A2540]">{u.name}</td>
                <td className="px-4 py-3 font-mono text-slate-600">{u.email}</td>
                <td className="px-4 py-3 font-bold text-[#2563EB]">{u.role}</td>
                <td className="px-4 py-3 text-slate-600">
                  {u.storeIds.map((id) => storeNameById.get(id) ?? id).join(', ')}
                </td>
                <td className="px-4 py-3 text-slate-500">{u.permissions.join(', ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

const SuperadminStoresSection: React.FC<{
  stores: Store[];
  onReload: () => Promise<void>;
  onNotify: (msg: { type: 'ok' | 'err'; text: string }) => void;
}> = ({ stores, onReload, onNotify }) => {
  const [name, setName] = useState('');
  const [city, setCity] = useState('Antananarivo');
  const [specialty, setSpecialty] = useState('');

  async function handleCreateStore(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/stores', {
        method: 'POST',
        body: JSON.stringify({ name, city, specialty, subscriptionPlan: 'pro' }),
      });
      setName('');
      setSpecialty('');
      await onReload();
      onNotify({ type: 'ok', text: 'Nouvelle boutique créée et activée.' });
    } catch (err) {
      onNotify({ type: 'err', text: err instanceof Error ? err.message : 'Erreur création boutique.' });
    }
  }

  return (
    <div className="space-y-6">
      {/* Superadmin theme: Midnight Navy + Violet + Yellow */}
      <div className="rounded-[16px] bg-gradient-to-r from-[#061A2C] via-[#0A2540] to-[#6D28D9] p-6 text-white shadow-[0_6px_18px_rgba(109,40,217,0.25)]">
        <span className="inline-flex rounded-[12px] bg-[#FACC15] px-2.5 py-0.5 text-[11px] font-bold text-[#061A2C]">
          Console Superadmin
        </span>
        <h1 className="mt-2 font-display text-2xl font-bold">Boutiques partenaires ({stores.length})</h1>
        <p className="mt-1 text-sm text-slate-200">Création, gouvernance et supervision multi-boutiques.</p>
      </div>

      <form onSubmit={handleCreateStore} className="tb-dash-card grid grid-cols-1 gap-3 border-[#8B5CF6]/40 p-4 sm:grid-cols-4">
        <input
          type="text"
          required
          placeholder="Nom de la boutique"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="rounded-[12px] border border-[#E2E8F0] px-3 py-2 text-xs text-[#0A2540]"
        />
        <input
          type="text"
          placeholder="Ville"
          value={city}
          onChange={(e) => setCity(e.target.value)}
          className="rounded-[12px] border border-[#E2E8F0] px-3 py-2 text-xs text-[#0A2540]"
        />
        <input
          type="text"
          placeholder="Spécialité"
          value={specialty}
          onChange={(e) => setSpecialty(e.target.value)}
          className="rounded-[12px] border border-[#E2E8F0] px-3 py-2 text-xs text-[#0A2540]"
        />
        <button
          type="submit"
          className="rounded-[12px] bg-[#6D28D9] px-4 py-2 text-xs font-semibold text-white shadow-[0_6px_18px_rgba(109,40,217,0.28)] transition-all duration-180 hover:bg-[#5B21B6]"
        >
          Créer boutique
        </button>
      </form>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {stores.map((s) => (
          <div key={s.id} className="tb-dash-card tb-dash-card-hover flex items-center justify-between p-4 text-xs">
            <div>
              <p className="font-bold text-[#0A2540]">{s.name}</p>
              <p className="text-slate-500">
                {s.city} · {s.specialty}
              </p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-[12px] bg-[#061A2C] px-3 py-1 font-bold text-[#FACC15]">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#22C55E]" />
              {s.subscriptionPlan}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

const SuperadminSubscriptionsSection: React.FC<{
  subscriptions: SubscriptionRecord[];
  onReload: () => Promise<void>;
}> = ({ subscriptions, onReload }) => {
  async function toggleStatus(sub: SubscriptionRecord) {
    await apiRequest(`/subscriptions/${sub.id}`, {
      method: 'PUT',
      body: JSON.stringify({ status: sub.status === 'active' ? 'suspended' : 'active' }),
    });
    await onReload();
  }

  return (
    <div className="space-y-5">
      <div className="rounded-[16px] bg-gradient-to-r from-[#061A2C] via-[#0A2540] to-[#6D28D9] p-6 text-white shadow-[0_6px_18px_rgba(109,40,217,0.25)]">
        <span className="inline-flex rounded-[12px] bg-[#FACC15] px-2.5 py-0.5 text-[11px] font-bold text-[#061A2C]">
          Console Superadmin
        </span>
        <h1 className="mt-2 font-display text-2xl font-bold">Abonnements SaaS</h1>
        <p className="mt-1 text-sm text-slate-200">Facturation et plans des boutiques TechBoutique.</p>
      </div>
      <div className="tb-dash-card overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#E2E8F0] bg-[#061A2C] text-white">
            <tr>
              <th className="px-4 py-3 font-bold">Boutique</th>
              <th className="px-4 py-3 font-bold">Plan</th>
              <th className="px-4 py-3 font-bold text-right">Mensualité</th>
              <th className="px-4 py-3 font-bold">Renouvellement</th>
              <th className="px-4 py-3 font-bold">Statut</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {subscriptions.map((sub) => (
              <tr key={sub.id} className="transition-colors hover:bg-[#EFF6FF]/40">
                <td className="px-4 py-3 font-semibold text-[#0A2540]">{sub.storeName}</td>
                <td className="px-4 py-3 uppercase font-bold text-[#6D28D9]">{sub.plan}</td>
                <td className="px-4 py-3 text-right font-bold tabular-nums text-[#0A2540]">
                  {formatAriary(sub.monthlyFee)}
                </td>
                <td className="px-4 py-3 tabular-nums text-slate-600">{sub.renewalDate}</td>
                <td className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => toggleStatus(sub)}
                    className={`rounded-[12px] px-2.5 py-0.5 text-[11px] font-semibold ${
                      sub.status === 'active'
                        ? 'bg-emerald-50 text-[#16A34A]'
                        : 'bg-red-50 text-[#DC2626]'
                    }`}
                  >
                    {sub.status}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

const AuditSection: React.FC<{ logs: AuditLog[] }> = ({ logs }) => (
  <div className="space-y-5">
    <div>
      <h1 className="font-display text-2xl font-bold text-[#0A2540]">Journal d’audit immuable</h1>
      <p className="text-sm text-slate-600">Traçabilité complète des opérations sensibles.</p>
    </div>
    <div className="tb-dash-card overflow-x-auto">
      <table className="w-full text-left text-xs">
        <thead className="border-b border-[#E2E8F0] bg-[#EFF6FF] text-[#0A2540]">
          <tr>
            <th className="px-4 py-3 font-bold">Horodatage</th>
            <th className="px-4 py-3 font-bold">Action</th>
            <th className="px-4 py-3 font-bold">Acteur</th>
            <th className="px-4 py-3 font-bold">Détail</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#E2E8F0]">
          {logs.length === 0 ? (
            <tr>
              <td colSpan={4} className="px-4 py-8 text-center text-slate-400">
                Aucune entrée d’audit enregistrée pour le moment.
              </td>
            </tr>
          ) : (
            logs.map((l) => (
              <tr key={l.id} className="transition-colors hover:bg-[#EFF6FF]/40">
                <td className="px-4 py-2.5 font-mono text-slate-500">
                  {new Date(l.createdAt).toLocaleString('fr-FR')}
                </td>
                <td className="px-4 py-2.5 font-mono font-semibold text-[#0A2540]">
                  {l.entityType}.{l.action}
                </td>
                <td className="px-4 py-2.5 text-slate-700">{l.actorName}</td>
                <td className="px-4 py-2.5 text-slate-600">{l.summary}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  </div>
);
