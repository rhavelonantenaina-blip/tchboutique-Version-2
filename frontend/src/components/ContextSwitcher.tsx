import React, { useCallback, useEffect, useState } from 'react';
import { LayoutGrid } from 'lucide-react';
import type { PublicStaffUser } from '../../../shared/types.ts';
import { apiRequest } from '../lib/api.ts';

interface ContextItem {
  contextId: string;
  organization: { id: string; name: string };
  boutique?: { id: string; name: string };
  serviceId?: string;
  role: string;
  available: boolean;
  reason?: string;
}

interface ContextSwitcherProps {
  staffUser: PublicStaffUser;
}

const REASON_LABELS: Record<string, string> = {
  BOUTIQUE_SUSPENDED: 'Boutique suspendue',
  MEMBERSHIP_SUSPENDED: 'Affectation suspendue',
  MEMBERSHIP_REVOKED: 'Affectation révoquée',
  MEMBERSHIP_EXPIRED: 'Affectation expirée',
  MEMBERSHIP_NOT_STARTED: 'Affectation non démarrée',
};

export function ContextSwitcher({ staffUser }: ContextSwitcherProps) {
  const [contexts, setContexts] = useState<ContextItem[]>([]);
  const [activeContext, setActiveContext] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<{ items: ContextItem[] }>('/me/contexts');
      setContexts(res.items);
      setActiveContext((prev) => prev ?? res.items.find((c) => c.available)?.contextId ?? null);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function select(contextId: string) {
    try {
      await apiRequest('/me/context', { method: 'POST', body: JSON.stringify({ contextId }) });
      setActiveContext(contextId);
      window.dispatchEvent(new CustomEvent('contextChanged', { detail: { contextId } }));
    } catch {
      /* ignore */
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11px] font-semibold text-[#0A2540] shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
      >
        <LayoutGrid className="h-3.5 w-3.5 text-[#2563EB]" />
        {staffUser.role}
        <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-72 rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900 z-50">
          {contexts.length === 0 ? (
            <div className="p-3 text-xs text-slate-500">Aucun contexte disponible.</div>
          ) : (
            <ul className="py-1">
              {contexts.map((ctx) => (
                <button
                  key={ctx.contextId}
                  type="button"
                  onClick={() => { void select(ctx.contextId); setIsOpen(false); }}
                  className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-xs transition-colors ${
                    activeContext === ctx.contextId
                      ? 'bg-[#EFF6FF] text-[#2563EB] dark:bg-blue-950/50'
                      : ctx.available
                        ? 'text-[#0A2540] hover:bg-slate-50 dark:text-slate-100 dark:hover:bg-slate-800'
                        : 'text-slate-400 cursor-not-allowed'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold">
                      {ctx.organization.name}
                      {ctx.boutique ? ` / ${ctx.boutique.name}` : ''}
                    </p>
                    <p className="text-[10px]">
                      Rôle {ctx.role}
                      {!ctx.available && ctx.reason ? ` · ${REASON_LABELS[ctx.reason] ?? ctx.reason}` : ''}
                    </p>
                  </div>
                  <span className={`shrink-0 rounded px-2 py-0.5 text-[10px] font-bold ${
                    activeContext === ctx.contextId
                      ? 'bg-emerald-600 text-white'
                      : ctx.available
                        ? 'bg-[#2563EB] text-white'
                        : 'bg-slate-200 text-slate-400'
                  }`}>
                    {activeContext === ctx.contextId ? 'Actif' : ctx.available ? 'Activer' : 'Indispo.'}
                  </span>
                </button>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}