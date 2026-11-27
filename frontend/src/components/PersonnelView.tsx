import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Users, RefreshCw, UserPlus, Power, Search } from 'lucide-react';
import type { PublicStaffUser, Membership } from '../../../shared/types.ts';
import { apiRequest } from '../lib/api.ts';
import { ErrorState } from './ui/States.tsx';

interface PersonnelViewProps {
  staffUser: PublicStaffUser;
}

type Tab = 'annuaire' | 'invitations' | 'affectations' | 'importexport';

const ROLE_LABELS: Record<string, string> = {
  SUPERADMIN: 'Superadmin',
  ADMIN: 'Admin boutique',
  MANAGER: 'Manager',
  CASHIER: 'Caissier',
  STOCK_KEEPER: 'Stock',
  ACCOUNTANT: 'Comptable',
  SUPPORT: 'Support',
  SELLER: 'Vendeur',
  LIVREUR: 'Livreur',
};

export function PersonnelView({ staffUser: _staffUser }: PersonnelViewProps) {
  const [tab, setTab] = useState<Tab>('annuaire');
  const [users, setUsers] = useState<PublicStaffUser[]>([]);
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showInvite, setShowInvite] = useState(false);
  const [csvText, setCsvText] = useState('[\n  { "name": "Jean Dupont", "email": "jean@boutique.mg", "role": "CASHIER" }\n]');
  const [importResult, setImportResult] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [u, m] = await Promise.all([
        apiRequest<{ users: PublicStaffUser[] }>('/users'),
        apiRequest<{ memberships: Membership[] }>('/memberships').catch(() => ({ memberships: [] as Membership[] })),
      ]);
      setUsers(u.users);
      setMemberships(m.memberships);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de chargement.');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function toggleActive(u: PublicStaffUser) {
    try {
      await apiRequest(`/users/${u.id}`, { method: 'PATCH', body: JSON.stringify({ active: !u.active }) });
      setNotice(u.active ? 'Collaborateur désactivé.' : 'Collaborateur réintégré.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action impossible.');
    }
  }

  async function importCsv(commit: boolean) {
    let rows: Array<{ name?: string; email?: string; role?: string }> = [];
    try {
      rows = JSON.parse(csvText);
    } catch {
      setError('JSON invalide.');
      return;
    }
    try {
      const res = await apiRequest<{ valid: number; errors: string[]; created: number }>(
        commit ? '/users/import/commit' : '/users/import/preview',
        { method: 'POST', body: JSON.stringify({ rows }) },
      );
      setImportResult(`${commit ? 'Import' : 'Aperçu'} : ${res.valid} valide(s), ${res.created} créé(s). ${res.errors.length} erreur(s). ${res.errors.slice(0, 3).join(' | ')}`);
      if (commit) await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import impossible.');
    }
  }

  async function exportCsv() {
    try {
      const token = localStorage.getItem('tb_staff_token') ?? '';
      const res = await fetch('/api/v1/users/export', { headers: { Authorization: `Bearer ${token}` } });
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'personnel.csv';
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setError('Export impossible.');
    }
  }

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return users.filter((u) => !q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q) || (ROLE_LABELS[u.role] ?? u.role).toLowerCase().includes(q));
  }, [users, search]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Users className="h-5 w-5 text-[#2563EB]" />
          <h2 className="font-display text-lg font-bold text-[#0A2540] dark:text-white">Personnel</h2>
          <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:bg-slate-800">M05</span>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => void load()} className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800" aria-label="Actualiser"><RefreshCw className="h-4 w-4" /></button>
          <button type="button" onClick={() => setShowInvite(true)} className="inline-flex items-center gap-1 rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1D4ED8]"><UserPlus className="h-3.5 w-3.5" />Inviter</button>
        </div>
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {([{ id: 'annuaire', label: 'Annuaire' }, { id: 'invitations', label: 'Invitations' }, { id: 'affectations', label: 'Affectations' }, { id: 'importexport', label: 'Import / Export' }] as { id: Tab; label: string }[]).map((t) => (
          <button key={t.id} type="button" onClick={() => setTab(t.id)} className={`shrink-0 rounded-lg px-3 py-1.5 text-[11px] font-semibold ${tab === t.id ? 'bg-[#0A2540] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'}`}>{t.label}</button>
        ))}
      </div>

      {error && <ErrorState error={error} onRetry={() => void load()} />}
      {notice && <div className="rounded-xl bg-emerald-50 px-4 py-2 text-xs font-medium text-emerald-700">{notice}</div>}

      {tab === 'annuaire' && (
        <>
          <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 dark:border-slate-700 dark:bg-slate-800">
            <Search className="h-4 w-4 text-slate-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Rechercher (nom, email, rôle)…" className="w-full bg-transparent py-1.5 text-xs focus:outline-none" />
          </div>
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800"><tr><th className="px-3 py-2 font-semibold text-slate-500">Collaborateur</th><th className="px-3 py-2 font-semibold text-slate-500">Rôle</th><th className="px-3 py-2 font-semibold text-slate-500">Boutiques</th><th className="px-3 py-2 font-semibold text-slate-500">État</th><th /></tr></thead>
              <tbody>
                {filtered.map((u) => (
                  <tr key={u.id} className="border-t border-slate-100 dark:border-slate-800">
                    <td className="px-3 py-2"><p className="font-semibold text-[#0A2540] dark:text-slate-100">{u.name}</p><p className="text-[10px] text-slate-400">{u.email}</p></td>
                    <td className="px-3 py-2 text-slate-500">{ROLE_LABELS[u.role] ?? u.role}</td>
                    <td className="px-3 py-2 text-slate-500">{u.storeIds.length}</td>
                    <td className="px-3 py-2"><span className={`rounded px-2 py-0.5 text-[10px] font-semibold ${u.active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-200 text-slate-500'}`}>{u.active ? 'Actif' : 'Inactif'}</span></td>
                    <td className="px-3 py-2 text-right"><button type="button" onClick={() => void toggleActive(u)} className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"><Power className="h-3 w-3" />{u.active ? 'Désactiver' : 'Réintégrer'}</button></td>
                  </tr>
                ))}
                {filtered.length === 0 && <tr><td colSpan={5} className="px-3 py-6 text-center text-slate-400">Aucun collaborateur.</td></tr>}
              </tbody>
            </table>
          </div>
        </>
      )}

      {tab === 'invitations' && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800"><tr><th className="px-3 py-2 font-semibold text-slate-500">Collaborateur</th><th className="px-3 py-2 font-semibold text-slate-500">Rôle</th><th className="px-3 py-2 font-semibold text-slate-500">Statut</th></tr></thead>
            <tbody>
              {memberships.filter((m) => m.status === 'INVITED').map((m) => (
                <tr key={m.id} className="border-t border-slate-100 dark:border-slate-800"><td className="px-3 py-2">{users.find((u) => u.id === m.userId)?.name ?? m.userId}</td><td className="px-3 py-2 text-slate-500">{ROLE_LABELS[m.role] ?? m.role}</td><td className="px-3 py-2"><span className="rounded bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">Invité</span></td></tr>
              ))}
              {memberships.filter((m) => m.status === 'INVITED').length === 0 && <tr><td colSpan={3} className="px-3 py-6 text-center text-slate-400">Aucune invitation en attente.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'affectations' && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800"><tr><th className="px-3 py-2 font-semibold text-slate-500">Collaborateur</th><th className="px-3 py-2 font-semibold text-slate-500">Boutique</th><th className="px-3 py-2 font-semibold text-slate-500">Rôle</th><th className="px-3 py-2 font-semibold text-slate-500">Statut</th></tr></thead>
            <tbody>
              {memberships.map((m) => (
                <tr key={m.id} className="border-t border-slate-100 dark:border-slate-800"><td className="px-3 py-2">{users.find((u) => u.id === m.userId)?.name ?? m.userId}</td><td className="px-3 py-2 text-slate-500">{m.boutiqueId ?? 'Organisation'}</td><td className="px-3 py-2 text-slate-500">{ROLE_LABELS[m.role] ?? m.role}</td><td className="px-3 py-2 text-slate-500">{m.status}</td></tr>
              ))}
              {memberships.length === 0 && <tr><td colSpan={4} className="px-3 py-6 text-center text-slate-400">Aucune affectation.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'importexport' && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="mb-2 font-display text-sm font-bold text-[#0A2540] dark:text-white">Import / Export du personnel</h3>
          {importResult && <p className="mb-2 rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-600 dark:bg-slate-800">{importResult}</p>}
          <textarea value={csvText} onChange={(e) => setCsvText(e.target.value)} rows={6} className="w-full rounded-lg border border-slate-200 bg-slate-50 p-2 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-800" />
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" onClick={() => void importCsv(false)} className="rounded-lg bg-slate-600 px-3 py-1.5 text-xs font-semibold text-white">Prévisualiser</button>
            <button type="button" onClick={() => void importCsv(true)} className="rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white">Importer</button>
            <button type="button" onClick={() => void exportCsv()} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600">Exporter CSV</button>
          </div>
          <p className="mt-2 text-[10px] text-slate-400">L'import ne crée aucun rôle privilégié implicite ; les comptes reçoivent un mot de passe aléatoire à réinitialiser.</p>
        </div>
      )}

      {showInvite && <InviteModal onClose={() => setShowInvite(false)} onCreated={async () => { setShowInvite(false); setNotice('Invitation créée.'); await load(); }} />}
    </div>
  );
}

function InviteModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('CASHIER');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit() {
    if (!name.trim() || !email.trim() || !password) { setError('Nom, email et mot de passe requis.'); return; }
    setSaving(true);
    try {
      await apiRequest('/users', { method: 'POST', body: JSON.stringify({ name, email, password, role }) });
      onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invitation impossible.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl dark:bg-slate-900" onClick={(e) => e.stopPropagation()}>
        <h3 className="font-display text-sm font-bold text-[#0A2540] dark:text-white">Inviter un collaborateur</h3>
        {error && <p className="mt-2 text-xs font-medium text-red-600">{error}</p>}
        <div className="mt-3 space-y-2">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nom complet" className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800" />
          <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="email@exemple.com" className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800" />
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Mot de passe initial" className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800" />
          <select value={role} onChange={(e) => setRole(e.target.value)} className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800">
            {Object.entries(ROLE_LABELS).filter(([k]) => k !== 'SUPERADMIN').map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-xl px-3 py-2 text-xs font-semibold text-slate-500">Annuler</button>
          <button type="button" onClick={() => void submit()} disabled={saving} className="rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50">{saving ? 'Envoi…' : 'Inviter'}</button>
        </div>
      </div>
    </div>
  );
}