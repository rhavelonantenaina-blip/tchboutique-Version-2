import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bell,
  CheckCheck,
  PackageCheck,
  Sparkles,
  Tag,
  Truck,
} from 'lucide-react';
import { formatAriary, PROMO_CODES, searchCatalog } from '../../../shared/rules.ts';
import type {
  CatalogSnapshot,
  ClientNotification,
  Order,
  OrderStatus,
  PublicClientAccount,
} from '../../../shared/types.ts';
import { apiRequest } from '../lib/api.ts';

const READ_NOTIFS_STORAGE_KEY = 'tb_read_notifs_v1';

export type HeaderNotificationCategory = 'order' | 'promo';

export interface HeaderNotificationItem {
  id: string;
  category: HeaderNotificationCategory;
  source: 'backend' | 'session_order' | 'promo_code' | 'promo_product';
  title: string;
  message: string;
  badgeText?: string;
  badgeTone?: 'blue' | 'green' | 'violet' | 'amber';
  timestampLabel: string;
  sortTime: number;
  read: boolean;
  actionUrl: string;
  actionLabel: string;
}

interface NavbarNotificationsProps {
  snapshot: CatalogSnapshot | null;
  clientAccount: PublicClientAccount | null;
  recentOrders: Order[];
  isLightHeader: boolean;
  darkMode: boolean;
  notificationsRefreshKey?: number;
  onNavigate: (url: string) => void;
}

function getOrderStatusMeta(status: OrderStatus | string): {
  label: string;
  description: string;
  tone: 'blue' | 'green' | 'amber';
} {
  if (status === 'ready' || status === 'expédiée') {
    return {
      label: 'Expédiée',
      description: 'Colis en transit — suivi GPS en direct disponible.',
      tone: 'green',
    };
  }
  if (status === 'completed' || status === 'livrée') {
    return {
      label: 'Livrée',
      description: 'Commande remise avec succès.',
      tone: 'green',
    };
  }
  if (status === 'preparing' || status === 'confirmed') {
    return {
      label: 'En préparation',
      description: 'Commande validée, préparation en cours en boutique.',
      tone: 'blue',
    };
  }
  if (status === 'cancelled' || status === 'refunded') {
    return {
      label: status === 'refunded' ? 'Remboursée' : 'Annulée',
      description: 'Statut mis à jour dans votre espace client.',
      tone: 'amber',
    };
  }
  return {
    label: 'En attente',
    description: 'Commande enregistrée, en cours de confirmation.',
    tone: 'amber',
  };
}

function formatNotificationTime(isoDate: string): string {
  const ts = Date.parse(isoDate);
  if (!Number.isFinite(ts)) return 'Récent';
  const diffMin = Math.floor((Date.now() - ts) / 60000);
  if (diffMin < 1) return 'À l’instant';
  if (diffMin < 60) return `Il y a ${diffMin} min`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `Il y a ${diffHours} h`;
  return new Date(ts).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
}

export const NavbarNotifications: React.FC<NavbarNotificationsProps> = ({
  snapshot,
  clientAccount,
  recentOrders,
  isLightHeader,
  darkMode,
  notificationsRefreshKey = 0,
  onNavigate,
}) => {
  const [open, setOpen] = useState(false);
  const [activeFilter, setActiveFilter] = useState<'all' | 'order' | 'promo'>('all');
  const [backendNotifications, setBackendNotifications] = useState<ClientNotification[]>([]);
  const [clientOrders, setClientOrders] = useState<Order[]>([]);
  const [markingAll, setMarkingAll] = useState(false);
  const [readIds, setReadIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(READ_NOTIFS_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const containerRef = useRef<HTMLDivElement | null>(null);

  const persistReadIds = useCallback((nextIds: string[]) => {
    const deduped = Array.from(new Set(nextIds)).slice(-150);
    setReadIds(deduped);
    try {
      localStorage.setItem(READ_NOTIFS_STORAGE_KEY, JSON.stringify(deduped));
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const fetchClientAlerts = useCallback(async () => {
    if (!clientAccount) {
      setBackendNotifications([]);
      setClientOrders([]);
      return;
    }
    try {
      const [notifRes, ordRes] = await Promise.all([
        apiRequest<{ notifications: ClientNotification[] }>('/client/notifications'),
        apiRequest<{ orders: Order[] }>('/client/orders'),
      ]);
      setBackendNotifications(notifRes.notifications ?? []);
      setClientOrders(ordRes.orders ?? []);
    } catch {
      // Ignore transient/unauthenticated fetch errors
    }
  }, [clientAccount]);

  useEffect(() => {
    void fetchClientAlerts();
  }, [fetchClientAlerts, notificationsRefreshKey]);

  useEffect(() => {
    const handleSyncEvent = () => {
      void fetchClientAlerts();
    };
    window.addEventListener('tb-notifications-updated', handleSyncEvent);
    return () => window.removeEventListener('tb-notifications-updated', handleSyncEvent);
  }, [fetchClientAlerts]);

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const readIdSet = useMemo(() => new Set(readIds), [readIds]);

  const notifications = useMemo<HeaderNotificationItem[]>(() => {
    const items: HeaderNotificationItem[] = [];
    const seenOrderNumbers = new Set<string>();

    // 1. Live order updates (session recentOrders + authenticated backend orders)
    const mergedOrders: Order[] = [];
    const seenOrderIds = new Set<string>();
    for (const ord of [...recentOrders, ...clientOrders]) {
      if (!seenOrderIds.has(ord.id)) {
        seenOrderIds.add(ord.id);
        mergedOrders.push(ord);
      }
    }

    for (const order of mergedOrders.slice(0, 5)) {
      seenOrderNumbers.add(order.orderNumber);
      const meta = getOrderStatusMeta(order.status);
      const statusReadId = `order-status-${order.id}-${order.status}`;
      items.push({
        id: statusReadId,
        category: 'order',
        source: 'session_order',
        title: `Commande ${order.orderNumber} · ${meta.label}`,
        message: `${meta.description} (${formatAriary(order.totalAmount)})`,
        badgeText: meta.label,
        badgeTone: meta.tone,
        timestampLabel: formatNotificationTime(order.createdAt),
        sortTime: Date.parse(order.createdAt) || Date.now(),
        read: readIdSet.has(statusReadId),
        actionUrl: '/commandes',
        actionLabel: order.status === 'ready' ? 'Suivre sur la carte' : 'Voir la commande',
      });
    }

    // 2. Backend persistent client notifications (orders, promos, digital)
    for (const bn of backendNotifications) {
      const mentionsExistingOrder = Array.from(seenOrderNumbers).some((num) =>
        bn.title.includes(num),
      );
      if (mentionsExistingOrder && bn.type === 'order') {
        continue;
      }
      const mappedCategory: HeaderNotificationCategory =
        bn.type === 'promo' ? 'promo' : 'order';
      items.push({
        id: bn.id,
        category: mappedCategory,
        source: 'backend',
        title: bn.title,
        message: bn.message,
        badgeText:
          bn.type === 'promo'
            ? 'Code promo'
            : bn.type === 'digital'
              ? 'Numérique'
              : 'Suivi',
        badgeTone:
          bn.type === 'promo' ? 'violet' : bn.type === 'digital' ? 'blue' : 'green',
        timestampLabel: formatNotificationTime(bn.createdAt),
        sortTime: Date.parse(bn.createdAt) || Date.now() - 1000,
        read: bn.read || readIdSet.has(bn.id),
        actionUrl: bn.type === 'promo' ? '/promotions' : '/compte',
        actionLabel: bn.type === 'promo' ? 'Voir les promos' : 'Ouvrir mon compte',
      });
    }

    // 3. Active promo codes from shared catalog rules
    PROMO_CODES.filter((p) => p.active).forEach((promo, idx) => {
      const promoId = `promo-code-${promo.code}`;
      const alreadyMentioned = items.some((it) => it.title.includes(promo.code));
      if (alreadyMentioned) return;
      items.push({
        id: promoId,
        category: 'promo',
        source: 'promo_code',
        title: `Promo active : ${promo.code}`,
        message: promo.label,
        badgeText: promo.discountPercent
          ? `-${promo.discountPercent}%`
          : promo.freeShipping
            ? 'Livraison 0 Ar'
            : `-${formatAriary(promo.fixedDiscount ?? 0)}`,
        badgeTone: 'violet',
        timestampLabel: 'Offre active',
        sortTime: Date.now() - (idx + 1) * 3600_000,
        read: readIdSet.has(promoId),
        actionUrl: '/promotions',
        actionLabel: 'Profiter de l’offre',
      });
    });

    // 4. Top discounted products from live snapshot
    if (snapshot) {
      const promoSearch = searchCatalog(snapshot, {
        promoOnly: true,
        sort: 'best_selling',
        pageSize: 3,
        hideOutOfStock: snapshot.settings.hideOutOfStock,
      });
      promoSearch.items.forEach((entry, idx) => {
        const itemId = `promo-prod-${entry.product.id}`;
        items.push({
          id: itemId,
          category: 'promo',
          source: 'promo_product',
          title: `${entry.product.name} en promotion`,
          message: `${formatAriary(entry.minPrice)} (au lieu de ${formatAriary(entry.originalMinPrice)}) chez ${entry.store.name}`,
          badgeText: entry.discountPercent > 0 ? `-${entry.discountPercent}%` : 'Promo',
          badgeTone: 'violet',
          timestampLabel: 'Vente flash',
          sortTime: Date.now() - (idx + 5) * 3600_000,
          read: readIdSet.has(itemId),
          actionUrl: `/produit/${entry.product.id}`,
          actionLabel: 'Voir le produit',
        });
      });
    }

    return items.sort((a, b) => {
      if (a.read !== b.read) return a.read ? 1 : -1;
      return b.sortTime - a.sortTime;
    });
  }, [recentOrders, clientOrders, backendNotifications, snapshot, readIdSet]);

  const unreadCount = useMemo(
    () => notifications.filter((item) => !item.read).length,
    [notifications],
  );

  const orderCount = useMemo(
    () => notifications.filter((item) => item.category === 'order').length,
    [notifications],
  );

  const promoCount = useMemo(
    () => notifications.filter((item) => item.category === 'promo').length,
    [notifications],
  );

  const visibleNotifications = useMemo(() => {
    if (activeFilter === 'all') return notifications;
    return notifications.filter((item) => item.category === activeFilter);
  }, [notifications, activeFilter]);

  async function handleMarkAllRead() {
    setMarkingAll(true);
    try {
      persistReadIds([...readIds, ...notifications.map((n) => n.id)]);
      if (clientAccount) {
        await apiRequest('/client/notifications/read-all', { method: 'POST' });
        setBackendNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
        window.dispatchEvent(new CustomEvent('tb-notifications-updated'));
      }
    } finally {
      setMarkingAll(false);
    }
  }

  function handleSelectNotification(item: HeaderNotificationItem) {
    if (!item.read) {
      persistReadIds([...readIds, item.id]);
      if (item.source === 'backend') {
        setBackendNotifications((prev) =>
          prev.map((n) => (n.id === item.id ? { ...n, read: true } : n)),
        );
      }
    }
    setOpen(false);
    onNavigate(item.actionUrl);
  }

  const badgeToneClass = (tone?: HeaderNotificationItem['badgeTone']) => {
    switch (tone) {
      case 'green':
        return 'bg-[#DCFCE7] text-[#16A34A] dark:bg-emerald-950/70 dark:text-emerald-400';
      case 'violet':
        return 'bg-[#F5F3FF] text-[#6D28D9] dark:bg-violet-950/70 dark:text-violet-300';
      case 'amber':
        return 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300';
      default:
        return 'bg-[#EFF6FF] text-[#2563EB] dark:bg-blue-950/70 dark:text-blue-300';
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        data-testid="notifications-bell"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={`Notifications (${unreadCount} non lue${unreadCount > 1 ? 's' : ''})`}
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Notifications commandes & promotions"
        className={`relative inline-flex items-center justify-center rounded-xl border p-2 text-xs font-semibold transition-all duration-[180ms] ${
          darkMode
            ? 'border-slate-700 bg-slate-800/90 text-slate-200 hover:border-slate-600 hover:bg-slate-700 hover:text-white'
            : isLightHeader
              ? 'border-[#BFDBFE] bg-white/85 text-[#0A2540] hover:border-[#2563EB]/40 hover:bg-white'
              : 'border-white/20 bg-white/10 text-slate-100 hover:bg-white/20'
        }`}
      >
        <Bell className={`h-4 w-4 ${unreadCount > 0 ? 'text-[#2563EB] dark:text-[#60A5FA]' : ''}`} />
        {unreadCount > 0 && (
          <span
            data-testid="notifications-badge"
            className="absolute -top-1.5 -right-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#EF4444] px-1 text-[10px] font-bold leading-none text-white shadow-sm ring-2 ring-white dark:ring-slate-900"
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Centre de notifications"
          data-testid="notifications-panel"
          className="fixed inset-x-3 top-16 z-50 overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white text-[#0A2540] shadow-[0_20px_50px_rgba(10,37,64,0.22)] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:shadow-[0_24px_55px_rgba(2,6,23,0.85)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[400px]"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-[#F1F5F9] bg-[#FAFBFD] px-4 py-3 dark:border-slate-800 dark:bg-slate-950/85">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#2563EB] dark:bg-blue-950/70 dark:text-blue-400">
                <Bell className="h-3.5 w-3.5" />
              </span>
              <div>
                <h3 className="font-display text-xs font-bold text-[#0A2540] dark:text-slate-100">
                  Notifications &amp; Alertes
                </h3>
                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                  {unreadCount > 0
                    ? `${unreadCount} alerte${unreadCount > 1 ? 's' : ''} non lue${unreadCount > 1 ? 's' : ''}`
                    : 'Toutes les alertes sont lues'}
                </p>
              </div>
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void handleMarkAllRead()}
                disabled={markingAll}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-[#2563EB] hover:bg-[#EFF6FF] dark:text-blue-400 dark:hover:bg-blue-950/60 disabled:opacity-60"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Tout lire
              </button>
            )}
          </div>

          {/* Filter Tabs */}
          <div className="flex items-center gap-1.5 border-b border-[#F1F5F9] bg-white px-4 py-2 text-[11px] font-semibold dark:border-slate-800 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setActiveFilter('all')}
              className={`rounded-full px-2.5 py-1 transition-colors ${
                activeFilter === 'all'
                  ? 'bg-[#2563EB] text-white'
                  : 'bg-[#F1F5F9] text-slate-600 hover:bg-[#E2E8F0] dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
              }`}
            >
              Toutes ({notifications.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveFilter('order')}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 transition-colors ${
                activeFilter === 'order'
                  ? 'bg-[#2563EB] text-white'
                  : 'bg-[#F1F5F9] text-slate-600 hover:bg-[#E2E8F0] dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
              }`}
            >
              <Truck className="h-3 w-3" />
              Commandes ({orderCount})
            </button>
            <button
              type="button"
              onClick={() => setActiveFilter('promo')}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 transition-colors ${
                activeFilter === 'promo'
                  ? 'bg-[#6D28D9] text-white'
                  : 'bg-[#F1F5F9] text-slate-600 hover:bg-[#E2E8F0] dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
              }`}
            >
              <Sparkles className="h-3 w-3" />
              Promos ({promoCount})
            </button>
          </div>

          {/* Notification Items List */}
          {visibleNotifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-5 py-8 text-center">
              <Bell className="h-7 w-7 text-slate-300 dark:text-slate-600" />
              <p className="mt-2 text-xs font-bold text-[#0A2540] dark:text-slate-100">
                Aucune notification dans cette catégorie
              </p>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                {activeFilter === 'order'
                  ? 'Connectez-vous ou passez une commande pour suivre vos expéditions ici.'
                  : 'Les nouvelles offres et codes promotionnels apparaîtront ici.'}
              </p>
            </div>
          ) : (
            <ul className="max-h-[340px] divide-y divide-[#F1F5F9] overflow-y-auto dark:divide-slate-800">
              {visibleNotifications.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => handleSelectNotification(item)}
                    className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors ${
                      item.read
                        ? 'hover:bg-[#FAFBFD] dark:hover:bg-slate-800/60'
                        : 'bg-[#EFF6FF]/60 hover:bg-[#EFF6FF] dark:bg-blue-950/30 dark:hover:bg-blue-950/50'
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                        item.category === 'promo'
                          ? 'bg-[#F5F3FF] text-[#6D28D9] dark:bg-violet-950/70 dark:text-violet-300'
                          : 'bg-[#EFF6FF] text-[#2563EB] dark:bg-blue-950/70 dark:text-blue-400'
                      }`}
                    >
                      {item.category === 'promo' ? (
                        <Tag className="h-4 w-4" />
                      ) : item.badgeText === 'Expédiée' ? (
                        <Truck className="h-4 w-4" />
                      ) : (
                        <PackageCheck className="h-4 w-4" />
                      )}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-bold text-[#0A2540] dark:text-slate-100">
                          {item.title}
                        </p>
                        {!item.read && (
                          <span
                            aria-label="Non lu"
                            className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#2563EB] dark:bg-blue-400"
                          />
                        )}
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                        {item.message}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          {item.badgeText && (
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${badgeToneClass(item.badgeTone)}`}
                            >
                              {item.badgeText}
                            </span>
                          )}
                          <span className="text-[10px] text-slate-400 dark:text-slate-500">
                            {item.timestampLabel}
                          </span>
                        </div>
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#2563EB] dark:text-blue-400">
                          {item.actionLabel}
                          <ArrowRight className="h-2.5 w-2.5" />
                        </span>
                      </div>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}

          {/* Footer shortcuts */}
          <div className="flex items-center justify-between border-t border-[#F1F5F9] bg-[#FAFBFD] px-4 py-2.5 text-[11px] font-semibold dark:border-slate-800 dark:bg-slate-950/85">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onNavigate('/commandes');
              }}
              className="text-[#2563EB] hover:underline dark:text-blue-400"
            >
              Suivi commandes →
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onNavigate('/promotions');
              }}
              className="text-[#6D28D9] hover:underline dark:text-violet-300"
            >
              Toutes les promos →
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
