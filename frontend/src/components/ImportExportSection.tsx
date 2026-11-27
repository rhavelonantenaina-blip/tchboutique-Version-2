import React, { useMemo, useState } from 'react';
import {
  Upload,
  Download,
  Plus,
  FileSpreadsheet,
  FileText,
  CheckCircle2,
  AlertCircle,
  Clock,
  RefreshCw,
  ChevronRight,
  Package,
  Tag,
  Layers,
  DollarSign,
  Boxes,
} from 'lucide-react';
import type { CatalogImportJob, CatalogExportJob, PublicStaffUser } from '../../../shared/types.ts';
import { apiRequest } from '../lib/api.ts';

interface ImportExportSectionProps {
  staffUser: PublicStaffUser;
  canManage: boolean;
  onReload: () => Promise<void>;
  onNotify: (msg: { type: 'ok' | 'err'; text: string }) => void;
}

const ENTITY_TYPES = [
  { value: 'PRODUCT', label: 'Produits', icon: Package },
  { value: 'CATEGORY', label: 'Catégories', icon: Tag },
  { value: 'BRAND', label: 'Marques', icon: Layers },
  { value: 'RANGE', label: 'Gammes', icon: Layers },
  { value: 'PRICE', label: 'Prix', icon: DollarSign },
  { value: 'STOCK', label: 'Stock', icon: Boxes },
];

export function ImportExportSection({ staffUser, canManage, onReload, onNotify }: ImportExportSectionProps) {
  const [activeTab, setActiveTab] = useState<'import' | 'export'>('import');
  const [imports, setImports] = useState<CatalogImportJob[]>([]);
  const [exports, setExports] = useState<CatalogExportJob[]>([]);
  const [loading, setLoading] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [newEntityType, setNewEntityType] = useState('PRODUCT');
  const [newFileName, setNewFileName] = useState('');

  React.useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    setLoading(true);
    try {
      const [iRes, eRes] = await Promise.all([
        apiRequest<{ jobs: CatalogImportJob[] }>('/catalog/imports').catch(() => ({ jobs: [] })),
        apiRequest<{ jobs: CatalogExportJob[] }>('/catalog/exports').catch(() => ({ jobs: [] })),
      ]);
      setImports(iRes.jobs);
      setExports(eRes.jobs);
    } catch (err) {
      onNotify({ type: 'err', text: err instanceof Error ? err.message : 'Erreur chargement.' });
    } finally {
      setLoading(false);
    }
  }

  async function handleCreateImport(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/catalog/imports', {
        method: 'POST',
        body: JSON.stringify({ entityType: newEntityType, fileName: newFileName || undefined, dryRun: true }),
      });
      setShowCreate(false);
      setNewFileName('');
      await loadData();
      onNotify({ type: 'ok', text: 'Import créé (simulation).' });
    } catch (err) {
      onNotify({ type: 'err', text: err instanceof Error ? err.message : 'Erreur création.' });
    }
  }

  async function handleCreateExport(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/catalog/exports', {
        method: 'POST',
        body: JSON.stringify({ entityType: newEntityType, format: 'CSV' }),
      });
      setShowCreate(false);
      await loadData();
      onNotify({ type: 'ok', text: 'Export créé.' });
    } catch (err) {
      onNotify({ type: 'err', text: err instanceof Error ? err.message : 'Erreur création.' });
    }
  }

  const statusBadge = (status: string) => {
    const colors: Record<string, string> = {
      UPLOADED: 'bg-blue-50 text-blue-700',
      COMPLETED: 'bg-emerald-50 text-emerald-700',
      COMPLETED_WITH_ERRORS: 'bg-yellow-50 text-yellow-700',
      FAILED: 'bg-red-50 text-red-700',
      PENDING: 'bg-gray-100 text-gray-600',
      RUNNING: 'bg-blue-50 text-blue-700',
    };
    return <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${colors[status] ?? 'bg-gray-100 text-gray-600'}`}>{status}</span>;
  };

  const entityLabel = (type: string) => ENTITY_TYPES.find((t) => t.value === type)?.label ?? type;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0A2540]">Import / Export Catalogue</h1>
          <p className="text-sm text-slate-600">Gérez les traitements en masse du Catalogue.</p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#3B66F5] px-4 py-2 text-xs font-semibold text-white shadow-md hover:bg-[#2563EB]"
          >
            <Plus className="h-3.5 w-3.5" />
            {activeTab === 'import' ? 'Nouvel import' : 'Nouvel export'}
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-[#E2E8F0]">
        <button
          type="button"
          onClick={() => setActiveTab('import')}
          className={`flex items-center gap-1.5 px-4 py-2 text-xs font-semibold border-b-2 transition-all ${
            activeTab === 'import' ? 'border-[#3B66F5] text-[#3B66F5]' : 'border-transparent text-slate-500'
          }`}
        >
          <Upload className="h-3.5 w-3.5" /> Imports
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('export')}
          className={`flex items-center gap-1.5 px-4 py-2 text-xs font-semibold border-b-2 transition-all ${
            activeTab === 'export' ? 'border-[#3B66F5] text-[#3B66F5]' : 'border-transparent text-slate-500'
          }`}
        >
          <Download className="h-3.5 w-3.5" /> Exports
        </button>
      </div>

      {/* Create form */}
      {showCreate && canManage && (
        <form onSubmit={activeTab === 'import' ? handleCreateImport : handleCreateExport} className="tb-dash-card border-[#DBEAFE] p-5 space-y-4">
          <h2 className="text-sm font-bold text-[#0A2540]">{activeTab === 'import' ? 'Nouvel import' : 'Nouvel export'}</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Type de données</label>
              <select
                value={newEntityType}
                onChange={(e) => setNewEntityType(e.target.value)}
                className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs focus:border-[#3B66F5] focus:outline-none"
              >
                {ENTITY_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </div>
            {activeTab === 'import' && (
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Nom du fichier</label>
                <input
                  type="text"
                  value={newFileName}
                  onChange={(e) => setNewFileName(e.target.value)}
                  placeholder="produits.csv"
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs focus:border-[#3B66F5] focus:outline-none"
                />
              </div>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowCreate(false)} className="rounded-xl border border-[#E2E8F0] px-4 py-2 text-xs font-semibold text-slate-600">Annuler</button>
            <button type="submit" className="rounded-xl bg-[#3B66F5] px-4 py-2 text-xs font-semibold text-white">
              {activeTab === 'import' ? 'Créer (simulation)' : 'Créer l\'export'}
            </button>
          </div>
        </form>
      )}

      {/* List */}
      <div className="tb-dash-card overflow-x-auto">
        {activeTab === 'import' ? (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E2E8F0] bg-[#F9FAFB] text-slate-500">
              <tr>
                <th className="px-4 py-3 font-bold">Type</th>
                <th className="px-4 py-3 font-bold">Fichier</th>
                <th className="px-4 py-3 font-bold text-right">Lignes</th>
                <th className="px-4 py-3 font-bold text-right">Erreurs</th>
                <th className="px-4 py-3 font-bold">Progression</th>
                <th className="px-4 py-3 font-bold">Statut</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {imports.map((job) => (
                <tr key={job.id} className="hover:bg-[#F9FAFB]">
                  <td className="px-4 py-3 font-semibold text-[#0A2540]">{entityLabel(job.entityType)}</td>
                  <td className="px-4 py-3 text-slate-600">{job.fileName ?? '—'}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{job.totalRows}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-red-600">{job.errorRows}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 w-16 rounded-full bg-[#F1F5F9] overflow-hidden">
                        <div className="h-full rounded-full bg-[#3B66F5]" style={{ width: `${job.progress}%` }} />
                      </div>
                      <span className="text-[10px] font-bold tabular-nums">{job.progress}%</span>
                    </div>
                  </td>
                  <td className="px-4 py-3">{statusBadge(job.status)}</td>
                </tr>
              ))}
              {imports.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-400">Aucun import.</td></tr>
              )}
            </tbody>
          </table>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E2E8F0] bg-[#F9FAFB] text-slate-500">
              <tr>
                <th className="px-4 py-3 font-bold">Type</th>
                <th className="px-4 py-3 font-bold">Format</th>
                <th className="px-4 py-3 font-bold text-right">Lignes</th>
                <th className="px-4 py-3 font-bold">Statut</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {exports.map((job) => (
                <tr key={job.id} className="hover:bg-[#F9FAFB]">
                  <td className="px-4 py-3 font-semibold text-[#0A2540]">{entityLabel(job.entityType)}</td>
                  <td className="px-4 py-3">{job.format}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{job.rowCount}</td>
                  <td className="px-4 py-3">{statusBadge(job.status)}</td>
                </tr>
              ))}
              {exports.length === 0 && (
                <tr><td colSpan={4} className="px-4 py-8 text-center text-xs text-slate-400">Aucun export.</td></tr>
              )}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}