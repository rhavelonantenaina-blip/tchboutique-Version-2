import React, { useMemo, useState } from 'react';
import {
  Search,
  Save,
  RotateCcw,
  Settings,
  Package,
  Tag,
  Layers,
  DollarSign,
  Image,
  Globe,
  ShoppingBag,
  Upload,
  Shield,
  AlertTriangle,
  CheckCircle2,
  X,
} from 'lucide-react';
import type { CatalogSetting, PublicStaffUser } from '../../../shared/types.ts';
import { apiRequest } from '../lib/api.ts';

interface CatalogSettingsSectionProps {
  staffUser: PublicStaffUser;
  canManage: boolean;
  onReload: () => Promise<void>;
  onNotify: (msg: { type: 'ok' | 'err'; text: string }) => void;
}

const SECTIONS = [
  { id: 'general', label: 'Général', icon: Settings },
  { id: 'products', label: 'Produits', icon: Package },
  { id: 'categories', label: 'Catégories', icon: Tag },
  { id: 'brands', label: 'Marques & Gammes', icon: Layers },
  { id: 'pricing', label: 'Prix & Stock', icon: DollarSign },
  { id: 'media', label: 'Médias', icon: Image },
  { id: 'seo', label: 'SEO & Front-office', icon: Globe },
  { id: 'channels', label: 'Canaux', icon: ShoppingBag },
  { id: 'import', label: 'Import / Export', icon: Upload },
  { id: 'workflow', label: 'Workflow & Sécurité', icon: Shield },
];

export function CatalogSettingsSection({ staffUser, canManage, onReload, onNotify }: CatalogSettingsSectionProps) {
  const [activeSection, setActiveSection] = useState('general');
  const [query, setQuery] = useState('');
  const [settings, setSettings] = useState<CatalogSetting[]>([]);
  const [loading, setLoading] = useState(false);
  const [dirty, setDirty] = useState<Set<string>>(new Set());

  React.useEffect(() => {
    loadSettings();
  }, []);

  async function loadSettings() {
    setLoading(true);
    try {
      const res = await apiRequest<{ settings: CatalogSetting[] }>('/catalog/settings');
      setSettings(res.settings);
      setDirty(new Set());
    } catch (err) {
      onNotify({ type: 'err', text: err instanceof Error ? err.message : 'Erreur chargement paramètres.' });
    } finally {
      setLoading(false);
    }
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return settings.filter((s) => {
      if (s.section !== activeSection) return false;
      if (q && !`${s.key} ${s.value}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [settings, activeSection, query]);

  async function updateSetting(key: string, value: unknown) {
    try {
      await apiRequest(`/catalog/settings/${key}`, {
        method: 'PATCH',
        body: JSON.stringify({ value }),
      });
      setSettings((prev) => prev.map((s) => s.key === key ? { ...s, value, source: 'TENANT' } : s));
      setDirty((prev) => new Set([...prev, key]));
    } catch (err) {
      onNotify({ type: 'err', text: err instanceof Error ? err.message : 'Erreur mise à jour.' });
    }
  }

  async function resetSetting(key: string) {
    try {
      await apiRequest(`/catalog/settings/${key}/reset`, { method: 'POST' });
      await loadSettings();
      onNotify({ type: 'ok', text: 'Paramètre réinitialisé.' });
    } catch (err) {
      onNotify({ type: 'err', text: err instanceof Error ? err.message : 'Erreur reset.' });
    }
  }

  function renderInput(setting: CatalogSetting) {
    if (setting.locked) {
      return <div className="flex items-center gap-2 text-xs text-slate-400"><Shield className="h-3 w-3" /> Verrouillé par le système</div>;
    }
    if (!setting.overridable) {
      return <div className="text-xs text-slate-400">Non surchargeable</div>;
    }
    switch (setting.valueType) {
      case 'BOOLEAN':
        return (
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={Boolean(setting.value)}
              onChange={(e) => updateSetting(setting.key, e.target.checked)}
              disabled={!canManage}
              className="rounded border-[#E2E8F0] bg-white text-[#3B66F5] focus:ring-[#3B6AF7]"
            />
            <span className="text-xs text-slate-600">{setting.value ? 'Activé' : 'Désactivé'}</span>
          </label>
        );
      case 'NUMBER':
        return (
          <input
            type="number"
            value={Number(setting.value) || 0}
            onChange={(e) => updateSetting(setting.key, Number(e.target.value))}
            disabled={!canManage}
            className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs focus:border-[#3B66F5] focus:outline-none"
          />
        );
      default:
        return (
          <input
            type="text"
            value={String(setting.value ?? '')}
            onChange={(e) => updateSetting(setting.key, e.target.value)}
            disabled={!canManage}
            className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs focus:border-[#3B66F5] focus:outline-none"
          />
        );
    }
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0A2540]">Paramètres Catalogue</h1>
          <p className="text-sm text-slate-600">Configurez les règles globales de votre catalogue.</p>
        </div>
        {dirty.size > 0 && (
          <div className="flex items-center gap-2 rounded-xl bg-yellow-50 border border-yellow-200 px-3 py-1.5">
            <AlertTriangle className="h-3.5 w-3.5 text-yellow-600" />
            <span className="text-xs font-semibold text-yellow-700">{dirty.size} modification(s) non enregistrée(s)</span>
          </div>
        )}
      </div>

      {/* Section tabs */}
      <div className="flex flex-wrap gap-2">
        {SECTIONS.map((s) => {
          const Icon = s.icon;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setActiveSection(s.id)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all ${
                activeSection === s.id
                  ? 'bg-[#3B66F5] text-white shadow-md'
                  : 'bg-white border border-[#E2E8F0] text-slate-600 hover:border-[#3B66F5]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {s.label}
            </button>
          );
        })}
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-slate-400" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Rechercher un paramètre..."
          className="w-full rounded-full border border-[#E2E8F0] bg-white py-1.5 pl-9 pr-3 text-xs text-slate-600 focus:border-[#3B66F5] focus:outline-none"
        />
      </div>

      {/* Settings list */}
      <div className="space-y-3">
        {filtered.map((setting) => (
          <div key={setting.key} className="tb-dash-card p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-[#0A2540]">{setting.key}</p>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold ${setting.source === 'SYSTEM' ? 'bg-gray-100 text-gray-600' : 'bg-blue-50 text-blue-700'}`}>
                    {setting.source}
                  </span>
                  {setting.sensitive && (
                    <span className="rounded-full bg-red-50 px-1.5 py-0.5 text-[9px] font-bold text-red-700">Sensible</span>
                  )}
                  {setting.locked && (
                    <span className="rounded-full bg-gray-100 px-1.5 py-0.5 text-[9px] font-bold text-gray-500">Verrouillé</span>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {canManage && !setting.locked && setting.overridable && (
                  <button
                    type="button"
                    onClick={() => resetSetting(setting.key)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-gray-50 hover:text-gray-600"
                    title="Réinitialiser"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
            <div className="max-w-md">
              {renderInput(setting)}
            </div>
            <p className="text-[10px] text-slate-400">Défaut : {String(setting.defaultValue)}</p>
          </div>
        ))}
        {filtered.length === 0 && (
          <div className="tb-dash-card p-8 text-center text-xs text-slate-400">
            Aucun paramètre dans cette section.
          </div>
        )}
      </div>
    </div>
  );
}