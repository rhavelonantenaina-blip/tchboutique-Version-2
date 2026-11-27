import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ShieldCheck, Search, RefreshCw, FileText, Plus, Check, X, Clock, ScrollText, LayoutDashboard, Building2 } from 'lucide-react';
import type { PublicStaffUser, Exploitant, ExploitantDocument } from '../../../shared/types.ts';
import { apiRequest } from '../lib/api.ts';

interface ConformiteViewProps {
  staffUser: PublicStaffUser;
}

type Tab = 'dashboard' | 'exploitants' | 'verification' | 'echeances' | 'audit';

const STATUS_STYLES: Record<string, string> = {
  DRAFT: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  PENDING: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-200',
  VERIFIED: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-200',
  REJECTED: 'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-200',
  SUSPENDED: 'bg-orange-50 text-orange-700 dark:bg-orange-950/50 dark:text-orange-200',
  ARCHIVED: 'bg-slate-200 text-slate-500 dark:bg-slate-700 dark:text-slate-400',
};
const STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Brouillon',
  PENDING: 'En attente',
  VERIFIED: 'Vérifié',
  REJECTED: 'Rejeté',
  SUSPENDED: 'Suspendu',
  ARCHIVED: 'Archivé',
};

const TABS: { id: Tab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Tableau de bord', icon: LayoutDashboard },
  { id: 'exploitants', label: 'Exploitants', icon: Building2 },
  { id: 'verification', label: 'Vérification', icon: ShieldCheck },
  { id: 'echeances', label: 'Échéances', icon: Clock },
  { id: 'audit', label: 'Audit', icon: ScrollText },
];

export function ConformiteView({ staffUser: _staffUser }: ConformiteViewProps) {
  const [tab, setTab] = useState<Tab>('dashboard');
  const [exploitants, setExploitants] = useState<Exploitant[]>([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [selected, setSelected] = useState<Exploitant | null>(null);
  const [documents, setDocuments] = useState<ExploitantDocument[]>([]);
  const [motif, setMotif] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<{ exploitants: Exploitant[] }>('/exploitants');
      setExploitants(res.exploitants);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de chargement.');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openDetail = async (e: Exploitant) => {
    setSelected(e);
    setMotif('');
    try {
      const res = await apiRequest<{ documents: ExploitantDocument[] }>(`/exploitants/${e.id}`);
      setDocuments(res.documents ?? []);
    } catch {
      setDocuments([]);
    }
  };

  async function decide(statusValue: 'VERIFIED' | 'REJECTED' | 'PENDING') {
    if (!selected) return;
    if (statusValue !== 'VERIFIED' && !motif.trim()) {
      setError('Motif requis pour cette décision.');
      return;
    }
    try {
      const res = await apiRequest<{ exploitant: Exploitant }>(`/exploitants/${selected.id}/decision`, {
        method: 'POST',
        body: JSON.stringify({ status: statusValue, motif }),
      });
      setSelected(res.exploitant);
      setMotif('');
      setNotice(`Décision ${STATUS_LABELS[statusValue]} enregistrée.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Décision impossible.');
    }
  }

  async function addDoc(type: string, fileName: string, expiresAt: string) {
    if (!selected) return;
    try {
      await apiRequest(`/exploitants/${selected.id}/documents`, {
        method: 'POST',
        body: JSON.stringify({ type, fileName, expiresAt: expiresAt || undefined }),
      });
      const res = await apiRequest<{ documents: ExploitantDocument[] }>(`/exploitants/${selected.id}`);
      setDocuments(res.documents ?? []);
      setNotice('Pièce ajoutée.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ajout impossible.');
    }
  }

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return exploitants.filter(
      (e) => (!status || e.status === status) && (!q || e.name.toLowerCase().includes(q) || e.code.toLowerCase().includes(q)),
    );
  }, [exploitants, search, status]);

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const e of exploitants) c[e.status] = (c[e.status] ?? 0) + 1;
    return c;
  }, [exploitants]);

  const expiring = useMemo(
    () => documents.filter((d) => d.expiresAt && new Date(d.expiresAt).getTime() - Date.now() < 30 * 864e5),
    [documents],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-[#2563EB]" />
          <h2 className="font-display text-lg font-bold text-[#0A2540] dark:text-white">Conformité des exploitants</h2>
          <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:bg-slate-800">M02</span>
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
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            ['Total', exploitants.length],
            ['En attente', counts.PENDING ?? 0],
            ['Vérifiés', counts.VERIFIED ?? 0],
            ['Rejetés', counts.REJECTED ?? 0],
          ].map(([l, v]) => (
            <div key={String(l)} className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <span className="text-xs text-slate-500 dark:text-slate-400">{l}</span>
              <strong className="mt-1 block text-2xl font-bold text-[#0A2540] dark:text-white">{v}</strong>
            </div>
          ))}
        </div>
      )}

      {(tab === 'exploitants' || tab === 'verification' || tab === 'dashboard') && (
        <>
          <div className="flex flex-wrap gap-2">
            <div className="flex flex-1 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 dark:border-slate-700 dark:bg-slate-800">
              <Search className="h-4 w-4 text-slate-400" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Rechercher (nom, code)…" className="w-full bg-transparent py-1.5 text-xs focus:outline-none" />
            </div>
            <select value={status} onChange={(e) => setStatus(e.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900">
              <option value="">Tous les statuts</option>
              {Object.keys(STATUS_LABELS).map((k) => <option key={k} value={k}>{STATUS_LABELS[k]}</option>)}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:col-span-2">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800"><tr><th className="px-3 py-2 font-semibold text-slate-500">Exploitant</th><th className="px-3 py-2 font-semibold text-slate-500">Forme</th><th className="px-3 py-2 font-semibold text-slate-500">Statut</th><th className="px-3 py-2" /></tr></thead>
                <tbody>
                  {filtered.map((e) => (
                    <tr key={e.id} className="border-t border-slate-100 dark:border-slate-800">
                      <td className="px-3 py-2"><p className="font-semibold text-[#0A2540] dark:text-slate-100">{e.name}</p><p className="text-[10px] text-slate-400">{e.code}</p></td>
                      <td className="px-3 py-2 text-slate-500">{e.legalForm}</td>
                      <td className="px-3 py-2"><span className={`rounded px-2 py-0.5 text-[10px] font-semibold ${STATUS_STYLES[e.status]}`}>{STATUS_LABELS[e.status]}</span></td>
                      <td className="px-3 py-2 text-right"><button type="button" onClick={() => void openDetail(e)} className="text-[11px] font-semibold text-[#2563EB] hover:underline">Détail</button></td>
                    </tr>
                  ))}
                  {filtered.length === 0 && <tr><td colSpan={4} className="px-3 py-6 text-center text-slate-400">Aucun exploitant.</td></tr>}
                </tbody>
              </table>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              {!selected ? (
                <p className="text-xs text-slate-400">Sélectionnez un exploitant pour la fiche, les pièces et la décision.</p>
              ) : (
                <div className="space-y-3">
                  <div><h3 className="font-display text-sm font-bold text-[#0A2540] dark:text-white">{selected.name}</h3><p className="text-[10px] text-slate-400">{selected.code} · {STATUS_LABELS[selected.status]} · {selected.country}</p></div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    <p>NIF: {selected.taxId ?? '—'} · RCS: {selected.rcsNumber ?? '—'}</p>
                    <p>Boutiques: {selected.storeIds.length}</p>
                  </div>

                  <div>
                    <label className="text-[11px] font-semibold text-slate-500">Motif (obligatoire pour rejet/attente)</label>
                    <textarea value={motif} onChange={(e) => setMotif(e.target.value)} rows={2} className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800" />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <button type="button" onClick={() => void decide('VERIFIED')} className="inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-600 px-2 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700"><Check className="h-3.5 w-3.5" />Vérifier</button>
                    <button type="button" onClick={() => void decide('REJECTED')} className="inline-flex items-center justify-center gap-1 rounded-lg bg-red-600 px-2 py-1.5 text-[11px] font-semibold text-white hover:bg-red-700"><X className="h-3.5 w-3.5" />Rejeter</button>
                    <button type="button" onClick={() => void decide('PENDING')} className="inline-flex items-center justify-center gap-1 rounded-lg bg-amber-500 px-2 py-1.5 text-[11px] font-semibold text-white hover:bg-amber-600"><Clock className="h-3.5 w-3.5" />Attente</button>
                  </div>

                  <div className="rounded-lg bg-slate-50 p-2.5 dark:bg-slate-800/60">
                    <p className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300"><FileText className="h-3.5 w-3.5" />Pièces ({documents.length})</p>
                    <div className="max-h-[120px] space-y-1 overflow-auto">
                      {documents.length === 0 ? <p className="text-[10px] text-slate-400">Aucune pièce.</p> : documents.map((d) => (
                        <div key={d.id} className="flex items-center justify-between text-[10px] text-slate-500"><span>{d.type} · {d.fileName}</span><span className={`rounded px-1.5 ${d.status === 'VERIFIED' ? 'text-emerald-600' : d.status === 'REJECTED' ? 'text-red-600' : 'text-amber-600'}`}>{d.status}</span></div>
                      ))}
                    </div>
                    <AddDocForm onAdd={addDoc} />
                  </div>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {tab === 'echeances' && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="mb-2 font-display text-sm font-bold text-[#0A2540] dark:text-white">Échéances (&lt;30 jours)</h3>
          {expiring.length === 0 ? <p className="text-xs text-slate-400">Aucune échéance proche.</p> : expiring.map((d) => (
            <div key={d.id} className="flex items-center justify-between border-b border-slate-100 py-1.5 text-xs last:border-0 dark:border-slate-800"><span>{d.type} · {d.fileName}</span><span className="text-amber-600">{new Date(d.expiresAt!).toLocaleDateString()}</span></div>
          ))}
        </div>
      )}

      {tab === 'audit' && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900">
          <p className="flex items-center gap-1 font-semibold text-slate-600 dark:text-slate-300"><ScrollText className="h-4 w-4" />Journal d'audit</p>
          <p className="mt-1">Chaque dépôt, décision et vérification est audité (acteur, motif, horodatage). Consultez l'audit global dans le module Audit & Système.</p>
        </div>
      )}
    </div>
  );
}

function AddDocForm({ onAdd }: { onAdd: (type: string, fileName: string, expiresAt: string) => void }) {
  const [type, setType] = useState('NIF');
  const [fileName, setFileName] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  return (
    <div className="mt-2 space-y-1.5">
      <div className="flex gap-1.5">
        <select value={type} onChange={(e) => setType(e.target.value)} className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-900">
          {['NIF', 'STAT', 'RCS', 'CIN', 'JUSTIF', 'OTHER'].map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <input value={fileName} onChange={(e) => setFileName(e.target.value)} placeholder="Nom du fichier" className="flex-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-900" />
      </div>
      <div className="flex gap-1.5">
        <input type="date" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} className="flex-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-900" />
        <button type="button" onClick={() => onAdd(type, fileName, expiresAt)} className="rounded-lg bg-[#2563EB] px-2 py-1 text-[11px] font-semibold text-white hover:bg-[#1D4ED8]">Ajouter</button>
      </div>
    </div>
  );
}