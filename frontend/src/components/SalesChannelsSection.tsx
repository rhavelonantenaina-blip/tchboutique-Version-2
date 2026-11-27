import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Filter,
  Download,
  Upload,
  MoreHorizontal,
  Edit as EditIcon,
  Trash2,
  Eye,
  CheckCircle2,
  X,
  Globe,
  ShoppingBag,
  Smartphone,
  Headset,
  Store,
  FileText,
} from 'lucide-react';
import type { SalesChannel, PublicStaffUser } from '../../../shared/types.ts';
import { apiRequest } from '../lib/api.ts';

interface SalesChannelsSectionProps {
  staffUser: PublicStaffUser;
  canManage: boolean;
  onReload: () => Promise<void>;
  onNotify: (msg: { type: 'ok' | 'err'; text: string }) => void;
}

const CHANNEL_ICONS: Record<string, React.ElementType> = {
  POS: ShoppingBag,
  WEB: Globe,
  MOBILE: Smartphone,
  ASSISTED: Headset,
  MARKETPLACE: Store,
  MANUAL: FileText,
  B2B: Store,
};

const STATUS_COLORS: Record<string, string> = {
  DRAFT: 'bg-gray-100 text-gray-600',
  ACTIVE: 'bg-emerald-50 text-emerald-700',
  SUSPENDED: 'bg-yellow-50 text-yellow-700',
  ARCHIVED: 'bg-slate-100 text-slate-500',
};

export function SalesChannelsSection({ staffUser, canManage, onReload, onNotify }: SalesChannelsSectionProps) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [channels, setChannels] = useState<SalesChannel[]>([]);
  const [loading, setLoading] = useState(false);
  const [showCreate, setShowCreate] = useState(false);

  // Create form
  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState<SalesChannel['type']>('WEB');
  const [newDescription, setNewDescription] = useState('');

  React.useEffect(() => {
    loadChannels();
  }, []);

  async function loadChannels() {
    setLoading(true);
    try {
      const res = await apiRequest<{ channels: SalesChannel[] }>('/sales/channels');
      setChannels(res.channels);
    } catch (err) {
      onNotify({ type: 'err', text: err instanceof Error ? err.message : 'Erreur chargement canaux.' });
    } finally {
      setLoading(false);
    }
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return channels.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (q && !`${c.name} ${c.code}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [channels, query, statusFilter]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/sales/channels', {
        method: 'POST',
        body: JSON.stringify({
          code: newCode,
          name: newName,
          type: newType,
          description: newDescription || undefined,
        }),
      });
      setNewCode('');
      setNewName('');
      setNewDescription('');
      setShowCreate(false);
      await loadChannels();
      onNotify({ type: 'ok', text: 'Canal créé.' });
    } catch (err) {
      onNotify({ type: 'err', text: err instanceof Error ? err.message : 'Erreur création.' });
    }
  }

  async function setStatus(channel: SalesChannel, status: SalesChannel['status']) {
    try {
      const action = status === 'ACTIVE' ? 'activate' : status === 'SUSPENDED' ? 'suspend' : 'archive';
      await apiRequest(`/sales/channels/${channel.id}/${action}`, { method: 'POST' });
      await loadChannels();
      onNotify({ type: 'ok', text: `Canal ${channel.name} → ${status}.` });
    } catch (err) {
      onNotify({ type: 'err', text: err instanceof Error ? err.message : 'Erreur statut.' });
    }
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0A2540]">
            Canaux de vente <span className="text-[#3B66F5]">({channels.length})</span>
          </h1>
          <p className="text-sm text-slate-600">
            Gérez les canaux de commercialisation de vos boutiques.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#3B66F5] px-4 py-2 text-xs font-semibold text-white shadow-md hover:bg-[#2563EB]"
          >
            <Plus className="h-3.5 w-3.5" />
            Nouveau canal
          </button>
        )}
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2 left-3 h-3.5 w-3.5 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Rechercher..."
              className="w-48 rounded-full border border-[#E2E8F0] bg-white py-1.5 pl-8 pr-3 text-xs text-slate-600 focus:border-[#3B66F5] focus:outline-none"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-full border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs text-slate-600"
          >
            <option value="all">Tous statuts</option>
            <option value="ACTIVE">Actifs</option>
            <option value="SUSPENDED">Suspendus</option>
            <option value="ARCHIVED">Archivés</option>
            <option value="DRAFT">Brouillons</option>
          </select>
        </div>
      </div>

      {/* Create form */}
      {showCreate && canManage && (
        <form onSubmit={handleCreate} className="tb-dash-card border-[#DBEAFE] p-5 space-y-4">
          <h2 className="text-sm font-bold text-[#0A2540]">Nouveau canal</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Nom *</label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Ex: Vente en ligne"
                className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs focus:border-[#3B66F5] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Code *</label>
              <input
                type="text"
                required
                value={newCode}
                onChange={(e) => setNewCode(e.target.value.toUpperCase())}
                placeholder="Ex: WEB"
                className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-mono uppercase focus:border-[#3B66F5] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Type *</label>
              <select
                value={newType}
                onChange={(e) => setNewType(e.target.value as SalesChannel['type'])}
                className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs focus:border-[#3B66F5] focus:outline-none"
              >
                <option value="POS">POS</option>
                <option value="WEB">WEB</option>
                <option value="MOBILE">MOBILE</option>
                <option value="ASSISTED">ASSISTED</option>
                <option value="MARKETPLACE">MARKETPLACE</option>
                <option value="MANUAL">MANUAL</option>
                <option value="B2B">B2B</option>
              </select>
            </div>
            <div className="sm:col-span-2 lg:col-span-4">
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Description</label>
              <input
                type="text"
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="Description du canal"
                className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs focus:border-[#3B66F5] focus:outline-none"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowCreate(false)} className="rounded-xl border border-[#E2E8F0] px-4 py-2 text-xs font-semibold text-slate-600">
              Annuler
            </button>
            <button type="submit" className="rounded-xl bg-[#3B66F5] px-4 py-2 text-xs font-semibold text-white">
              Créer
            </button>
          </div>
        </form>
      )}

      {/* Table */}
      <div className="tb-dash-card overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#E2E8F0] bg-[#F9FAFB] text-slate-500">
            <tr>
              <th className="px-4 py-3 font-bold">Canal</th>
              <th className="px-4 py-3 font-bold">Code</th>
              <th className="px-4 py-3 font-bold">Type</th>
              <th className="px-4 py-3 font-bold">Statut</th>
              <th className="px-4 py-3 font-bold text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {filtered.map((channel) => {
              const Icon = CHANNEL_ICONS[channel.type] ?? Store;
              return (
                <tr key={channel.id} className="hover:bg-[#F9FAFB]">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#3B66F5]">
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      <span className="font-semibold text-[#0A2540]">{channel.name}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-[10px] text-slate-500">{channel.code}</td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-[#F1F5F9] px-2 py-0.5 text-[10px] font-bold text-slate-600">
                      {channel.type}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${STATUS_COLORS[channel.status] ?? 'bg-gray-100 text-gray-600'}`}>
                      {channel.status}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      {canManage && channel.status !== 'ARCHIVED' && (
                        <>
                          {channel.status !== 'ACTIVE' && (
                            <button type="button" onClick={() => setStatus(channel, 'ACTIVE')} className="rounded-lg p-1.5 text-slate-400 hover:bg-emerald-50 hover:text-emerald-600" title="Activer">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {channel.status === 'ACTIVE' && (
                            <button type="button" onClick={() => setStatus(channel, 'SUSPENDED')} className="rounded-lg p-1.5 text-slate-400 hover:bg-yellow-50 hover:text-yellow-600" title="Suspendre">
                              <X className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button type="button" onClick={() => setStatus(channel, 'ARCHIVED')} className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600" title="Archiver">
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-400">
                  Aucun canal trouvé.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}