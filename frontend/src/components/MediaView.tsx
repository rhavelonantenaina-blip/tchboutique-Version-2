import React, { useCallback, useEffect, useState } from 'react';
import { UploadCloud, RefreshCw, Trash2, Lock, FileText, Video, GraduationCap } from 'lucide-react';
import type { PublicStaffUser, MediaAsset } from '../../../shared/types.ts';
import { apiRequest } from '../lib/api.ts';

interface MediaViewProps {
  staffUser: PublicStaffUser;
}

const TYPE_ICON = { VIDEO: Video, PDF: FileText, FORMATION: GraduationCap } as const;

export function MediaView({ staffUser }: MediaViewProps) {
  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [storeId, setStoreId] = useState(staffUser.storeIds[0] ?? '');
  const [type, setType] = useState<MediaAsset['type']>('PDF');
  const [title, setTitle] = useState('');
  const [requiresPayment, setRequiresPayment] = useState(true);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<{ assets: MediaAsset[] }>('/media');
      setAssets(res.assets);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de chargement.');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function readBase64(f: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
      reader.onerror = reject;
      reader.readAsDataURL(f);
    });
  }

  async function upload() {
    if (!file || !storeId) { setError('Fichier et boutique requis.'); return; }
    setSaving(true);
    setError(null);
    try {
      const contentBase64 = await readBase64(file);
      await apiRequest('/media', {
        method: 'POST',
        body: JSON.stringify({ storeId, type, title: title || file.name, fileName: file.name, mimeType: file.type || 'application/octet-stream', contentBase64, requiresPayment }),
      });
      setFile(null);
      setTitle('');
      setNotice('Média ajouté (stockage privé).');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload impossible.');
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: string) {
    try {
      await apiRequest(`/media/${id}`, { method: 'DELETE' });
      setNotice('Média supprimé.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Suppression impossible.');
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <UploadCloud className="h-5 w-5 text-[#2563EB]" />
          <h2 className="font-display text-lg font-bold text-[#0A2540] dark:text-white">Médias sécurisés</h2>
          <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:bg-slate-800">M00</span>
        </div>
        <button type="button" onClick={() => void load()} className="rounded-lg border border-slate-200 p-1.5 text-slate-500 dark:border-slate-700"><RefreshCw className="h-4 w-4" /></button>
      </div>

      {error && <div className="rounded-xl bg-red-50 px-4 py-2 text-xs font-medium text-red-700">{error}</div>}
      {notice && <div className="rounded-xl bg-emerald-50 px-4 py-2 text-xs font-medium text-emerald-700">{notice}</div>}

      <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <h3 className="mb-2 font-display text-sm font-bold text-[#0A2540] dark:text-white">Ajouter un média (vidéo / PDF / formation)</h3>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <select value={storeId} onChange={(e) => setStoreId(e.target.value)} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800">
            {staffUser.storeIds.length === 0 && <option value="">Aucune boutique</option>}
            {staffUser.storeIds.map((sid) => <option key={sid} value={sid}>{sid}</option>)}
          </select>
          <select value={type} onChange={(e) => setType(e.target.value as MediaAsset['type'])} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800">
            <option value="PDF">PDF</option>
            <option value="VIDEO">Vidéo</option>
            <option value="FORMATION">Formation</option>
          </select>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Titre" className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 sm:col-span-2" />
          <input type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 sm:col-span-2" />
        </div>
        <label className="mt-2 flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300">
          <input type="checkbox" checked={requiresPayment} onChange={(e) => setRequiresPayment(e.target.checked)} />
          Téléchargement soumis à paiement vérifié
        </label>
        <button type="button" onClick={() => void upload()} disabled={saving} className="mt-3 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">{saving ? 'Envoi…' : 'Ajouter'}</button>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 dark:bg-slate-800"><tr><th className="px-3 py-2 font-semibold text-slate-500">Titre</th><th className="px-3 py-2 font-semibold text-slate-500">Type</th><th className="px-3 py-2 font-semibold text-slate-500">Accès</th><th /></tr></thead>
          <tbody>
            {assets.map((a) => {
              const Icon = TYPE_ICON[a.type] ?? FileText;
              return (
                <tr key={a.id} className="border-t border-slate-100 dark:border-slate-800">
                  <td className="px-3 py-2"><span className="inline-flex items-center gap-1.5 font-semibold text-[#0A2540] dark:text-slate-100"><Icon className="h-4 w-4 text-[#2563EB]" />{a.title}</span></td>
                  <td className="px-3 py-2 text-slate-500">{a.type}</td>
                  <td className="px-3 py-2">{a.requiresPayment ? <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700"><Lock className="h-3 w-3" />Payant</span> : <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">Gratuit</span>}</td>
                  <td className="px-3 py-2 text-right"><button type="button" onClick={() => void remove(a.id)} className="text-slate-400 hover:text-red-600"><Trash2 className="h-4 w-4" /></button></td>
                </tr>
              );
            })}
            {assets.length === 0 && <tr><td colSpan={4} className="px-3 py-6 text-center text-slate-400">Aucun média.</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="text-[10px] text-slate-400">Les fichiers sont stockés en privé ; le téléchargement client exige une authentification et un paiement vérifié (HTTP 402 sinon).</p>
    </div>
  );
}