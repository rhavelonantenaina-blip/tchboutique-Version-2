import React, { useMemo, useState } from 'react';
import { ChevronDown, LayoutGrid } from 'lucide-react';
import type { CatalogSnapshot, Category } from '../../../shared/types.ts';
import { buildSearchUrl } from '../lib/router.ts';

interface CategoryMegaMenuProps {
  snapshot: CatalogSnapshot | null | undefined;
  onNavigate: (url: string) => void;
}

export function CategoryMegaMenu({ snapshot, onNavigate }: CategoryMegaMenuProps) {
  const [open, setOpen] = useState(false);
  const [activeRoot, setActiveRoot] = useState<string | null>(null);
  const categories = Array.isArray(snapshot?.categories) ? snapshot.categories : [];

  const roots = useMemo(
    () =>
      categories
        .filter((c) => c.level === 0 && c.status === 'active')
        .sort((a, b) => a.order - b.order),
    [categories],
  );

  const childrenOf = (rootId: string): Category[] =>
    categories
      .filter((c) => c.parentId === rootId && c.status === 'active')
      .sort((a, b) => a.order - b.order);

  const currentRoot = roots.find((r) => r.id === activeRoot) ?? roots[0];
  const currentChildren = currentRoot ? childrenOf(currentRoot.id) : [];

  function go(url: string) {
    setOpen(false);
    onNavigate(url);
  }

  return (
    <div
      className="relative hidden lg:block"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setOpen(false);
        }}
        className="inline-flex items-center gap-1 whitespace-nowrap py-1 text-[13px] font-medium text-slate-300 transition-colors hover:text-white"
      >
        <LayoutGrid className="h-3.5 w-3.5 text-[#FACC15]" />
        Catégories
        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && roots.length > 0 && (
        <div className="absolute left-0 top-full z-50 mt-2 w-[min(92vw,880px)] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
          <div className="grid grid-cols-12">
            <div className="col-span-4 max-h-[70vh] overflow-y-auto border-r border-slate-100 p-3 dark:border-slate-800">
              <p className="px-2 pb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Toutes les catégories
              </p>
              {roots.map((root) => (
                <button
                  key={root.id}
                  type="button"
                  onMouseEnter={() => setActiveRoot(root.id)}
                  onClick={() => go(buildSearchUrl({ categorySlug: root.slug }))}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-semibold transition-colors ${
                    currentRoot?.id === root.id
                      ? 'bg-[#EFF6FF] text-[#1D4ED8] dark:bg-blue-950/50 dark:text-blue-300'
                      : 'text-[#0A2540] hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  {root.name}
                </button>
              ))}
            </div>

            <div className="col-span-8 max-h-[70vh] overflow-y-auto p-4">
              <div className="mb-3 flex items-center justify-between">
                <p className="font-display text-sm font-bold text-[#0A2540] dark:text-white">
                  {currentRoot?.name}
                </p>
                {currentRoot && (
                  <button
                    type="button"
                    onClick={() => go(buildSearchUrl({ categorySlug: currentRoot.slug }))}
                    className="text-[11px] font-semibold text-[#2563EB] hover:underline"
                  >
                    Tout voir →
                  </button>
                )}
              </div>
              {currentChildren.length === 0 ? (
                <p className="text-xs text-slate-400">Aucune sous-catégorie.</p>
              ) : (
                <div className="grid grid-cols-2 gap-1.5 xl:grid-cols-3">
                  {currentChildren.map((child) => (
                    <button
                      key={child.id}
                      type="button"
                      onClick={() => go(buildSearchUrl({ categorySlug: child.slug }))}
                      className="rounded-lg px-2.5 py-2 text-left text-xs text-slate-600 transition-colors hover:bg-slate-50 hover:text-[#2563EB] dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      {child.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
