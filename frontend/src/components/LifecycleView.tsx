import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, RefreshCw, Check, X, ShieldAlert, ClipboardList, LayoutDashboard, Store as StoreIcon, ScrollText, Plus } from 'lucide-react';
import type { PublicStaffUser, Store, LifecycleRequest, LifecycleBlock, EligibilityCheck } from '../../../shared/types.ts';
import { apiRequest } from '../lib/api.ts';

interface LifecycleViewProps {
  staffUser: PublicStaffUser;
}

type Tab = 'dashboard' | 'boutiques' | 'demandes' | 'blocages' | 'historique';

interface Overview {
  byStatus: Record<string, number>;
  activeBlocks: number;
  pendingRequests: number;
}

const TABS: { id: Tab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: "Vue d'ensemble", icon: LayoutDashboard },
  { id: 'boutiques', label: 'Boutiques', icon: StoreIcon },
  { id: 'demandes', label: 'Demandes', icon: ClipboardList },
  { id: 'blocages', label: 'Blocages', icon: ShieldAlert },
  { id: 'historique', label: 'Historique', icon: ScrollText },
];

const STATUS_STYLES: Record<string, string> = {
  BROUILLON: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  EN_CONFIGURATION: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-200',
  ACTIVE: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-200',
  SUSPENDUE: 'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-200',
  ARCHIVEE: 'bg-slate-200 text-slate-500 dark:bg-slate-700 dark:text-slate-400',
};

export function LifecycleView({ staffUser: _staffUser }: LifecycleViewProps) {
  const [tab, setTab] = useState<Tab>('dashboard');
  const [overview, setOverview] = useState<Overview | null>(null);
  const [boutiques, setBoutiques] = useState<Store[]>([]);
  const [requests, setRequests] = useState<LifecycleRequest[]>([]);
  const [blocks, setBlocks] = useState<LifecycleBlock[]>([]);
  const [selected, setSelected] = useState<Store | null>(null);
  const [checks, setChecks] = useState<EligibilityCheck[]>([]);
  const [motif, setMotif] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [ov, list, reqs] = await Promise.all([
        apiRequest<Overview>('/platform/lifecycle/overview'),
        apiRequest<{ boutiques: Store[] }>('/platform/boutiques'),
        apiRequest<{ requests: LifecycleRequest[] }>('/platform/lifecycle/requests'),
      ]);
      setOverview(ov);
      setBoutiques(list.boutiques);
      setRequests(reqs.requests);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de chargement.');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openBoutique = async (b: Store) => {
    setSelected(b);
    setMotif('');
    try {
      const [el, bl] = await Promise.all([
        apiRequest<{ checks: EligibilityCheck[] }>(`/boutiques/${b.id}/lifecycle/eligibility`),
        apiRequest<{ blocks: LifecycleBlock[] }>(`/boutiques/${b.id}/lifecycle/blocks`),
      ]);
      setChecks(el.checks);
      setBlocks(bl.blocks);
    } catch {
      setChecks([]);
    }
  };

  async function decide(req: LifecycleRequest, approve: boolean) {
    if (!approve && !motif.trim()) {
      setError('Motif requis pour un refus.');
      return;
    }
    try {
      await apiRequest(`/platform/lifecycle/requests/${req.id}/decision`, { method: 'POST', body: JSON.stringify({ approve, reason: motif }) });
      setMotif('');
      setNotice(approve ? 'Demande approuvée.' : 'Demande refusée.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Décision impossible.');
    }
  }

  async function clearBlock(id: string) {
    try {
      await apiRequest(`/platform/lifecycle/blocks/${id}/clear`, { method: 'POST' });
      setNotice('Blocage levé.');
      await load();
      if (selected) await openBoutique(selected);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Levée impossible.');
    }
  }

  async function request(type: 'activation-requests' | 'suspension-requests' | 'reactivation-requests') {
    if (!selected) return;
    if (!motif.trim()) {
      setError('Motif requis.');
      return;
    }
    try {
      await apiRequest(`/boutiques/${selected.id}/lifecycle/${type}`, { method: 'POST', body: JSON.stringify({ reason: motif }) });
      setMotif('');
      setNotice('Demande soumise.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demande impossible.');
    }
  }

  const allBlocks = useMemo(() => blocks, [blocks]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Activity className="h-5 w-5 text-[#2563EB]" />
          <h2 className="font-display text-lg font-bold text-[#0A2540] dark:text-white">Cycle de vie des boutiques</h2>
          <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:bg-slate-800">M04</span>
        </div>
        <button type="button" onClick={() => void load()} className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800" aria-label="Actualiser"><RefreshCw className="h-4 w-4" /></button>
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {TABS.map((t) => {
          const Icon = t.icon;
          return (
            <button key={t.id} type="button" onClick={() => setTab(t.id)} className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-semibold ${tab === t.id ? 'bg-[#0A2540] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'}`}>
              <Icon className="h-3.5 w-3.5" />{t.label}
            </button>
          );
        })}
      </div>

      {(error || notice) && <div className={`rounded-xl px-4 py-2 text-xs font-medium ${error ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'}`}>{error ?? notice}</div>}

      {tab === 'dashboard' && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {Object.entries(overview?.byStatus ?? {}).map(([k, v]) => (
            <div key={k} className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <span className={`inline-block rounded px-2 py-0.5 text-[10px] font-semibold ${STATUS_STYLES[k]}`}>{k}</span>
              <strong className="mt-1 block text-2xl font-bold text-[#0A2540] dark:text-white">{v}</strong>
            </div>
          ))}
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <span className="text-xs text-slate-500">Blocages actifs</span>
            <strong className="mt-1 block text-2xl font-bold text-red-600">{overview?.activeBlocks ?? 0}</strong>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <span className="text-xs text-slate-500">Demandes en attente</span>
            <strong className="mt-1 block text-2xl font-bold text-amber-600">{overview?.pendingRequests ?? 0}</strong>
          </div>
        </div>
      )}

      {tab === 'boutiques' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:col-span-2">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800"><tr><th className="px-3 py-2 font-semibold text-slate-500">Boutique</th><th className="px-3 py-2 font-semibold text-slate-500">État</th><th className="px-3 py-2" /></tr></thead>
              <tbody>
                {boutiques.map((b) => (
                  <tr key={b.id} className="border-t border-slate-100 dark:border-slate-800">
                    <td className="px-3 py-2 font-semibold text-[#0A2540] dark:text-slate-100">{b.name}</td>
                    <td className="px-3 py-2"><span className={`rounded px-2 py-0.5 text-[10px] font-semibold ${STATUS_STYLES[b.lifecycle ?? 'BROUILLON']}`}>{b.lifecycle ?? 'BROUILLON'}</span></td>
                    <td className="px-3 py-2 text-right"><button type="button" onClick={() => void openBoutique(b)} className="text-[11px] font-semibold text-[#2563EB] hover:underline">Détail</button></td>
                  </tr>
                ))}
                {boutiques.length === 0 && <tr><td colSpan={3} className="px-3 py-6 text-center text-slate-400">Aucune boutique.</td></tr>}
              </tbody>
            </table>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            {!selected ? (
              <p className="text-xs text-slate-400">Sélectionnez une boutique pour la checklist et les demandes.</p>
            ) : (
              <div className="space-y-3">
                <h3 className="font-display text-sm font-bold text-[#0A2540] dark:text-white">{selected.name}</h3>
                <div className="space-y-1">
                  {checks.map((c) => (
                    <div key={c.code} className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-600 dark:text-slate-300">{c.label} <span className="text-slate-400">({c.source})</span></span>
                      <span className={c.result === 'SATISFAIT' ? 'text-emerald-600' : c.result === 'NON_SATISFAIT' ? 'text-red-600' : 'text-amber-600'}>{c.result}</span>
                    </div>
                  ))}
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-500">Motif</label>
                  <textarea value={motif} onChange={(e) => setMotif(e.target.value)} rows={2} className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800" />
                </div>
                <div className="grid grid-cols-1 gap-2">
                  <button type="button" onClick={() => void request('activation-requests')} className="rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700">Demander activation</button>
                  <button type="button" onClick={() => void request('suspension-requests')} className="rounded-lg bg-red-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-red-700">Demander suspension</button>
                  <button type="button" onClick={() => void request('reactivation-requests')} className="rounded-lg bg-blue-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-blue-700">Demander réactivation</button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'demandes' && (
        <div className="space-y-2">
          {requests.length === 0 ? (
            <p className="text-xs text-slate-400">Aucune demande.</p>
          ) : requests.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
              <div>
                <p className="text-xs font-semibold text-[#0A2540] dark:text-slate-100">{r.type} · boutique {r.boutiqueId}</p>
                <p className="text-[10px] text-slate-400">{r.status} · {r.reason}</p>
              </div>
              {r.status === 'SUBMITTED' && (
                <div className="flex gap-2">
                  <button type="button" onClick={() => void decide(r, true)} className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white"><Check className="h-3.5 w-3.5" />Approuver</button>
                  <button type="button" onClick={() => void decide(r, false)} className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white"><X className="h-3.5 w-3.5" />Refuser</button>
                </div>
              )}
            </div>
          ))}
          {tab === 'demandes' && <div className="pt-2"><label className="text-[11px] font-semibold text-slate-500">Motif (pour refus)</label><input value={motif} onChange={(e) => setMotif(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800" /></div>}
        </div>
      )}

      {tab === 'blocages' && (
        <div className="space-y-2">
          {allBlocks.length === 0 ? (
            <p className="text-xs text-slate-400">Aucun blocage. Sélectionnez une boutique pour en consulter.</p>
          ) : allBlocks.map((b) => (
            <div key={b.id} className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
              <div><p className="text-xs font-semibold text-[#0A2540] dark:text-slate-100">{b.type} · {b.reasonSummary}</p><p className="text-[10px] text-slate-400">{b.status}</p></div>
              {b.status === 'ACTIVE' && <button type="button" onClick={() => void clearBlock(b.id)} className="rounded-lg bg-slate-600 px-2.5 py-1 text-[11px] font-semibold text-white">Lever</button>}
            </div>
          ))}
        </div>
      )}

      {tab === 'historique' && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900">
          <p className="flex items-center gap-1 font-semibold text-slate-600 dark:text-slate-300"><ScrollText className="h-4 w-4" />Historique des transitions</p>
          <p className="mt-1">Chaque transition (activation, suspension, réactivation, archivage) est auditée avec acteur, motif et horodatage. Consultez le détail par boutique.</p>
        </div>
      )}
    </div>
  );
}