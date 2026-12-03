import React, { useState } from 'react';

export interface LineSeriesPoint {
  label: string;
  primary: number;
  primaryDisplay?: string;
  secondary?: number;
}

export const DashLineChartCard: React.FC<{
  title: string;
  actionLabel?: string;
  onAction?: () => void;
  primaryLabel: string;
  secondaryLabel?: string;
  points: LineSeriesPoint[];
}> = ({ title, actionLabel, onAction, primaryLabel, secondaryLabel, points }) => {
  const [focusIdx, setFocusIdx] = useState(0);
  const clampedIdx = Math.min(focusIdx, Math.max(0, points.length - 1));

  const maxVal = Math.max(4, ...points.map((p) => Math.max(p.primary, p.secondary ?? 0)));
  const w = 260;
  const h = 104;
  const padX = 14;
  const padY = 14;

  const toCoords = (vals: number[]) =>
    vals.map((v, i) => {
      const x = padX + (i / Math.max(1, vals.length - 1)) * (w - padX * 2);
      const y = h - padY - (v / maxVal) * (h - padY * 2);
      return { x, y };
    });

  const smoothPath = (pts: { x: number; y: number }[]) => {
    if (pts.length === 0) return '';
    let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 1; i < pts.length; i++) {
      const prev = pts[i - 1];
      const curr = pts[i];
      const cx = (prev.x + curr.x) / 2;
      d += ` C ${cx.toFixed(1)} ${prev.y.toFixed(1)}, ${cx.toFixed(1)} ${curr.y.toFixed(1)}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
    }
    return d;
  };

  const pCoords = toCoords(points.map((p) => p.primary));
  const sCoords = points.some((p) => p.secondary !== undefined)
    ? toCoords(points.map((p) => p.secondary ?? 0))
    : null;
  const focusPt = pCoords[clampedIdx];
  const focusedDatum = points[clampedIdx];

  return (
    <div className="tb-card tb-card-hover flex h-full flex-col justify-between p-6 tb-fade-in">
      <div className="flex items-center justify-between gap-2">
        <h3 className="truncate font-display text-sm font-bold text-slate-900 dark:text-slate-100">{title}</h3>
        {actionLabel && onAction && (
          <button
            type="button"
            onClick={onAction}
            className="tb-btn-secondary shrink-0 whitespace-nowrap px-3 py-1.5 text-xs"
          >
            {actionLabel}
          </button>
        )}
      </div>

      {/* Dual-series summary bar */}
      <div className="mt-4 flex items-center justify-between gap-4 text-[11px]">
        <div className="flex items-center gap-1.5 font-semibold">
          <span className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2 py-0.5 text-white tabular-nums dark:bg-indigo-500">
            {focusedDatum ? `${focusedDatum.primaryDisplay ?? focusedDatum.primary} · ${focusedDatum.label}` : primaryLabel}
          </span>
          {secondaryLabel && (
            <span className="inline-flex items-center gap-1 text-slate-500 tabular-nums dark:text-slate-400">
              {secondaryLabel}
            </span>
          )}
        </div>
        <span className="text-[11px] font-semibold text-indigo-600 tabular-nums dark:text-indigo-400">
          {primaryLabel}
        </span>
      </div>

      {points.length >= 2 ? (
      <div className="mt-3">
        <svg viewBox={`0 0 ${w} ${h}`} className="h-28 w-full overflow-visible">
          {focusPt && (
          <line
            x1={focusPt.x}
            y1={6}
            x2={focusPt.x}
            y2={h - 6}
            stroke="#93C5FD"
            strokeWidth="1.25"
            strokeDasharray="4 4"
          />
          )}
          {sCoords && (
            <path d={smoothPath(sCoords)} fill="none" stroke="#CBD5E1" strokeWidth="2" strokeLinecap="round" />
          )}
          <path d={smoothPath(pCoords)} fill="none" stroke="#3B6AF7" strokeWidth="2.4" strokeLinecap="round" />
          {pCoords.map((pt, idx) => (
            <circle
              key={points[idx].label}
              cx={pt.x}
              cy={pt.y}
              r={idx === clampedIdx ? 4.5 : 3}
              fill={idx === clampedIdx ? '#3B6AF7' : '#FFFFFF'}
              stroke="#3B6AF7"
              strokeWidth="2"
              className="cursor-pointer transition-transform"
              onClick={() => setFocusIdx(idx)}
            />
          ))}
        </svg>
        <div className="mt-1 flex justify-between px-1 text-[10px] font-medium text-slate-400 dark:text-slate-500">
          {points.map((pt, idx) => (
            <button
              key={pt.label}
              type="button"
              onClick={() => setFocusIdx(idx)}
              className={`px-1 transition-colors ${
                idx === clampedIdx ? 'font-bold text-slate-900 dark:text-slate-100' : 'hover:text-slate-600 dark:hover:text-slate-400'
              }`}
            >
              {pt.label}
            </button>
          ))}
        </div>
      </div>
      ) : (
        <p className="mt-6 flex min-h-28 items-center justify-center text-center text-xs text-slate-400 dark:text-slate-500">
          {points.length === 1 ? 'Données insuffisantes pour afficher une tendance.' : 'Aucune donnée de commande à afficher.'}
        </p>
      )}
    </div>
  );
};

export const DashTrendAreaCard: React.FC<{
  title: string;
  headlineValue: string;
  deltaText: string;
  values: number[];
  labels: string[];
  onMore?: () => void;
}> = ({ title, headlineValue, deltaText, values, labels, onMore }) => {
  const maxVal = Math.max(10, ...values);
  const w = 240;
  const h = 84;
  const padX = 8;
  const padY = 10;

  const coords = values.map((v, i) => ({
    x: padX + (i / Math.max(1, values.length - 1)) * (w - padX * 2),
    y: h - padY - (v / maxVal) * (h - padY * 2),
  }));

  const lineD = coords.map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
  const areaD = coords.length > 0
    ? `${lineD} L ${coords[coords.length - 1].x.toFixed(1)} ${h} L ${coords[0].x.toFixed(1)} ${h} Z`
    : '';

  return (
    <div className="tb-card tb-card-hover flex h-full flex-col justify-between p-6">
      <div className="flex items-center justify-between gap-2">
        <h3 className="truncate font-display text-sm font-bold text-slate-900 dark:text-slate-100">{title}</h3>
        {onMore && (
          <button
            type="button"
            onClick={onMore}
            aria-label="Voir détails"
            className="flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-400 hover:bg-slate-100 hover:text-indigo-600 dark:hover:bg-slate-800 dark:hover:text-indigo-400 transition-colors"
          >
            •••
          </button>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-baseline gap-2.5">
        <span className="font-display text-2xl font-bold tracking-tight tabular-nums text-[#0A2540] dark:text-slate-100">
          {headlineValue}
        </span>
        <span className="text-[11px] font-bold tabular-nums text-[#3B6AF7] dark:text-blue-400">{deltaText}</span>
      </div>

      {values.length >= 2 ? <div className="mt-3">
        <svg viewBox={`0 0 ${w} ${h}`} className="h-24 w-full overflow-visible">
          <defs>
            <linearGradient id="tbDashAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3B6AF7" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#3B6AF7" stopOpacity="0.01" />
            </linearGradient>
          </defs>
          <path d={areaD} fill="url(#tbDashAreaGrad)" />
          <path d={lineD} fill="none" stroke="#3B6AF7" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <div className="mt-1 flex justify-between px-1 text-[10px] font-medium text-slate-400 dark:text-slate-500">
          {labels.map((lbl) => (
            <span key={lbl}>{lbl}</span>
          ))}
        </div>
      </div> : (
        <p className="mt-6 flex min-h-24 items-center justify-center text-center text-xs text-slate-400 dark:text-slate-500">
          {values.length === 1 ? 'Données insuffisantes pour afficher une tendance.' : 'Aucune vente payée à afficher.'}
        </p>
      )}
    </div>
  );
};

export interface DashBarItem {
  label: string;
  value: number;
  displayValue: string;
  detailText: string;
  highlight?: boolean;
}

export const DashCapsuleBarChartCard: React.FC<{
  title: string;
  actionLabel?: string;
  onAction?: () => void;
  legendLeft?: string;
  legendRight?: string;
  items: DashBarItem[];
}> = ({ title, actionLabel, onAction, legendLeft, legendRight, items }) => {
  const defaultFocus = Math.max(0, items.findIndex((i) => i.highlight));
  const [activeIdx, setActiveIdx] = useState<number>(defaultFocus);
  const clampedIdx = Math.min(activeIdx, Math.max(0, items.length - 1));
  const maxVal = Math.max(1, ...items.map((i) => i.value));
  const activeItem = items[clampedIdx] ?? items[0];

  return (
    <div className="tb-dash-card flex h-full flex-col justify-between p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-sm font-bold text-[#0A2540] dark:text-slate-100">{title}</h3>
        <div className="flex items-center gap-3">
          {legendLeft && legendRight && (
            <div className="hidden items-center gap-3 text-[11px] font-medium text-slate-500 dark:text-slate-400 sm:flex">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-[4px] border border-[#CBD5E1] bg-[#EFF6FF] dark:border-slate-600 dark:bg-slate-800" />
                {legendLeft}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-[4px] bg-[#3B6AF7]" />
                {legendRight}
              </span>
            </div>
          )}
          {actionLabel && onAction && (
            <button
              type="button"
              onClick={onAction}
              className="tb-dash-outline-btn shrink-0 whitespace-nowrap px-3 py-1 text-[11px]"
            >
              {actionLabel}
            </button>
          )}
        </div>
      </div>

      {items.length > 0 && activeItem && (
        <div className="mt-3 flex items-center justify-between rounded-2xl bg-[#0F172A] px-4 py-2.5 text-xs text-white shadow-sm dark:border dark:border-slate-700 dark:bg-slate-950">
          <div className="min-w-0 truncate">
            <span className="font-bold">{activeItem.label}</span>
            <span className="mx-2 text-slate-400" aria-hidden="true">
              ·
            </span>
            <span className="text-[#DBEAFE]">{activeItem.detailText}</span>
          </div>
          <span className="ml-3 shrink-0 font-display font-bold tabular-nums text-[#FACC15]">
            {activeItem.displayValue}
          </span>
        </div>
      )}

      {items.length > 0 ? <>
      <div className="relative mt-5 flex h-40 items-end justify-between gap-2.5 border-b border-dashed border-[#E2E8F0] pb-2 dark:border-slate-700">
        {items.map((bar, idx) => {
          const pct = Math.max(20, Math.round((bar.value / maxVal) * 100));
          const isSelected = idx === clampedIdx;
          const isHighlighted = bar.highlight || isSelected;
          return (
            <button
              key={bar.label}
              type="button"
              onClick={() => setActiveIdx(idx)}
              aria-label={`${bar.label} : ${bar.displayValue}`}
              className="group relative z-10 flex h-full flex-1 flex-col items-center justify-end gap-2 focus:outline-none"
            >
              <div
                style={{ height: `${pct}%` }}
                className={`w-full max-w-[46px] rounded-[14px] border transition-all duration-200 ${
                  isHighlighted
                    ? 'border-[#3B6AF7]/30 bg-gradient-to-b from-[#3B6AF7] via-[#4F7DF9] to-[#DCE8FF] shadow-[0_8px_20px_rgba(59,106,247,0.22)] dark:to-blue-900/70'
                    : 'border-[#E2E8F0] bg-[#F4F7FC] group-hover:border-[#BFDBFE] group-hover:bg-[#EBF2FF] dark:border-slate-700 dark:bg-slate-800/80 dark:group-hover:border-blue-500/50 dark:group-hover:bg-blue-950/60'
                }`}
              />
            </button>
          );
        })}
      </div>

      <div className="mt-2 flex justify-between gap-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
        {items.map((bar, idx) => (
          <button
            key={bar.label}
            type="button"
            onClick={() => setActiveIdx(idx)}
            className={`flex-1 truncate text-center ${
              idx === clampedIdx ? 'font-bold text-[#0A2540] dark:text-slate-100' : ''
            }`}
          >
            {bar.label}
          </button>
        ))}
      </div>
      </> : (
        <p className="mt-6 flex min-h-40 items-center justify-center text-center text-xs text-slate-400 dark:text-slate-500">
          Aucune vente réelle enregistrée dans les données chargées.
        </p>
      )}
    </div>
  );
};
