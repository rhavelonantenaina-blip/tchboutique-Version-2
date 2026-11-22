import React, { useEffect, useMemo, useState } from 'react';
import {
  Bike,
  CalendarClock,
  Car,
  Check,
  MapPin,
  Package,
  PackageCheck,
  ShoppingBag,
  Store as StoreIcon,
  Truck,
  XCircle,
} from 'lucide-react';
import { formatAriary } from '../../../shared/rules.ts';
import type { Order, OrderStatus } from '../../../shared/types.ts';

export interface DeliveryStageStep {
  key: 'placed' | 'preparing' | 'shipped' | 'delivered';
  label: 'Commande passée' | 'Préparation' | 'Expédiée' | 'Livrée';
  shortDesc: string;
  activeDetail: string;
}

export const DELIVERY_PROGRESSION_STEPS: DeliveryStageStep[] = [
  {
    key: 'placed',
    label: 'Commande passée',
    shortDesc: 'Validation & paiement',
    activeDetail: 'Votre commande a été enregistrée et transmise aux boutiques concernées.',
  },
  {
    key: 'preparing',
    label: 'Préparation',
    shortDesc: 'Emballage en boutique',
    activeDetail: 'Nos équipes préparent et contrôlent vos articles avant prise en charge.',
  },
  {
    key: 'shipped',
    label: 'Expédiée',
    shortDesc: 'En cours d’acheminement',
    activeDetail: 'Le colis est en route vers votre adresse avec suivi GPS en temps réel.',
  },
  {
    key: 'delivered',
    label: 'Livrée',
    shortDesc: 'Colis réceptionné',
    activeDetail: 'Votre commande a été livrée avec succès. Merci pour votre confiance !',
  },
];

export function resolveDeliveryStage(status: OrderStatus | string): {
  stepIndex: number;
  percent: number;
  currentLabel: string;
  isCanceled: boolean;
  isDelivered: boolean;
  isShipped: boolean;
} {
  if (status === 'cancelled' || status === 'refunded') {
    return {
      stepIndex: 0,
      percent: 0,
      currentLabel: status === 'refunded' ? 'Remboursée' : 'Annulée',
      isCanceled: true,
      isDelivered: false,
      isShipped: false,
    };
  }
  if (status === 'completed' || status === 'livrée') {
    return {
      stepIndex: 3,
      percent: 100,
      currentLabel: 'Livrée',
      isCanceled: false,
      isDelivered: true,
      isShipped: false,
    };
  }
  if (status === 'ready' || status === 'expédiée') {
    return {
      stepIndex: 2,
      percent: 76,
      currentLabel: 'Expédiée',
      isCanceled: false,
      isDelivered: false,
      isShipped: true,
    };
  }
  if (status === 'confirmed' || status === 'preparing' || status === 'en_preparation') {
    return {
      stepIndex: 1,
      percent: 48,
      currentLabel: 'Préparation',
      isCanceled: false,
      isDelivered: false,
      isShipped: false,
    };
  }
  return {
    stepIndex: 0,
    percent: 22,
    currentLabel: 'Commande passée',
    isCanceled: false,
    isDelivered: false,
    isShipped: false,
  };
}

interface DeliveryProgressionCardProps {
  orders: Order[];
  selectedOrderId?: string | null;
  onSelectOrder?: (orderId: string) => void;
  onOpenOrderDetails?: () => void;
  onFocusMap?: (orderId: string) => void;
  compact?: boolean;
}

export const DeliveryProgressionCard: React.FC<DeliveryProgressionCardProps> = ({
  orders,
  selectedOrderId,
  onSelectOrder,
  onOpenOrderDetails,
  onFocusMap,
  compact = false,
}) => {
  const activeOrder = useMemo(() => {
    if (orders.length === 0) return null;
    if (selectedOrderId) {
      const explicit = orders.find((o) => o.id === selectedOrderId);
      if (explicit) return explicit;
    }
    return (
      orders.find((o) => o.status === 'ready' || (o.status as string) === 'expédiée') ??
      orders.find((o) => o.status !== 'completed' && o.status !== 'cancelled' && o.status !== 'refunded') ??
      orders[0]
    );
  }, [orders, selectedOrderId]);

  const stage = activeOrder ? resolveDeliveryStage(activeOrder.status) : null;
  const targetPercent = stage?.percent ?? 0;

  const [animatedPercent, setAnimatedPercent] = useState<number>(0);

  useEffect(() => {
    setAnimatedPercent(0);
    const frame = window.requestAnimationFrame(() => {
      const timer = window.setTimeout(() => {
        setAnimatedPercent(targetPercent);
      }, 60);
      return () => window.clearTimeout(timer);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activeOrder?.id, targetPercent]);

  if (!activeOrder || !stage) {
    return (
      <section
        aria-labelledby="delivery-progression-heading"
        className="tb-dash-card p-5 sm:p-6"
      >
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#14161A] text-[#F97316] dark:bg-slate-800">
            <Truck className="h-4.5 w-4.5" />
          </span>
          <div>
            <h3
              id="delivery-progression-heading"
              className="font-display text-base font-bold text-[#14161A] dark:text-slate-100"
            >
              Suivi &amp; expédition en cours
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Suivez chaque étape de votre colis, du magasin jusqu’à votre porte.
            </p>
          </div>
        </div>
        <div className="mt-4 flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#CBD5E1] bg-[#FAFBFD] px-4 py-7 text-center dark:border-slate-700 dark:bg-slate-900/60">
          <Package className="h-7 w-7 text-slate-300 dark:text-slate-600" />
          <p className="mt-2 text-xs font-bold text-[#14161A] dark:text-slate-100">
            Aucune expédition active pour le moment
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Passez commande en Moto Express ou Voiture Sécurisée pour suivre le trajet en direct.
          </p>
        </div>
      </section>
    );
  }

  const currentStep = DELIVERY_PROGRESSION_STEPS[stage.stepIndex];
  const stepIcons = [ShoppingBag, Package, Truck, PackageCheck];
  const totalItemsCount = activeOrder.items.reduce((sum, item) => sum + item.quantity, 0);
  const isDelivery = activeOrder.deliveryMethod === 'delivery';
  const isVoiture = activeOrder.deliveryVehicle === 'voiture';
  const VehicleIcon = !isDelivery ? StoreIcon : isVoiture ? Car : Bike;
  const vehicleLabel = !isDelivery
    ? 'Click & Collect / Retrait'
    : isVoiture
      ? 'Voiture Sécurisée'
      : 'Moto Express';

  const originSummary =
    activeOrder.storeAllocations.length > 1
      ? `${activeOrder.storeAllocations[0]?.storeName || 'Boutique'} (+${activeOrder.storeAllocations.length - 1})`
      : activeOrder.storeAllocations[0]?.storeName || 'Entrepôt TechBoutique';

  return (
    <section
      aria-labelledby="delivery-progression-heading"
      data-testid="delivery-progression-card"
      className="rounded-3xl border border-[#E2E8F0] bg-white p-5 sm:p-6 shadow-[0_12px_32px_rgba(15,23,42,0.06)] dark:border-slate-800 dark:bg-slate-900 space-y-5"
    >
      {/* Logistics Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#F1F5F9] pb-4 dark:border-slate-800">
        <div className="flex items-start gap-3.5">
          <span
            className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white shadow-sm ${
              stage.isCanceled
                ? 'bg-[#DC2626]'
                : stage.isDelivered
                  ? 'bg-[#16A34A]'
                  : 'bg-[#14161A] dark:bg-slate-800'
            }`}
          >
            {stage.isCanceled ? (
              <XCircle className="h-5 w-5" />
            ) : stage.isDelivered ? (
              <PackageCheck className="h-5 w-5" />
            ) : (
              <VehicleIcon className="h-5 w-5 text-[#F97316]" />
            )}
          </span>

          <div>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <h3
                id="delivery-progression-heading"
                className="font-display text-base font-bold text-[#14161A] dark:text-white"
              >
                Colis <span className="font-mono">{activeOrder.orderNumber}</span>
              </h3>
              <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                ·
              </span>
              <span
                className={`text-xs font-bold ${
                  stage.isCanceled
                    ? 'text-[#DC2626] dark:text-red-400'
                    : stage.isDelivered
                      ? 'text-[#16A34A] dark:text-emerald-400'
                      : 'text-[#EA580C] dark:text-orange-400'
                }`}
              >
                {stage.currentLabel} ({stage.percent}%)
              </span>
              <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                ·
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                <VehicleIcon className="h-3.5 w-3.5 text-[#F97316]" />
                {vehicleLabel}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {stage.isCanceled
                ? 'Cette commande a été annulée ou remboursée.'
                : currentStep.activeDetail}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {stage.isShipped && onFocusMap && (
            <button
              type="button"
              onClick={() => onFocusMap(activeOrder.id)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#F97316] px-3.5 py-2 text-xs font-semibold text-white shadow-[0_6px_16px_rgba(249,115,22,0.28)] transition-colors hover:bg-[#EA580C]"
            >
              <MapPin className="h-3.5 w-3.5" />
              Suivi GPS en direct
            </button>
          )}
          {onOpenOrderDetails && (
            <button
              type="button"
              onClick={onOpenOrderDetails}
              className="rounded-xl border border-[#E2E8F0] bg-[#FAFBFD] px-3.5 py-2 text-xs font-semibold text-[#14161A] transition-colors hover:border-[#14161A] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              Détails commande
            </button>
          )}
        </div>
      </div>

      {/* Multi-Order Selector Strip */}
      {!compact && orders.length > 1 && onSelectOrder && (
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="font-semibold text-slate-400 dark:text-slate-500">Expédition sélectionnée :</span>
          {orders.slice(0, 5).map((ord) => {
            const ordStage = resolveDeliveryStage(ord.status);
            const isActive = ord.id === activeOrder.id;
            return (
              <button
                key={ord.id}
                type="button"
                onClick={() => onSelectOrder(ord.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-semibold transition-all ${
                  isActive
                    ? 'border-[#14161A] bg-[#14161A] text-white dark:border-[#F97316] dark:bg-[#F97316] dark:text-white'
                    : 'border-[#E2E8F0] bg-[#FAFBFD] text-slate-600 hover:border-[#FDBA74] dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                <span className="font-mono">{ord.orderNumber}</span>
                <span className="text-[10px] opacity-80">· {ordStage.currentLabel}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Dotted Transit Progression Track + Progressbar + 4 Milestones */}
      {!stage.isCanceled && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[#E8EDF5] bg-[#FAFBFD] p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[#14161A] dark:text-slate-100">
                Étape {stage.stepIndex + 1}/{DELIVERY_PROGRESSION_STEPS.length} :{' '}
                <span className="text-[#EA580C] dark:text-orange-400">{currentStep.label}</span>
              </span>
              <span className="font-display font-bold tabular-nums text-[#14161A] dark:text-white">
                {animatedPercent}% achevé
              </span>
            </div>

            {/* Dotted Step Connector Bar matching logistics UI */}
            <div className="relative flex items-center justify-between gap-1.5 py-2">
              {DELIVERY_PROGRESSION_STEPS.map((step, idx) => {
                const reached = idx <= stage.stepIndex;
                const current = idx === stage.stepIndex && !stage.isDelivered;
                return (
                  <React.Fragment key={step.key}>
                    <div className="flex flex-col items-center">
                      <span
                        className={`flex h-6 w-6 items-center justify-center rounded-full border-2 text-[10px] font-bold transition-colors ${
                          stage.isDelivered
                            ? 'border-[#16A34A] bg-[#16A34A] text-white'
                            : current
                              ? 'border-[#F97316] bg-[#F97316] text-white shadow-[0_0_0_4px_rgba(249,115,22,0.18)]'
                              : reached
                                ? 'border-[#14161A] bg-[#14161A] text-white dark:border-orange-400 dark:bg-orange-500'
                                : 'border-slate-300 bg-white text-slate-400 dark:border-slate-700 dark:bg-slate-900'
                        }`}
                      >
                        {idx < stage.stepIndex || stage.isDelivered ? (
                          <Check className="h-3 w-3" />
                        ) : (
                          idx + 1
                        )}
                      </span>
                    </div>
                    {idx < DELIVERY_PROGRESSION_STEPS.length - 1 && (
                      <div
                        className={`h-0.5 flex-1 border-b-2 border-dotted ${
                          idx < stage.stepIndex || stage.isDelivered
                            ? stage.isDelivered
                              ? 'border-[#16A34A]'
                              : 'border-[#F97316]'
                            : 'border-slate-300 dark:border-slate-700'
                        }`}
                      />
                    )}
                  </React.Fragment>
                );
              })}
            </div>

            {/* Accessible Continuous Progressbar */}
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-slate-800">
              <div
                role="progressbar"
                aria-valuenow={stage.percent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`Progression de livraison ${activeOrder.orderNumber}`}
                style={{ width: `${animatedPercent}%` }}
                className={`relative h-full overflow-hidden rounded-full transition-all duration-700 ease-out ${
                  stage.isDelivered
                    ? 'bg-gradient-to-r from-[#F97316] via-[#22C55E] to-[#16A34A]'
                    : 'bg-gradient-to-r from-[#14161A] via-[#EA580C] to-[#F97316]'
                }`}
              />
            </div>

            {/* 4 Milestone Cards */}
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {DELIVERY_PROGRESSION_STEPS.map((step, idx) => {
                const Icon = stepIcons[idx];
                const isCompleted = idx < stage.stepIndex || stage.isDelivered;
                const isCurrent = idx === stage.stepIndex && !stage.isDelivered;
                const isReached = idx <= stage.stepIndex;

                return (
                  <div
                    key={step.key}
                    data-testid={`delivery-step-${step.key}`}
                    className={`rounded-2xl border p-3.5 transition-all duration-200 ${
                      isCurrent
                        ? 'border-[#F97316] bg-[#14161A] text-white shadow-[0_8px_20px_rgba(20,22,26,0.16)] dark:border-[#F97316] dark:bg-[#0F1115]'
                        : isCompleted
                          ? 'border-[#DCFCE7] bg-white dark:border-emerald-900/50 dark:bg-slate-900/90'
                          : 'border-[#E8EDF5] bg-white/70 opacity-75 dark:border-slate-800 dark:bg-slate-900/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`flex h-8 w-8 items-center justify-center rounded-xl text-xs font-bold ${
                          isCurrent
                            ? 'bg-[#F97316] text-white'
                            : isCompleted
                              ? 'bg-[#DCFCE7] text-[#16A34A] dark:bg-emerald-950/70 dark:text-emerald-400'
                              : 'bg-[#F1F5F9] text-slate-400 dark:bg-slate-800 dark:text-slate-500'
                        }`}
                      >
                        {isCompleted ? <Check className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
                      </span>
                      <span
                        className={`text-[10px] font-bold ${
                          isCurrent
                            ? 'text-[#FDBA74]'
                            : isCompleted
                              ? 'text-[#16A34A] dark:text-emerald-400'
                              : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {isCompleted ? 'Validé' : isCurrent ? 'En cours' : `Étape ${idx + 1}`}
                      </span>
                    </div>

                    <p
                      className={`mt-2.5 font-display text-xs font-bold ${
                        isCurrent
                          ? 'text-white'
                          : isReached
                            ? 'text-[#14161A] dark:text-slate-100'
                            : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {step.label}
                    </p>
                    <p
                      className={`mt-0.5 text-[11px] ${
                        isCurrent ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {step.shortDesc}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Route & Logistics Footer */}
          <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
            <div className="flex items-center gap-3 rounded-xl border border-[#E8EDF5] bg-[#FAFBFD] px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900/70">
              <StoreIcon className="h-4 w-4 shrink-0 text-[#F97316]" />
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Colis &amp; Boutiques
                </p>
                <p className="truncate font-bold text-[#14161A] dark:text-slate-100">
                  {totalItemsCount} article(s) · {activeOrder.storeAllocations.length} enseigne(s)
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-xl border border-[#E8EDF5] bg-[#FAFBFD] px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900/70">
              <MapPin className="h-4 w-4 shrink-0 text-[#F97316]" />
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Origine → Destination
                </p>
                <p className="truncate font-bold text-[#14161A] dark:text-slate-100">
                  {originSummary} →{' '}
                  {activeOrder.deliveryMethod === 'delivery'
                    ? activeOrder.deliveryAddress
                    : activeOrder.pickupStoreName || activeOrder.deliveryAddress}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-xl border border-[#E8EDF5] bg-[#FAFBFD] px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900/70">
              <CalendarClock className="h-4 w-4 shrink-0 text-[#16A34A] dark:text-emerald-400" />
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  {vehicleLabel} · Total
                </p>
                <p className="truncate font-bold tabular-nums text-[#14161A] dark:text-slate-100">
                  {activeOrder.estimatedDeliveryDate ? `${activeOrder.estimatedDeliveryDate} · ` : ''}
                  {formatAriary(activeOrder.totalAmount)}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
