import React, { useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowRight,
  Bell,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Download,
  Filter,
  Grid,
  HelpCircle,
  LayoutGrid,
  Menu,
  MoreHorizontal,
  Package,
  Plus,
  Search,
  Settings,
  Shield,
  ShoppingCart,
  SlidersHorizontal,
  Store,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import type {
  CatalogSnapshot,
  Customer,
  Order,
  Product,
  PublicStaffUser,
  StockRecord,
} from '../../../shared/types.ts';
import { formatAriary } from '../../../shared/rules.ts';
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

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Vue d\'ensemble', icon: LayoutGrid },
  { id: 'orders', label: 'Commandes', icon: ShoppingCart },
  { id: 'products', label: 'Catalogue', icon: Package },
  { id: 'customers', label: 'Clients', icon: Users },
];

export function BackOfficeDashboard({
  staffUser,
  snapshot,
  orders,
  products,
  stock,
  customers,
  onSelectModule,
}: BackOfficeDashboardProps) {
  const [activeNav, setActiveNav] = useState('dashboard');
  const [showNotifications, setShowNotifications] = useState(false);
  const [showProfile, setShowProfile] = useState(false);

  // Derived data
  const paidOrders = orders.filter((o) => o.paymentStatus === 'paid');
  const pendingOrders = orders.filter((o) => o.status === 'pending' || o.status === 'preparing');
  const paidRevenue = paidOrders.reduce((sum, o) => sum + o.totalAmount, 0);
  const lowStock = stock.filter((s) => s.available < s.alertThreshold).length;
  const totalStock = stock.reduce((sum, s) => sum + s.available, 0);
  const paidRatePct = orders.length > 0 ? Math.round((paidOrders.length / orders.length) * 100) : 0;
  const fulfillmentPct = orders.length > 0 ? Math.round((orders.filter((o) => o.status === 'completed' || o.status === 'ready').length / orders.length) * 100) : 0;
  const healthyStockPct = stock.length > 0 ? Math.round(((stock.length - lowStock) / stock.length) * 100) : 100;

  // Chart data
  const orderTrendPoints = useMemo(
    () =>
      paidOrders.length >= 2
        ? paidOrders.slice(0, 5).reverse().map((o, i) => ({
            label: o.orderNumber.replace('CMD-', '#'),
            primary: Math.max(0, Math.round(o.totalAmount / 50000)),
            secondary: i + 1,
          }))
        : [
            { label: 'Lun', primary: 12, secondary: 8 },
            { label: 'Mar', primary: 18, secondary: 12 },
            { label: 'Mer', primary: 14, secondary: 16 },
            { label: 'Jeu', primary: 22, secondary: 18 },
            { label: 'Ven', primary: 28, secondary: 24 },
            { label: 'Sam', primary: 24, secondary: 20 },
            { label: 'Dim', primary: 16, secondary: 14 },
          ],
    [paidOrders],
  );

  const storeBarItems = useMemo(
    () =>
      snapshot.stores.slice(0, 6).map((st) => {
        const storeSpend = paidOrders.reduce((acc, o) => {
          const alloc = o.storeAllocations.find((a) => a.storeId === st.id);
          return acc + (alloc?.subtotal ?? 0);
        }, 0);
        return {
          label: st.name.split(' ')[0],
          value: storeSpend,
          displayValue: storeSpend > 0 ? formatAriary(storeSpend) : '0 Ar',
          detailText: `${st.name} · ${st.city}`,
          highlight: storeSpend > 0,
        };
      }),
    [snapshot.stores, paidOrders],
  );

  // Spotlight slides for blue card
  const spotlightSlides = [
    {
      tag: 'Info du jour',
      title: paidOrders.length > 0 ? `${paidOrders.length} commandes payées` : 'Catalogue prêt',
      body: paidOrders.length > 0
        ? `Chiffre d'affaires de ${formatAriary(paidRevenue)} réalisé sur ${paidOrders.length} commandes. Continuez sur votre lancée !`
        : 'Ajoutez vos premiers produits et commencez à vendre dès aujourd\'hui.',
      ctaLabel: 'Voir les commandes',
      action: () => onSelectModule('orders'),
    },
    {
      tag: 'Stock',
      title: lowStock > 0 ? `${lowStock} alerte(s) stock` : 'Stock optimal',
      body: lowStock > 0
        ? `${lowStock} produit(s) sont sous le seuil d'alerte. Pensez à réapprovisionner.`
        : `Votre stock est en bonne santé. ${totalStock} unité(s) disponibles au total.`,
      ctaLabel: 'Gérer le stock',
      action: () => onSelectModule('stock'),
    },
    {
      tag: 'Performance',
      title: `${fulfillmentPct}% de fulfillment`,
      body: `${orders.filter((o) => o.status === 'completed' || o.status === 'ready').length} commandes sur ${orders.length} sont prêtes ou terminées.`,
      ctaLabel: 'Voir les performances',
      action: () => onSelectModule('pos_reports'),
    },
  ];

  const [spotlightIdx, setSpotlightIdx] = useState(0);
  const currentSpotlight = spotlightSlides[spotlightIdx % spotlightSlides.length];

  // Recent orders for tracking list
  const recentOrders = orders.slice(0, 4);
  const orderProgress = (o: Order) => {
    const statuses = ['pending', 'confirmed', 'preparing', 'ready', 'completed'];
    const idx = statuses.indexOf(o.status);
    return idx >= 0 ? ((idx + 1) / statuses.length) * 100 : 0;
  };

  const initials = staffUser.name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <div className="min-h-screen bg-[#F1F5F9] dark:bg-[#0F172A]">
      {/* Navbar supérieure */}
      <nav className="sticky top-0 z-40 bg-white dark:bg-[#0F172A] border-b border-[#E2E8F0] dark:border-[#1E293B]">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            {/* Logo */}
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#3B66F5] text-white font-bold text-sm">
                TB
              </div>
              <span className="font-display text-lg font-bold text-[#0A2540] dark:text-white">
                TechBoutique
              </span>
            </div>

            {/* Navigation centrée */}
            <div className="hidden md:flex items-center gap-1 rounded-full bg-[#F8FAFC] dark:bg-[#1E293B] p-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeNav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveNav(item.id);
                      onSelectModule(item.id === 'dashboard' ? 'dashboard' : item.id);
                    }}
                    className={`flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-all ${
                      active
                        ? 'bg-[#3B66F5] text-white shadow-md'
                        : 'text-slate-600 hover:text-[#0A2540] dark:text-slate-300 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {item.label}
                  </button>
                );
              })}
            </div>

            {/* Icônes + Avatar */}
            <div className="flex items-center gap-3">
              <button
                type="button"
                className="flex h-9 w-9 items-center justify-center rounded-full text-slate-500 hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] transition-colors"
                aria-label="Paramètres"
              >
                <Settings className="h-4 w-4" />
              </button>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowNotifications((v) => !v)}
                  className="flex h-9 w-9 items-center justify-center rounded-full text-slate-500 hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] transition-colors"
                  aria-label="Notifications"
                >
                  <Bell className="h-4 w-4" />
                  {lowStock > 0 && (
                    <span className="absolute top-1.5 right-1.5 flex h-2 w-2 items-center justify-center rounded-full bg-[#EF4444]" />
                  )}
                </button>
                {showNotifications && (
                  <div className="absolute right-0 top-11 w-72 rounded-2xl border border-[#E2E8F0] bg-white dark:bg-[#1E293B] dark:border-[#334155] shadow-lg p-3 z-50">
                    <p className="text-xs font-bold text-[#0A2540] dark:text-white mb-2">Notifications</p>
                    {lowStock > 0 && (
                      <div className="rounded-xl bg-red-50 dark:bg-red-900/20 p-2.5 mb-2">
                        <p className="text-xs font-semibold text-[#DC2626]">{lowStock} alerte(s) stock</p>
                        <p className="text-[10px] text-slate-500 mt-0.5">Produits sous le seuil d'alerte</p>
                      </div>
                    )}
                    {pendingOrders.length > 0 && (
                      <div className="rounded-xl bg-yellow-50 dark:bg-yellow-900/20 p-2.5">
                        <p className="text-xs font-semibold text-[#D97706]">{pendingOrders.length} commande(s) en attente</p>
                        <p className="text-[10px] text-slate-500 mt-0.5">À traiter rapidement</p>
                      </div>
                    )}
                    {lowStock === 0 && pendingOrders.length === 0 && (
                      <p className="text-xs text-slate-400 text-center py-2">Aucune notification</p>
                    )}
                  </div>
                )}
              </div>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowProfile((v) => !v)}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0A2540] text-white text-xs font-bold"
                >
                  {initials || 'BO'}
                </button>
                {showProfile && (
                  <div className="absolute right-0 top-11 w-56 rounded-2xl border border-[#E2E8F0] bg-white dark:bg-[#1E293B] dark:border-[#334155] shadow-lg p-3 z-50">
                    <p className="text-xs font-bold text-[#0A2540] dark:text-white">{staffUser.name}</p>
                    <p className="text-[10px] text-slate-500 mt-0.5">{staffUser.role} · {staffUser.email}</p>
                    <div className="mt-2 pt-2 border-t border-[#E2E8F0] dark:border-[#334155]">
                      <button
                        type="button"
                        onClick={() => onSelectModule('profile')}
                        className="w-full text-left text-xs text-slate-600 dark:text-slate-300 hover:text-[#3B66F5] py-1"
                      >
                        Mon profil
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectModule('security')}
                        className="w-full text-left text-xs text-slate-600 dark:text-slate-300 hover:text-[#3B66F5] py-1"
                      >
                        Sécurité
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </nav>

      {/* Contenu principal */}
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Header avec titre + bouton */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#0A2540] dark:text-white sm:text-3xl">
              Bonjour, <span className="text-[#3B66F5]">{staffUser.name}!</span>
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Voici un aperçu de l'activité de votre boutique aujourd'hui.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSelectModule('products')}
            className="inline-flex items-center gap-2 rounded-full bg-[#3B66F5] px-5 py-2.5 text-xs font-semibold text-white shadow-lg shadow-[#3B66F5]/30 hover:bg-[#2563EB] transition-all"
          >
            <Plus className="h-4 w-4" />
            Nouveau produit
          </button>
        </div>

        {/* Toolbar en pilules */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onSelectModule('dashboard')}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-white dark:bg-[#1E293B] dark:border-[#334155] px-3.5 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:border-[#3B66F5] transition-colors"
            >
              <Filter className="h-3.5 w-3.5" />
              Filtre
            </button>
            <button
              type="button"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-white dark:bg-[#1E293B] dark:border-[#334155] px-3.5 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:border-[#3B66F5] transition-colors"
            >
              Ce mois-ci
              <ChevronDown className="h-3 w-3" />
            </button>
            <button
              type="button"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-white dark:bg-[#1E293B] dark:border-[#334155] px-3.5 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:border-[#3B66F5] transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
              Exporter
            </button>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-2 left-3 h-3.5 w-3.5 text-slate-400" />
              <input
                type="search"
                placeholder="Rechercher..."
                className="w-48 rounded-full border border-[#E2E8F0] bg-white dark:bg-[#1E293B] dark:border-[#334155] py-1.5 pl-8 pr-3 text-xs text-slate-600 dark:text-slate-300 focus:border-[#3B66F5] focus:outline-none"
              />
            </div>
            <button
              type="button"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E2E8F0] bg-white dark:bg-[#1E293B] dark:border-[#334155] text-slate-500 hover:text-[#3B66F5] transition-colors"
              aria-label="Support"
            >
              <HelpCircle className="h-4 w-4" />
            </button>
            <button
              type="button"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E2E8F0] bg-white dark:bg-[#1E293B] dark:border-[#334155] text-slate-500 hover:text-[#3B66F5] transition-colors"
              aria-label="Disposition"
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Grille supérieure 4 colonnes */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4">
          {/* Carte 1 : Graphique linéaire */}
          <div className="xl:col-span-1">
            <DashLineChartCard
              title="Flux Commandes"
              actionLabel="Détails"
              onAction={() => onSelectModule('orders')}
              primaryLabel={`${paidOrders.length} Payées`}
              secondaryLabel={`${pendingOrders.length} Attente`}
              points={orderTrendPoints}
            />
          </div>

          {/* Carte 2 : Carte bleue mise en avant */}
          <div className="xl:col-span-1">
            <div className="relative rounded-[22px] bg-[#3B66F5] p-5 text-white shadow-lg shadow-[#3B66F5]/25 overflow-hidden flex flex-col justify-between min-h-[200px]">
              <div className="absolute top-[-30%] right-[-20%] w-[60%] h-[60%] rounded-full bg-white/10 blur-[40px]" />
              <div className="relative z-10">
                <div className="flex items-center justify-between mb-3">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-0.5 text-[10px] font-bold text-white">
                    <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                    {currentSpotlight.tag}
                  </span>
                  <button
                    type="button"
                    onClick={currentSpotlight.action}
                    className="rounded-full bg-white px-3 py-1 text-[10px] font-bold text-[#3B66F5] hover:bg-slate-100 transition-colors"
                  >
                    {currentSpotlight.ctaLabel}
                  </button>
                </div>
                <h3 className="font-display text-lg font-bold mb-2">{currentSpotlight.title}</h3>
                <p className="text-xs text-blue-100 leading-relaxed">{currentSpotlight.body}</p>
              </div>
              <div className="relative z-10 flex items-center gap-1.5 mt-4">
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
              </div>
            </div>
          </div>

          {/* Carte 3 : KPI + courbe en escalier */}
          <div className="xl:col-span-1">
            <DashTrendAreaCard
              title="Chiffre d'Affaires"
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

          {/* Carte 4 : Liste de suivi */}
          <div className="xl:col-span-1">
            <div className="rounded-[22px] border border-[#E8EDF5] bg-white dark:bg-[#111C32] dark:border-[#1E293B] p-5 shadow-sm flex flex-col">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-display text-sm font-bold text-[#0A2540] dark:text-white">Suivi commandes</h3>
                <button
                  type="button"
                  onClick={() => onSelectModule('orders')}
                  className="text-[10px] font-bold text-[#3B66F5] hover:underline"
                >
                  Voir tout
                </button>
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
          </div>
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
                    {staffUser.storeIds.length}
                  </p>
                </div>
                <div className="rounded-xl bg-[#F8FAFC] dark:bg-[#1E293B] p-3">
                  <p className="text-[10px] font-bold text-slate-400 uppercase">Produits</p>
                  <p className="font-display text-lg font-bold text-[#0A2540] dark:text-white mt-1">
                    {products.length}
                  </p>
                </div>
                <div className="rounded-xl bg-[#F8FAFC] dark:bg-[#1E293B] p-3">
                  <p className="text-[10px] font-bold text-slate-400 uppercase">Clients</p>
                  <p className="font-display text-lg font-bold text-[#0A2540] dark:text-white mt-1">
                    {customers.length}
                  </p>
                </div>
                <div className="rounded-xl bg-[#F8FAFC] dark:bg-[#1E293B] p-3">
                  <p className="text-[10px] font-bold text-slate-400 uppercase">Stock total</p>
                  <p className="font-display text-lg font-bold text-[#0A2540] dark:text-white mt-1">
                    {totalStock}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Carte centrale : Histogramme (~45%) */}
          <div className="lg:col-span-5">
            <DashCapsuleBarChartCard
              title="Performance des ventes par boutique"
              actionLabel="Rapports"
              onAction={() => onSelectModule('pos_reports')}
              legendLeft="Réalisé"
              legendRight="Objectif"
              items={storeBarItems}
            />
          </div>

          {/* Carte droite : Liste intervenants (~25%) */}
          <div className="lg:col-span-4">
            <div className="rounded-[22px] border border-[#E8EDF5] bg-white dark:bg-[#111C32] dark:border-[#1E293B] p-5 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-display text-sm font-bold text-[#0A2540] dark:text-white">
                  Top boutiques
                </h3>
                <button
                  type="button"
                  onClick={() => onSelectModule('stores')}
                  className="text-[10px] font-bold text-[#3B66F5] hover:underline"
                >
                  Voir tout
                </button>
              </div>
              <div className="space-y-3">
                {snapshot.stores.slice(0, 3).map((st, idx) => {
                  const storeRevenue = paidOrders.reduce((acc, o) => {
                    const alloc = o.storeAllocations.find((a) => a.storeId === st.id);
                    return acc + (alloc?.subtotal ?? 0);
                  }, 0);
                  return (
                    <div key={st.id} className="flex items-center gap-3">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#EFF6FF] text-[#3B66F5] font-display text-[10px] font-bold dark:bg-blue-950/50">
                        #{idx + 1}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-[#0A2540] dark:text-white truncate">{st.name}</p>
                        <p className="text-[10px] text-slate-400">{storeRevenue > 0 ? formatAriary(storeRevenue) : 'Aucune vente'}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onSelectModule('stores')}
                        className="rounded-full border border-[#E2E8F0] px-2.5 py-1 text-[10px] font-semibold text-slate-500 hover:border-[#3B66F5] hover:text-[#3B66F5] dark:border-[#334155] transition-colors"
                      >
                        Détails
                      </button>
                    </div>
                  );
                })}
                {snapshot.stores.length === 0 && (
                  <p className="text-xs text-slate-400 text-center py-4">Aucune boutique</p>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}