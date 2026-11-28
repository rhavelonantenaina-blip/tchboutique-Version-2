import React, { useCallback, useEffect, useState } from 'react';
import { Store as StoreIcon, RefreshCw, Save, Plus, Trash2, CreditCard } from 'lucide-react';
import type { PublicStaffUser, Store, PaymentDestination } from '../../../shared/types.ts';
import { apiRequest } from '../lib/api';

interface MaBoutiqueViewProps {
  staffUser: PublicStaffUser;
}

export function MaBoutiqueView({ staffUser }: MaBoutiqueViewProps) {
  const storeId = staffUser.storeIds[0] ?? '';
  const [store, setStore] = useState<Store | null>(null);
  const [methods, setMethods] = useState<PaymentDestination[]>([]);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [mMethod, setMMethod] = useState('mobile_money');
  const [mLabel, setMLabel] = useState('Mvola');
  const [mAccount, setMAccount] = useState('');
  const [mHolder, setMHolder] = useState('');

  const load = useCallback(async () => {
    if (!storeId) { setError('Aucune boutique associée.'); return; }
    try {
      const res = await apiRequest<{ store: Store; methods: PaymentDestination[] }>(`/boutiques/${storeId}/info`);
      setStore(res.store);
      setName(res.store.name);
      setPhone(res.store.phone ?? '');
      setAddress(res.store.address ?? '');
      setDescription(res.store.description ?? '');
      setMethods(res.methods);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de chargement.');
    }
  }, [storeId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function saveInfo() {
    try {
      await apiRequest(`/boutiques/${storeId}/info`, { method: 'PATCH', body: JSON.stringify({ name, phone, address, description }) });
      setNotice('Informations enregistrées.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Enregistrement impossible.');
    }
  }

  async function addMethod() {
    if (!mAccount.trim()) { setError('Numéro/compte requis.'); return; }
    try {
      await apiRequest(`/boutiques/${storeId}/payment-methods`, { method: 'POST', body: JSON.stringify({ method: mMethod, label: mLabel, accountIdentifier: mAccount, accountHolderName: mHolder }) });
      setMAccount('');
      setNotice('Moyen de paiement enregistré.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ajout impossible.');
    }
  }

  async function removeMethod(method: string) {
    try {
      await apiRequest(`/boutiques/${storeId}/payment-methods/${method}`, { method: 'DELETE' });
      setNotice('Moyen supprimé.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Suppression impossible.');
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <StoreIcon className="h-5 w-5 text-[#2563EB]" />
        <h2 className="font-display text-lg font-bold text-[#0A2540] dark:text-white">Ma boutique</h2>
      </div>

      {(error || notice) && <div className={`rounded-xl px-4 py-2 text-xs font-medium ${error ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'}`}>{error ?? notice}</div>}

      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h3 className="mb-3 font-display text-sm font-bold text-[#0A2540] dark:text-white">Informations de la boutique</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nom" className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800" />
          <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Téléphone" className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800" />
          <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Adresse" className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs sm:col-span-2 dark:border-slate-700 dark:bg-slate-800" />
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} placeholder="Description" className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs sm:col-span-2 dark:border-slate-700 dark:bg-slate-800" />
        </div>
        <button type="button" onClick={() => void saveInfo()} className="mt-3 inline-flex items-center gap-1 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8]"><Save className="h-3.5 w-3.5" />Enregistrer</button>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h3 className="mb-3 flex items-center gap-1.5 font-display text-sm font-bold text-[#0A2540] dark:text-white"><CreditCard className="h-4 w-4 text-[#2563EB]" />Moyens de paiement (numéros)</h3>
        <div className="space-y-2">
          {methods.length === 0 ? <p className="text-xs text-slate-400">Aucun moyen configuré.</p> : methods.map((m) => (
            <div key={m.id} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-700">
              <div><p className="font-semibold text-[#0A2540] dark:text-slate-100">{m.label} · {m.method}</p><p className="text-[11px] text-slate-500">{m.accountIdentifier}{m.accountHolderName ? ` — ${m.accountHolderName}` : ''}</p></div>
              <button type="button" onClick={() => void removeMethod(m.method)} className="text-slate-400 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
            </div>
          ))}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <select value={mMethod} onChange={(e) => setMMethod(e.target.value)} className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] dark:border-slate-700 dark:bg-slate-800">
            <option value="mobile_money">Mobile Money</option>
            <option value="card">Carte</option>
            <option value="cash">Espèces</option>
            <option value="credit">Crédit</option>
          </select>
          <input value={mLabel} onChange={(e) => setMLabel(e.target.value)} placeholder="Libellé (Mvola/Orange…)" className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] dark:border-slate-700 dark:bg-slate-800" />
          <input value={mAccount} onChange={(e) => setMAccount(e.target.value)} placeholder="Numéro / compte" className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] dark:border-slate-700 dark:bg-slate-800" />
          <input value={mHolder} onChange={(e) => setMHolder(e.target.value)} placeholder="Titulaire (optionnel)" className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] dark:border-slate-700 dark:bg-slate-800" />
        </div>
        <button type="button" onClick={() => void addMethod()} className="mt-2 inline-flex items-center gap-1 rounded-lg bg-[#0A2540] px-3 py-1.5 text-[11px] font-semibold text-white"><Plus className="h-3.5 w-3.5" />Ajouter le moyen</button>
      </div>
    </div>
  );
}