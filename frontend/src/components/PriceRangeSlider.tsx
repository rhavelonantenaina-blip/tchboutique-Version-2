import React from 'react';
import { RotateCcw } from 'lucide-react';
import { formatAriary } from '../../../shared/rules.ts';

interface PriceRangeSliderProps {
  boundsMin: number;
  boundsMax: number;
  step?: number;
  minValue: string;
  maxValue: string;
  onChange: (nextMin: string, nextMax: string) => void;
}

export const PriceRangeSlider: React.FC<PriceRangeSliderProps> = ({
  boundsMin,
  boundsMax,
  step = 5000,
  minValue,
  maxValue,
  onChange,
}) => {
  const safeMax = Math.max(boundsMax, boundsMin + step);
  const parsedMin = minValue !== '' && !Number.isNaN(Number(minValue)) ? Number(minValue) : boundsMin;
  const parsedMax = maxValue !== '' && !Number.isNaN(Number(maxValue)) ? Number(maxValue) : safeMax;

  const currentMin = Math.max(boundsMin, Math.min(parsedMin, safeMax - step));
  const currentMax = Math.min(safeMax, Math.max(parsedMax, currentMin + step));

  const span = safeMax - boundsMin;
  const minPercent = ((currentMin - boundsMin) / span) * 100;
  const maxPercent = ((currentMax - boundsMin) / span) * 100;
  const isFiltered = minValue !== '' || maxValue !== '';

  function handleMinSliderChange(nextRaw: number) {
    const clamped = Math.min(nextRaw, currentMax - step);
    const nextMinStr = clamped <= boundsMin ? '' : String(clamped);
    onChange(nextMinStr, maxValue);
  }

  function handleMaxSliderChange(nextRaw: number) {
    const clamped = Math.max(nextRaw, currentMin + step);
    const nextMaxStr = clamped >= safeMax ? '' : String(clamped);
    onChange(minValue, nextMaxStr);
  }

  return (
    <div
      data-testid="price-range-slider"
      className="rounded-xl border border-[#DBEAFE] bg-white px-3.5 py-2.5 dark:border-slate-700 dark:bg-slate-900"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-[#0A2540] dark:text-slate-100">
          Fourchette de prix :{' '}
          <span className="tabular-nums text-[#2563EB] dark:text-[#60A5FA]">
            {formatAriary(currentMin)} – {formatAriary(currentMax)}
          </span>
        </span>
        {isFiltered && (
          <button
            type="button"
            onClick={() => onChange('', '')}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#6D28D9] hover:underline dark:text-violet-400"
          >
            <RotateCcw className="h-3 w-3" />
            Réinitialiser prix
          </button>
        )}
      </div>

      {/* Dual-Thumb Range Track */}
      <div className="relative mt-3 mb-2 flex h-5 items-center">
        <div className="h-1.5 w-full rounded-full bg-[#E2E8F0] dark:bg-slate-700" />
        <div
          className="absolute h-1.5 rounded-full bg-[#2563EB] dark:bg-[#60A5FA]"
          style={{
            left: `${minPercent}%`,
            right: `${100 - maxPercent}%`,
          }}
        />
        <input
          type="range"
          min={boundsMin}
          max={safeMax}
          step={step}
          value={currentMin}
          aria-label="Prix minimum"
          data-testid="price-slider-min"
          onChange={(e) => handleMinSliderChange(Number(e.target.value))}
          className="tb-range-input absolute inset-0 z-10 w-full cursor-pointer"
        />
        <input
          type="range"
          min={boundsMin}
          max={safeMax}
          step={step}
          value={currentMax}
          aria-label="Prix maximum"
          data-testid="price-slider-max"
          onChange={(e) => handleMaxSliderChange(Number(e.target.value))}
          className="tb-range-input absolute inset-0 z-20 w-full cursor-pointer"
        />
      </div>

      <div className="flex items-center justify-between text-[11px] text-slate-400 tabular-nums dark:text-slate-500">
        <span>{formatAriary(boundsMin)}</span>
        <span>{formatAriary(safeMax)}</span>
      </div>
    </div>
  );
};
