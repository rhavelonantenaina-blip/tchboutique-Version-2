import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Package, Search, X } from 'lucide-react';
import { formatAriary, searchCatalog } from '../../../shared/rules.ts';
import type { CatalogSnapshot } from '../../../shared/types.ts';

interface NavbarLiveSearchProps {
  snapshot: CatalogSnapshot | null;
  isLightHeader: boolean;
  onSelectProduct: (productId: string) => void;
  onOpenFullSearch: (query: string) => void;
  className?: string;
}

export const NavbarLiveSearch: React.FC<NavbarLiveSearchProps> = ({
  snapshot,
  isLightHeader,
  onSelectProduct,
  onOpenFullSearch,
  className = '',
}) => {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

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

  const searchResults = useMemo(() => {
    const trimmed = query.trim();
    if (!snapshot || !trimmed) {
      return { items: [], total: 0 };
    }
    const result = searchCatalog(snapshot, {
      query: trimmed,
      pageSize: 6,
      hideOutOfStock: snapshot.settings.hideOutOfStock,
    });
    return {
      items: result.items,
      total: result.total,
    };
  }, [snapshot, query]);

  const showDropdown = open && query.trim().length > 0;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    setOpen(false);
    onOpenFullSearch(trimmed);
  }

  function handlePickProduct(productId: string) {
    setOpen(false);
    setQuery('');
    onSelectProduct(productId);
  }

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <form onSubmit={handleSubmit} role="search" className="relative flex items-center">
        <Search
          className={`pointer-events-none absolute left-3 h-3.5 w-3.5 ${
            isLightHeader ? 'text-slate-500' : 'text-slate-300 dark:text-slate-400'
          }`}
        />
        <input
          type="search"
          value={query}
          disabled={!snapshot}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          placeholder={snapshot ? 'Rechercher produit, SKU, marque...' : 'Chargement catalogue...'}
          aria-label="Recherche en temps réel dans le catalogue"
          className={`w-full rounded-full py-1.5 pl-8 pr-8 text-xs outline-none transition-all duration-[180ms] ${
            isLightHeader
              ? 'border border-slate-200 bg-slate-50 text-[#0A2540] placeholder:text-slate-400 focus:border-[#0A2540] focus:bg-white focus:ring-2 focus:ring-[#0A2540]/10'
              : 'border border-white/15 bg-white/10 text-white placeholder:text-slate-300 focus:border-[#60A5FA] focus:bg-[#0A2540] focus:ring-2 focus:ring-[#2563EB]/30 dark:border-slate-700 dark:bg-slate-900/90 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:border-[#60A5FA] dark:focus:bg-slate-900'
          } disabled:cursor-not-allowed disabled:opacity-60`}
        />
        {query && (
          <button
            type="button"
            aria-label="Effacer la recherche"
            onClick={() => {
              setQuery('');
              setOpen(false);
            }}
            className={`absolute right-2.5 rounded-full p-0.5 transition-colors ${
              isLightHeader ? 'text-slate-400 hover:text-[#0A2540]' : 'text-slate-300 hover:text-white dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </form>

      {showDropdown && (
        <div
          role="listbox"
          aria-label="Résultats de recherche en temps réel"
          className="absolute right-0 left-0 top-full z-50 mt-2 overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white text-[#0A2540] shadow-[0_16px_40px_rgba(10,37,64,0.18)] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:shadow-[0_18px_45px_rgba(2,6,23,0.75)] sm:min-w-[360px]"
        >
          <div className="flex items-center justify-between border-b border-[#F1F5F9] bg-[#FAFBFD] px-3.5 py-2 text-[11px] font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-950/80 dark:text-slate-400">
            <span>
              {searchResults.total} résultat{searchResults.total > 1 ? 's' : ''} dans le catalogue
            </span>
            {searchResults.total > 0 && (
              <button
                type="button"
                onClick={() => {
                  const trimmed = query.trim();
                  setOpen(false);
                  onOpenFullSearch(trimmed);
                }}
                className="inline-flex items-center gap-1 font-bold text-[#2563EB] dark:text-[#60A5FA] hover:underline"
              >
                Tout afficher
                <ArrowRight className="h-3 w-3" />
              </button>
            )}
          </div>

          {searchResults.items.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-4 py-6 text-center">
              <Package className="h-6 w-6 text-slate-300 dark:text-slate-600" />
              <p className="mt-2 text-xs font-semibold text-[#0A2540] dark:text-slate-100">
                Aucun produit trouvé pour « {query.trim()} »
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                Essayez un nom de modèle, une marque ou un code SKU.
              </p>
            </div>
          ) : (
            <ul className="max-h-80 divide-y divide-[#F1F5F9] dark:divide-slate-800 overflow-y-auto">
              {searchResults.items.map((item) => {
                const isDigital = item.product.type === 'digital' || item.product.type === 'service';
                const hasPromo = item.minPrice < item.originalMinPrice || item.discountPercent > 0;
                const thumbUrl = item.product.images[0] || '';
                return (
                  <li key={item.product.id}>
                    <button
                      type="button"
                      onClick={() => handlePickProduct(item.product.id)}
                      className="flex w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-[#EFF6FF]/65 dark:hover:bg-slate-800/80"
                    >
                      {thumbUrl ? (
                        <img
                          src={thumbUrl}
                          alt={item.product.name}
                          className="h-11 w-11 shrink-0 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] object-cover dark:border-slate-700 dark:bg-slate-800"
                        />
                      ) : (
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-slate-400 dark:border-slate-700 dark:bg-slate-800">
                          <Package className="h-5 w-5" />
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-[#0A2540] dark:text-slate-100">
                          {item.product.name}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {item.product.brand} · {item.store.name} · {item.category.name}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-xs font-bold tabular-nums text-[#2563EB] dark:text-[#60A5FA]">
                          {formatAriary(item.minPrice)}
                        </p>
                        {hasPromo ? (
                          <span className="inline-block rounded-full bg-[#F5F3FF] px-1.5 py-0.5 text-[10px] font-bold text-[#6D28D9] dark:bg-violet-950/70 dark:text-violet-300">
                            -{item.discountPercent > 0 ? `${item.discountPercent}%` : 'Promo'}
                          </span>
                        ) : (
                          <span
                            className={`inline-block rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                              isDigital
                                ? 'bg-[#EFF6FF] text-[#2563EB] dark:bg-blue-950/70 dark:text-blue-300'
                                : item.totalAvailableStock > 0
                                  ? 'bg-[#DCFCE7] text-[#16A34A] dark:bg-emerald-950/70 dark:text-emerald-400'
                                  : 'bg-[#FEE2E2] text-[#DC2626] dark:bg-red-950/70 dark:text-red-400'
                            }`}
                          >
                            {isDigital ? 'Numérique' : item.totalAvailableStock > 0 ? 'En stock' : 'Rupture'}
                          </span>
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};
