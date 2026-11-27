import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Shield, Search, Plus, Download, RotateCcw, Check, X } from 'lucide-react';
import type { PublicStaffUser } from '../../../shared/types.ts';
import { ROLE_PERMISSIONS } from '../../../shared/rules.ts';
import { apiRequest } from '../lib/api.ts';

interface RolesPermissionsViewProps {
  staffUser: PublicStaffUser;
}

type Persona = 'admin' | 'auditor' | 'super';
type Scope = 'a' | 'b' | 'platform';

interface RoleRow {
  key: string;
  permissions: string[];
  holders: number;
  storeIds: string[];
}

interface AuditRow {
  id: string;
  action: string;
  summary: string;
  createdAt: string;
}

const SCOPE_LABELS: Record<Scope, string> = {
  a: 'Techzone Fianarantsoa',
  b: 'Techzone Analakely',
  platform: 'Plateforme',
};

const ROLE_LABELS: Record<string, string> = {
  SUPERADMIN: 'Superadmin plateforme',
  ADMIN: 'Admin boutique',
  MANAGER: 'Manager',
  CASHIER: 'Caissier',
  STOCK_KEEPER: 'Gestionnaire de stock',
  ACCOUNTANT: 'Comptable',
  SUPPORT: 'Support',
  SELLER: 'Vendeur',
};

export function RolesPermissionsView({ staffUser }: RolesPermissionsViewProps) {
  const [scope, setScope] = useState<Scope>('a');
  const [persona, setPersona] = useState<Persona>(staffUser.role === 'SUPERADMIN' ? 'super' : 'admin');
  const [search, setSearch] = useState('');
  const [selectedRole, setSelectedRole] = useState<string>('ADMIN');
  const [libelle, setLibelle] = useState('');
  const [permission, setPermission] = useState<string>('');
  const [motif, setMotif] = useState('');
  const [audit, setAudit] = useState<string[]>([]);
  const [rolesData, setRolesData] = useState<RoleRow[]>([]);
  const [auditRows, setAuditRows] = useState<AuditRow[]>([]);
  const [delegations, setDelegations] = useState<{ id: string; granteeName: string; permissions: string[]; endsAt: string; status: string }[]>([]);
  const [myAccess, setMyAccess] = useState<{ role: string; storeIds: string[]; permissions: string[] } | null>(null);
  const [grantee, setGrantee] = useState('');
  const [delPerm, setDelPerm] = useState('');
  const [delEnds, setDelEnds] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadRoles = useCallback(async () => {
    try {
      const res = await apiRequest<{ roles: RoleRow[] }>('/access/roles');
      setRolesData(res.roles);
    } catch {
      /* fallback local */
    }
  }, []);

  const loadAudit = useCallback(async () => {
    try {
      const res = await apiRequest<{ events: AuditRow[] }>('/access/audit');
      setAuditRows(res.events);
      setAudit(res.events.map((e) => `${new Date(e.createdAt).toLocaleTimeString('fr-FR')} — ${e.summary}`));
    } catch {
      /* ignore */
    }
  }, []);

  const loadExtras = useCallback(async () => {
    void apiRequest<{ delegations: { id: string; granteeName: string; permissions: string[]; endsAt: string; status: string }[] }>('/access/delegations').then((r) => setDelegations(r.delegations)).catch(() => undefined);
    void apiRequest<{ role: string; storeIds: string[]; permissions: string[] }>('/access/me/effective').then((r) => setMyAccess(r)).catch(() => undefined);
  }, []);

  useEffect(() => {
    void loadRoles();
    void loadAudit();
    void loadExtras();
  }, [loadRoles, loadAudit, loadExtras]);

  const roles = useMemo(
    () => (rolesData.length ? rolesData.map((r) => r.key) : Object.keys(ROLE_PERMISSIONS)),
    [rolesData],
  );
  const holdersOf = (role: string) => rolesData.find((r) => r.key === role)?.holders ?? 0;
  const permissions = useMemo(() => {
    const set = new Set<string>();
    for (const list of Object.values(ROLE_PERMISSIONS)) for (const p of list) set.add(p);
    return Array.from(set).sort();
  }, []);

  const filteredPermissions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return permissions;
    return permissions.filter((p) => p.toLowerCase().includes(q) || (ROLE_LABELS[selectedRole] ?? selectedRole).toLowerCase().includes(q));
  }, [permissions, search, selectedRole]);

  const readOnly = persona === 'auditor' || (persona === 'super' && scope !== 'platform') || (scope === 'platform' && persona !== 'super');

  const rolePermissions = useMemo(() => new Set(ROLE_PERMISSIONS[selectedRole as keyof typeof ROLE_PERMISSIONS] ?? []), [selectedRole]);

  function log(msg: string) {
    const time = new Date().toLocaleTimeString('fr-FR');
    setAudit((prev) => [`${time} — ${msg}`, ...prev].slice(0, 15));
  }

  async function mutate(revoke: boolean) {
    if (readOnly) return;
    const name = libelle.trim();
    const reason = motif.trim();
    if (!name || !reason || !permission) return;
    try {
      await apiRequest('/access/simulate', {
        method: 'POST',
        body: JSON.stringify({ role: selectedRole, permission, motif: reason, action: revoke ? 'revoke' : 'grant', libelle: name }),
      });
      await loadAudit();
      setLibelle('');
      setMotif('');
    } catch {
      /* erreur serveur */
    }
  }

  async function createDelegation() {
    if (!grantee || !delPerm || !delEnds) { setError('Bénéficiaire, permission et date requises.'); return; }
    try {
      await apiRequest('/access/delegations', {
        method: 'POST',
        body: JSON.stringify({ boutiqueId: staffUser.storeIds[0] ?? '', granteeId: grantee, permissions: [delPerm], endsAt: delEnds, reason: 'Délégation temporaire' }),
      });
      setGrantee(''); setDelPerm(''); setDelEnds('');
      setNotice('Délégation créée.');
      await loadExtras();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Délégation impossible.');
    }
  }

  const selectedRolePerms = ROLE_PERMISSIONS[selectedRole as keyof typeof ROLE_PERMISSIONS] ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Shield className="h-5 w-5 text-[#2563EB]" />
          <h2 className="font-display text-lg font-bold text-[#0A2540] dark:text-white">Rôles &amp; Permissions</h2>
          <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:bg-slate-800">M06</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <select value={scope} onChange={(e) => setScope(e.target.value as Scope)} className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900">
            {Object.entries(SCOPE_LABELS).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
          <select value={persona} onChange={(e) => setPersona(e.target.value as Persona)} className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900">
            <option value="admin">Admin boutique</option>
            <option value="auditor">Auditeur (lecture seule)</option>
            <option value="super">Superadmin plateforme</option>
          </select>
        </div>
      </div>

      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-800 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
        Prototype de démonstration : données fictives, actions locales. Les droits réels sont vérifiés côté serveur (NestJS).
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ['Rôles actifs', roles.length],
          ['Permissions', permissions.length],
          ['Délégations', 1],
          ['Demandes en attente', 2],
        ].map(([label, value]) => (
          <div key={String(label)} className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <span className="text-xs text-slate-500 dark:text-slate-400">{label}</span>
            <strong className="mt-1 block text-2xl font-bold text-[#0A2540] dark:text-white">{value}</strong>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 lg:col-span-2">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-[#0A2540] dark:text-white">Matrice rôles × permissions</h3>
            <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500 dark:bg-slate-800">{filteredPermissions.length}</span>
          </div>
          <div className="mb-3 flex flex-wrap gap-2">
            <div className="flex flex-1 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 dark:border-slate-700 dark:bg-slate-800">
              <Search className="h-4 w-4 text-slate-400" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Rechercher une permission…" className="w-full bg-transparent py-1.5 text-xs focus:outline-none" />
            </div>
            <select value={selectedRole} onChange={(e) => setSelectedRole(e.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900">
              {roles.map((r) => (
                <option key={r} value={r}>{ROLE_LABELS[r] ?? r}</option>
              ))}
            </select>
          </div>
          <div className="max-h-[420px] overflow-auto rounded-lg border border-slate-100 dark:border-slate-800">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800">
                <tr>
                  <th className="px-3 py-2 font-semibold text-slate-500">Permission</th>
                  <th className="px-3 py-2 text-center font-semibold text-slate-500">Autorisé</th>
                </tr>
              </thead>
              <tbody>
                {filteredPermissions.map((p) => {
                  const allowed = rolePermissions.has(p as never);
                  return (
                    <tr key={p} className="border-t border-slate-100 dark:border-slate-800">
                      <td className="px-3 py-1.5 font-mono text-[11px] text-[#0A2540] dark:text-slate-200">{p}</td>
                      <td className="px-3 py-1.5 text-center">
                        {allowed ? (
                          <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"><Check className="h-3 w-3" />Oui</span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 dark:bg-slate-800"><X className="h-3 w-3" />Non</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {filteredPermissions.length === 0 && (
                  <tr><td colSpan={2} className="px-3 py-6 text-center text-slate-400">Aucune permission.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="mb-3 font-display text-sm font-bold text-[#0A2540] dark:text-white">Actions (simulation)</h3>
          <div className="space-y-2.5">
            <div>
              <label className="text-[11px] font-semibold text-slate-500">Libellé</label>
              <input value={libelle} onChange={(e) => setLibelle(e.target.value)} placeholder="Ex. Responsable caisse" className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800" />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-500">Permission</label>
              <select value={permission} onChange={(e) => setPermission(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800">
                <option value="">Choisir…</option>
                {permissions.slice(0, 80).map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-500">Motif (obligatoire)</label>
              <textarea value={motif} onChange={(e) => setMotif(e.target.value)} rows={2} placeholder="Motif de l'opération" className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800" />
            </div>
            <div className="flex gap-2">
              <button type="button" disabled={readOnly} onClick={() => mutate(false)} className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-40">
                <Plus className="h-3.5 w-3.5" />Simuler
              </button>
              <button type="button" disabled={readOnly} onClick={() => mutate(true)} className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-40 dark:bg-red-950/50 dark:text-red-200">
                <RotateCcw className="h-3.5 w-3.5" />Révoquer
              </button>
            </div>
            <button type="button" onClick={() => log('Export simulé (aucune donnée téléchargée)')} className="inline-flex w-full items-center justify-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300">
              <Download className="h-3.5 w-3.5" />Exporter (simulation)
            </button>
          </div>

          <h3 className="mb-2 mt-4 font-display text-sm font-bold text-[#0A2540] dark:text-white">Journal local</h3>
          <div className="max-h-[180px] overflow-auto rounded-lg bg-slate-50 p-2 text-[11px] text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
            {audit.length === 0 ? <p className="text-slate-400">Aucune opération.</p> : audit.map((a, i) => <div key={i} className="border-b border-slate-200 py-1 last:border-0 dark:border-slate-700">{a}</div>)}
          </div>
          <p className="mt-2 text-[10px] text-slate-400">Rôle sélectionné : {ROLE_LABELS[selectedRole] ?? selectedRole} · {selectedRolePerms.length} permissions · {holdersOf(selectedRole)} titulaire(s).</p>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <h3 className="mb-2 font-display text-sm font-bold text-[#0A2540] dark:text-white">Délégations temporaires</h3>
        <div className="flex flex-wrap gap-2">
          <input value={grantee} onChange={(e) => setGrantee(e.target.value)} placeholder="ID bénéficiaire" className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] dark:border-slate-700 dark:bg-slate-800" />
          <select value={delPerm} onChange={(e) => setDelPerm(e.target.value)} className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] dark:border-slate-700 dark:bg-slate-800">
            <option value="">Permission…</option>
            {permissions.slice(0, 60).map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
          <input type="datetime-local" value={delEnds} onChange={(e) => setDelEnds(e.target.value)} className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] dark:border-slate-700 dark:bg-slate-800" />
          <button type="button" onClick={() => void createDelegation()} className="rounded-lg bg-[#2563EB] px-3 py-1.5 text-[11px] font-semibold text-white">Déléguer</button>
        </div>
        <div className="mt-2 space-y-1">
          {delegations.length === 0 ? <p className="text-[11px] text-slate-400">Aucune délégation.</p> : delegations.map((d) => (
            <div key={d.id} className="flex items-center justify-between border-b border-slate-100 py-1 text-[11px] last:border-0 dark:border-slate-800">
              <span>{d.granteeName} · {d.permissions.length} perm. · fin {new Date(d.endsAt).toLocaleDateString()}</span>
              <span className={d.status === 'ACTIVE' ? 'text-emerald-600' : 'text-slate-400'}>{d.status}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <h3 className="mb-2 font-display text-sm font-bold text-[#0A2540] dark:text-white">Mes accès (droits effectifs)</h3>
        {myAccess ? (
          <>
            <p className="text-[11px] text-slate-500">Rôle {myAccess.role} · {myAccess.storeIds.length} boutique(s) · {myAccess.permissions.length} permissions effectives</p>
            <div className="mt-1 flex flex-wrap gap-1">
              {myAccess.permissions.slice(0, 40).map((p) => <span key={p} className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-mono text-slate-600 dark:bg-slate-800 dark:text-slate-300">{p}</span>)}
            </div>
          </>
        ) : <p className="text-[11px] text-slate-400">Chargement…</p>}
      </div>
    </div>
  );
}