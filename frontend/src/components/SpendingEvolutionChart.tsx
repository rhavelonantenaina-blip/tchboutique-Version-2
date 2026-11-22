import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CalendarRange, TrendingUp } from 'lucide-react';
import { formatAriary } from '../../../shared/rules.ts';
import type { Order, PaymentRecord } from '../../../shared/types.ts';

interface SpendingEvolutionChartProps {
  orders: Order[];
  payments: PaymentRecord[];
  onOpenPayments?: () => void;
}

interface MonthlySpendingPoint {
  monthKey: string;
  label: string;
  fullLabel: string;
  spending: number;
  paidAmount: number;
  ordersCount: number;
}

function getMonthKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

function formatAxisAriary(value: number): string {
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1).replace('.0', '')}M`;
  }
  if (value >= 1000) {
    return `${Math.round(value / 1000)}k`;
  }
  return String(value);
}

export const SpendingEvolutionChart: React.FC<SpendingEvolutionChartProps> = ({
  orders,
  payments,
  onOpenPayments,
}) => {
  const [chartMode, setChartMode] = useState<'monthly' | 'cumulative'>('monthly');

  const { data, totalSixMonths, averageMonthly, peakPoint, windowSubtitle } = useMemo(() => {
    const validOrders = orders.filter(
      (o) => o.status !== 'cancelled' && o.status !== 'refunded',
    );
    const validPayments = payments.filter((p) => p.status === 'confirmed');

    const now = new Date();
    const buildWindow = (anchorDate: Date) => {
      const buckets: MonthlySpendingPoint[] = [];
      for (let offset = 5; offset >= 0; offset--) {
        const d = new Date(anchorDate.getFullYear(), anchorDate.getMonth() - offset, 1);
        const key = getMonthKey(d);
        const shortMonth = d
          .toLocaleDateString('fr-FR', { month: 'short' })
          .replace('.', '');
        const label = shortMonth.charAt(0).toUpperCase() + shortMonth.slice(1);
        const fullLabel = d.toLocaleDateString('fr-FR', {
          month: 'long',
          year: 'numeric',
        });
        buckets.push({
          monthKey: key,
          label,
          fullLabel: fullLabel.charAt(0).toUpperCase() + fullLabel.slice(1),
          spending: 0,
          paidAmount: 0,
          ordersCount: 0,
        });
      }
      return buckets;
    };

    // Check if current 6-month window has any orders; otherwise anchor on the latest order month
    let anchor = now;
    const currentKeys = new Set(buildWindow(now).map((b) => b.monthKey));
    const hasRecentOrder = validOrders.some((o) => {
      const dt = new Date(o.createdAt);
      return Number.isFinite(dt.getTime()) && currentKeys.has(getMonthKey(dt));
    });

    if (!hasRecentOrder && validOrders.length > 0) {
      const latestTs = Math.max(
        ...validOrders
          .map((o) => Date.parse(o.createdAt))
          .filter((ts) => Number.isFinite(ts)),
      );
      if (Number.isFinite(latestTs) && latestTs > 0) {
        anchor = new Date(latestTs);
      }
    }

    const buckets = buildWindow(anchor);
    const bucketMap = new Map(buckets.map((b) => [b.monthKey, b]));

    for (const order of validOrders) {
      const dt = new Date(order.createdAt);
      if (!Number.isFinite(dt.getTime())) continue;
      const entry = bucketMap.get(getMonthKey(dt));
      if (entry) {
        entry.spending += order.totalAmount;
        entry.ordersCount += 1;
      }
    }

    for (const payment of validPayments) {
      const dt = new Date(payment.createdAt);
      if (!Number.isFinite(dt.getTime())) continue;
      const entry = bucketMap.get(getMonthKey(dt));
      if (entry) {
        entry.paidAmount += payment.amount;
      }
    }

    const total = buckets.reduce((sum, b) => sum + b.spending, 0);
    const avg = Math.round(total / buckets.length);
    const peak = buckets.reduce(
      (best, curr) => (curr.spending >= best.spending ? curr : best),
      buckets[0],
    );

    const chartPoints =
      chartMode === 'cumulative'
        ? buckets.reduce<MonthlySpendingPoint[]>((acc, curr) => {
            const prev = acc[acc.length - 1];
            acc.push({
              ...curr,
              spending: (prev?.spending ?? 0) + curr.spending,
              paidAmount: (prev?.paidAmount ?? 0) + curr.paidAmount,
            });
            return acc;
          }, [])
        : buckets;

    const firstFull = buckets[0]?.label ?? '';
    const lastFull = buckets[buckets.length - 1]?.fullLabel ?? '';

    return {
      data: chartPoints,
      totalSixMonths: total,
      averageMonthly: avg,
      peakPoint: peak,
      windowSubtitle: `${firstFull} — ${lastFull}`,
    };
  }, [orders, payments, chartMode]);

  return (
    <section
      aria-labelledby="spending-evolution-heading"
      data-testid="spending-evolution-section"
      className="tb-dash-card p-5 sm:p-6 space-y-5"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E8EDF5] pb-4 dark:border-slate-800">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#3B6AF7] dark:bg-blue-950/70 dark:text-blue-400">
            <TrendingUp className="h-5 w-5" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3
                id="spending-evolution-heading"
                className="font-display text-base font-bold text-[#0A2540] dark:text-slate-100"
              >
                Évolution des dépenses (6 derniers mois)
              </h3>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                <CalendarRange className="h-3 w-3 text-[#3B6AF7] dark:text-blue-400" />
                {windowSubtitle}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Suivez le montant mensuel de vos commandes et paiements validés sur les 6 derniers mois.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full bg-[#F3F6FB] p-1 text-[11px] font-semibold dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setChartMode('monthly')}
              className={`rounded-full px-3 py-1 transition-all ${
                chartMode === 'monthly'
                  ? 'bg-[#3B6AF7] text-white shadow-sm'
                  : 'text-slate-600 hover:text-[#0A2540] dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              Mensuel
            </button>
            <button
              type="button"
              onClick={() => setChartMode('cumulative')}
              className={`rounded-full px-3 py-1 transition-all ${
                chartMode === 'cumulative'
                  ? 'bg-[#3B6AF7] text-white shadow-sm'
                  : 'text-slate-600 hover:text-[#0A2540] dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              Cumulé
            </button>
          </div>

          {onOpenPayments && (
            <button
              type="button"
              onClick={onOpenPayments}
              className="tb-dash-outline-btn px-3.5 py-1.5 text-[11px]"
            >
              Détails paiements
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#E8EDF5] bg-[#FAFBFD] px-4 py-3 dark:border-slate-800 dark:bg-slate-900/70">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Total sur 6 mois
          </p>
          <p className="mt-1 font-display text-lg font-bold tabular-nums text-[#0A2540] dark:text-slate-100">
            {formatAriary(totalSixMonths)}
          </p>
        </div>

        <div className="rounded-2xl border border-[#E8EDF5] bg-[#FAFBFD] px-4 py-3 dark:border-slate-800 dark:bg-slate-900/70">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Moyenne mensuelle
          </p>
          <p className="mt-1 font-display text-lg font-bold tabular-nums text-[#3B6AF7] dark:text-blue-400">
            {formatAriary(averageMonthly)}
          </p>
        </div>

        <div className="rounded-2xl border border-[#E8EDF5] bg-[#FAFBFD] px-4 py-3 dark:border-slate-800 dark:bg-slate-900/70">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Mois le plus actif
          </p>
          <p className="mt-1 font-display text-lg font-bold tabular-nums text-[#16A34A] dark:text-emerald-400">
            {peakPoint && peakPoint.spending > 0
              ? `${peakPoint.label} · ${formatAriary(peakPoint.spending)}`
              : 'Aucune dépense'}
          </p>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#3B6AF7]" />
          Montant des commandes ({chartMode === 'cumulative' ? 'cumulé' : 'mensuel'})
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#10B981]" />
          Paiements confirmés
        </span>
      </div>

      {/* Recharts Area Chart */}
      <div className="h-[270px] w-full min-w-0 rounded-2xl border border-[#E8EDF5] bg-[#FAFBFD]/70 p-3 sm:p-4 dark:border-slate-800 dark:bg-slate-950/60">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 10, right: 14, left: 4, bottom: 2 }}>
            <defs>
              <linearGradient id="tbSpendingAreaBlue" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#3B6AF7" stopOpacity={0.34} />
                <stop offset="95%" stopColor="#3B6AF7" stopOpacity={0.02} />
              </linearGradient>
              <linearGradient id="tbPaidAreaEmerald" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#10B981" stopOpacity={0.25} />
                <stop offset="95%" stopColor="#10B981" stopOpacity={0.02} />
              </linearGradient>
            </defs>

            <CartesianGrid strokeDasharray="4 4" stroke="#CBD5E1" strokeOpacity={0.45} vertical={false} />

            <XAxis
              dataKey="label"
              axisLine={false}
              tickLine={false}
              tick={{ fill: '#64748B', fontSize: 11, fontWeight: 600 }}
              dy={6}
            />

            <YAxis
              axisLine={false}
              tickLine={false}
              tickFormatter={formatAxisAriary}
              tick={{ fill: '#64748B', fontSize: 11 }}
              width={46}
            />

            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload || payload.length === 0) return null;
                const pt = payload[0].payload as MonthlySpendingPoint;
                return (
                  <div className="rounded-2xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-xs shadow-lg dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
                    <p className="font-display font-bold text-[#0A2540] dark:text-slate-100">
                      {pt.fullLabel}
                    </p>
                    <p className="mt-1 flex items-center justify-between gap-4 text-[11px]">
                      <span className="text-slate-500 dark:text-slate-400">Commandes :</span>
                      <span className="font-bold tabular-nums text-[#3B6AF7] dark:text-blue-400">
                        {formatAriary(pt.spending)}
                      </span>
                    </p>
                    <p className="mt-0.5 flex items-center justify-between gap-4 text-[11px]">
                      <span className="text-slate-500 dark:text-slate-400">Payé :</span>
                      <span className="font-bold tabular-nums text-[#16A34A] dark:text-emerald-400">
                        {formatAriary(pt.paidAmount)}
                      </span>
                    </p>
                    <p className="mt-1 border-t border-[#F1F5F9] pt-1 text-[10px] text-slate-400 dark:border-slate-800">
                      {pt.ordersCount} commande{pt.ordersCount > 1 ? 's' : ''} ce mois-ci
                    </p>
                  </div>
                );
              }}
            />

            <Area
              type="monotone"
              dataKey="spending"
              name="Commandes"
              stroke="#3B6AF7"
              strokeWidth={2.5}
              fillOpacity={1}
              fill="url(#tbSpendingAreaBlue)"
              activeDot={{ r: 5, fill: '#3B6AF7', stroke: '#FFFFFF', strokeWidth: 2 }}
            />

            <Area
              type="monotone"
              dataKey="paidAmount"
              name="Paiements"
              stroke="#10B981"
              strokeWidth={2}
              fillOpacity={1}
              fill="url(#tbPaidAreaEmerald)"
              activeDot={{ r: 4, fill: '#10B981', stroke: '#FFFFFF', strokeWidth: 2 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
};
