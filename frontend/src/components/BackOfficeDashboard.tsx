import React, { useMemo, useState } from 'react';
import { ShoppingCart } from 'lucide-react';
import type {
  CatalogSnapshot,
  Customer,
  Order,
  Product,
  PublicStaffUser,
  StockRecord,
} from '../../../shared/types.ts';
import { formatAriary, hasPermission } from '../../../shared/rules.ts';
import {
  DashCapsuleBarChartCard,
  DashLineChartCard,
  DashTrendAreaCard,
} from './DashboardWidgets.tsx';

interface BackOfficeDashboardProps {
  staffUser: PublicStaffUser;
  snapshot: CatalogSnapshot;
  orders: Order[];
  products: Product[];
  stock: StockRecord[];
  customers: Customer[];
  onSelectModule: (module: string) => void;
}

export function BackOfficeDashboard({
  staffUser,
  snapshot,
  orders,
  products,
  stock,
  customers,
  onSelectModule,
}: BackOfficeDashboardProps) {
  // Derived data
  const paidOrders = useMemo(() => orders.filter((o) => o.paymentStatus === 'paid'), [orders]);
  const pendingOrders = useMemo(
    () => orders.filter((o) => o.status === 'pending' || o.status === 'preparing'),
    [orders],
  );
  const paidRevenue = paidOrders.reduce((sum, o) => sum + o.totalAmount, 0);
  const lowStock = stock.filter((s) => s.available < s.alertThreshold).length;
  const totalStock = stock.reduce((sum, s) => sum + s.available, 0);
  const paidRatePct = orders.length > 0 ? Math.round((paidOrders.length / orders.length) * 100) : 0;
  const fulfillmentPct = orders.length > 0 ? Math.round((orders.filter((o) => o.status === 'completed' || o.status === 'ready').length / orders.length) * 100) : 0;
  const orderTrendPoints = useMemo(
    () => paidOrders.slice(0, 5).reverse().map((o) => ({
      label: o.orderNumber.replace('CMD-', '#'),
      primary: o.totalAmount,
      primaryDisplay: formatAriary(o.totalAmount),
    })),
    [paidOrders],
  );

  const visibleStores = useMemo(
    () => snapshot.stores.filter(
      (store) => staffUser.role === 'SUPERADMIN' || staffUser.storeIds.includes(store.id),
    ),
    [snapshot.stores, staffUser.role, staffUser.storeIds],
  );

  const topStores = useMemo(
    () => visibleStores
      .map((store) => ({
        store,
        revenue: paidOrders.reduce((total, order) => {
          const allocation = order.storeAllocations.find((item) => item.storeId === store.id);
          return total + (allocation?.subtotal ?? 0);
        }, 0),
      }))
      .filter((item) => item.revenue > 0)
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6),
    [visibleStores, paidOrders],
  );

  const storeBarItems = useMemo(
    () => topStores.map(({ store, revenue }) => ({
          label: store.name.split(' ')[0],
          value: revenue,
          displayValue: formatAriary(revenue),
          detailText: `${store.name} · ${store.city}`,
          highlight: false,
        })),
    [topStores],
  );

  const spotlightSlides = [
    hasPermission(staffUser, 'orders.view') && {
      tag: 'Info du jour',
      title: paidOrders.length > 0 ? `${paidOrders.length} commandes payées` : 'Aucune vente enregistrée',
      body: paidOrders.length > 0
        ? `Chiffre d'affaires réel : ${formatAriary(paidRevenue)} sur ${paidOrders.length} commandes payées.`
        : 'Les indicateurs apparaîtront dès qu’une commande sera payée.',
      ctaLabel: 'Voir les commandes',
      action: () => onSelectModule('orders'),
    },
    staffUser.role !== 'SUPERADMIN' && hasPermission(staffUser, 'stock.view') && {
      tag: 'Stock',
      title: stock.length === 0 ? 'Aucune donnée de stock' : lowStock > 0 ? `${lowStock} alerte(s) stock` : 'Stock à jour',
      body: lowStock > 0
        ? `${lowStock} produit(s) sont sous le seuil d'alerte. Pensez à réapprovisionner.`
        : stock.length > 0 ? `${totalStock} unité(s) disponibles selon les données chargées.` : 'Les données de stock ne sont pas encore disponibles.',
      ctaLabel: 'Gérer le stock',
      action: () => onSelectModule('stock'),
    },
    staffUser.role !== 'SUPERADMIN' && hasPermission(staffUser, 'catalog.view') && {
      tag: 'Catalogue',
      title: `${products.length} produit(s)`,
      body: products.length > 0
        ? 'Nombre de produits présents dans le catalogue de votre périmètre.'
        : 'Aucun produit présent dans le catalogue de votre périmètre.',
      ctaLabel: 'Voir le catalogue',
      action: () => onSelectModule('products'),
    },
    hasPermission(staffUser, 'reports.view') && {
      tag: 'Performance',
      title: orders.length > 0 ? `${fulfillmentPct}% de fulfillment` : 'Aucune commande',
      body: orders.length > 0
        ? `${orders.filter((o) => o.status === 'completed' || o.status === 'ready').length} commandes sur ${orders.length} sont prêtes ou terminées.`
        : 'Les indicateurs apparaîtront dès la réception des premières commandes.',
      ctaLabel: 'Voir les performances',
      action: () => onSelectModule('pos_reports'),
    },
  ].filter((slide): slide is NonNullable<typeof slide> => Boolean(slide));

  const [spotlightIdx, setSpotlightIdx] = useState(0);
  const currentSpotlight = spotlightSlides.length > 0
    ? spotlightSlides[spotlightIdx % spotlightSlides.length]
    : null;

  // Recent orders for tracking list
  const recentOrders = orders.slice(0, 4);
  const orderProgress = (o: Order) => {
    const statuses = ['pending', 'confirmed', 'preparing', 'ready', 'completed'];
    const idx = statuses.indexOf(o.status);
    return idx >= 0 ? ((idx + 1) / statuses.length) * 100 : 0;
  };

  const initials = staffUser.name.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '').join('');

  return (
    <div className="min-w-0">
      {/* Contenu principal */}
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Grille supérieure 4 colonnes */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4">
          {/* Carte 1 : Graphique linéaire */}
          {hasPermission(staffUser, 'orders.view') && <div className="xl:col-span-1">
            <DashLineChartCard
              title="Montants des commandes payées"
              actionLabel={hasPermission(staffUser, 'orders.view') ? 'Détails' : undefined}
              onAction={hasPermission(staffUser, 'orders.view') ? () => onSelectModule('orders') : undefined}
              primaryLabel={`${paidOrders.length} Payées`}
              secondaryLabel={`${pendingOrders.length} En cours`}
              points={orderTrendPoints}
            />
          </div>}

          {/* Carte 2 : Carte bleue mise en avant */}
          <div className="xl:col-span-1">
            <div className="relative rounded-[22px] bg-[#3B66F5] p-5 text-white shadow-lg shadow-[#3B66F5]/25 overflow-hidden flex flex-col justify-between min-h-[200px]">
              <div className="absolute top-[-30%] right-[-20%] w-[60%] h-[60%] rounded-full bg-white/10 blur-[40px]" />
            {currentSpotlight ? <div className="relative z-10">
                <div className="flex items-center justify-between mb-3">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-0.5 text-[10px] font-bold text-white">
                    <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                    {currentSpotlight.tag}
                  </span>
                {currentSpotlight.action && (
                  <button
                    type="button"
                    onClick={currentSpotlight.action}
                    className="rounded-full bg-white px-3 py-1 text-[10px] font-bold text-[#3B66F5] hover:bg-slate-100 transition-colors"
                  >
                    {currentSpotlight.ctaLabel}
                  </button>
                )}
              </div>
              <h3 className="font-display text-lg font-bold mb-2">{currentSpotlight.title}</h3>
              <p className="text-xs text-blue-100 leading-relaxed">{currentSpotlight.body}</p>
            </div> : <p className="relative z-10 text-sm text-blue-100">Aucun indicateur disponible pour votre rôle.</p>}
            {spotlightSlides.length > 1 && <div className="relative z-10 flex items-center gap-1.5 mt-4">
              {spotlightSlides.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setSpotlightIdx(idx)}
                    className={`h-1.5 flex-1 rounded-full transition-all ${
                      spotlightIdx % spotlightSlides.length === idx ? 'bg-white' : 'bg-white/30 hover:bg-white/50'
                    }`}
                  />
                ))}
              </div>}
            </div>
          </div>

          {/* Carte 3 : KPI + courbe en escalier */}
          {hasPermission(staffUser, 'orders.view') && <div className="xl:col-span-1">
            <DashTrendAreaCard
              title="Chiffre d'Affaires"
              headlineValue={formatAriary(paidRevenue)}
              deltaText={`Commandes payées : ${paidRatePct}%`}
              values={paidOrders.length >= 2 ? paidOrders.slice(0, 5).reverse().map((o) => o.totalAmount) : []}
              labels={paidOrders.length >= 2 ? paidOrders.slice(0, 5).reverse().map((o) => o.orderNumber.replace('CMD-', '#')) : []}
              onMore={hasPermission(staffUser, 'reports.view') ? () => onSelectModule('pos_reports') : undefined}
            />
          </div>}

          {/* Carte 4 : Liste de suivi */}
          {hasPermission(staffUser, 'orders.view') && <div className="xl:col-span-1">
            <div className="rounded-[22px] border border-[#E8EDF5] bg-white dark:bg-[#111C32] dark:border-[#1E293B] p-5 shadow-sm flex flex-col">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-display text-sm font-bold text-[#0A2540] dark:text-white">Suivi commandes</h3>
                {hasPermission(staffUser, 'orders.view') && <button
                  type="button"
                  onClick={() => onSelectModule('orders')}
                  className="text-[10px] font-bold text-[#3B66F5] hover:underline"
                >
                  Voir tout
                </button>}
              </div>
              <div className="space-y-3 flex-1">
                {recentOrders.length > 0 ? (
                  recentOrders.map((o) => (
                    <div key={o.id} className="flex items-center gap-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#EFF6FF] text-[#3B66F5] dark:bg-blue-950/50">
                        <ShoppingCart className="h-3.5 w-3.5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-[#0A2540] dark:text-white truncate">
                          {o.orderNumber}
                        </p>
                        <p className="text-[10px] text-slate-400 truncate">{o.customerName}</p>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span className="text-[10px] font-bold tabular-nums text-[#0A2540] dark:text-white">
                          {formatAriary(o.totalAmount)}
                        </span>
                        <div className="h-1 w-16 rounded-full bg-[#F1F5F9] dark:bg-[#1E293B] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#3B66F5]"
                            style={{ width: `${orderProgress(o)}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-slate-400 text-center py-4">Aucune commande récente</p>
                )}
              </div>
            </div>
          </div>}
        </div>

        {/* Grille inférieure 3 colonnes asymétriques */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Carte gauche : Récapitulatif entité (~30%) */}
          <div className="lg:col-span-3">
            <div className="rounded-[22px] border border-[#E8EDF5] bg-white dark:bg-[#111C32] dark:border-[#1E293B] p-5 shadow-sm">
              <h3 className="font-display text-sm font-bold text-[#0A2540] dark:text-white mb-4">
                Profil & Périmètre
              </h3>
              <div className="flex items-center gap-3 mb-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#0A2540] text-white font-display text-sm font-bold">
                  {initials || 'BO'}
                </div>
                <div>
                  <p className="font-bold text-sm text-[#0A2540] dark:text-white">{staffUser.name}</p>
                  <p className="text-[10px] text-slate-500">{staffUser.role}</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-[#F8FAFC] dark:bg-[#1E293B] p-3">
                  <p className="text-[10px] font-bold text-slate-400 uppercase">Boutiques</p>
                  <p className="font-display text-lg font-bold text-[#0A2540] dark:text-white mt-1">
                    {staffUser.role === 'SUPERADMIN' ? snapshot.stores.length : staffUser.storeIds.length}
                  </p>
                </div>
                <div className="rounded-xl bg-[#F8FAFC] dark:bg-[#1E293B] p-3">
                  <p className="text-[10px] font-bold text-slate-400 uppercase">Produits</p>
                  <p className="font-display text-lg font-bold text-[#0A2540] dark:text-white mt-1">
                    {hasPermission(staffUser, 'catalog.view') && staffUser.role !== 'SUPERADMIN' ? products.length : '—'}
                  </p>
                </div>
                <div className="rounded-xl bg-[#F8FAFC] dark:bg-[#1E293B] p-3">
                  <p className="text-[10px] font-bold text-slate-400 uppercase">Clients</p>
                  <p className="font-display text-lg font-bold text-[#0A2540] dark:text-white mt-1">
                    {hasPermission(staffUser, 'customers.view') ? customers.length : '—'}
                  </p>
                </div>
                <div className="rounded-xl bg-[#F8FAFC] dark:bg-[#1E293B] p-3">
                  <p className="text-[10px] font-bold text-slate-400 uppercase">Stock total</p>
                  <p className="font-display text-lg font-bold text-[#0A2540] dark:text-white mt-1">
                    {hasPermission(staffUser, 'stock.view') ? totalStock : '—'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Carte centrale : Histogramme (~45%) */}
          <div className={staffUser.role === 'SUPERADMIN' ? 'lg:col-span-5' : 'lg:col-span-9'}>
            <DashCapsuleBarChartCard
              title={staffUser.role === 'SUPERADMIN' ? 'Ventes par boutique' : 'Ventes des boutiques de votre périmètre'}
              actionLabel={hasPermission(staffUser, 'reports.view') ? 'Rapports' : undefined}
              onAction={hasPermission(staffUser, 'reports.view') ? () => onSelectModule('pos_reports') : undefined}
              items={storeBarItems}
            />
          </div>

          {staffUser.role === 'SUPERADMIN' && <div className="lg:col-span-4">
            <div className="rounded-[22px] border border-[#E8EDF5] bg-white dark:bg-[#111C32] dark:border-[#1E293B] p-5 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-display text-sm font-bold text-[#0A2540] dark:text-white">
                  Boutiques avec ventes
                </h3>
                {hasPermission(staffUser, 'stores.manage') && <button
                  type="button"
                  onClick={() => onSelectModule('stores')}
                  className="text-[10px] font-bold text-[#3B66F5] hover:underline"
                >
                  Voir tout
                </button>}
              </div>
              <div className="space-y-3">
                {topStores.slice(0, 3).map(({ store, revenue }, idx) => {
                  return (
                    <div key={store.id} className="flex items-center gap-3">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#EFF6FF] text-[#3B66F5] font-display text-[10px] font-bold dark:bg-blue-950/50">
                        #{idx + 1}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-[#0A2540] dark:text-white truncate">{store.name}</p>
                        <p className="text-[10px] text-slate-400">{formatAriary(revenue)}</p>
                      </div>
                      {hasPermission(staffUser, 'stores.manage') && <button
                        type="button"
                        onClick={() => onSelectModule('stores')}
                        className="rounded-full border border-[#E2E8F0] px-2.5 py-1 text-[10px] font-semibold text-slate-500 hover:border-[#3B66F5] hover:text-[#3B66F5] dark:border-[#334155] transition-colors"
                      >
                        Détails
                      </button>}
                    </div>
                  );
                })}
                {topStores.length === 0 && (
                  <p className="text-xs text-slate-400 text-center py-4">Aucune vente réelle enregistrée.</p>
                )}
              </div>
            </div>
          </div>}
        </div>
      </div>
    </div>
  );
}