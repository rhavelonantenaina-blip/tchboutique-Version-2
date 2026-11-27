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
  Copy,
  Eye,
  RefreshCw,
  ArrowRight,
  ArrowRightLeft,
  Scale,
  Ruler,
  HardDrive,
  Wifi,
  Zap,
  Clock,
  Thermometer,
  Package,
  CheckCircle2,
  AlertCircle,
  Info,
  ChevronDown,
} from 'lucide-react';
import type { PublicStaffUser } from '../../../shared/types.ts';
import { apiRequest } from '../lib/api.ts';

interface UnitsSectionProps {
  staffUser: PublicStaffUser;
  canManage: boolean;
  onReload: () => Promise<void>;
  onNotify: (msg: { type: 'ok' | 'err'; text: string }) => void;
}

const FAMILY_ICONS: Record<string, React.ElementType> = {
  WEIGHT: Scale,
  LENGTH: Ruler,
  VOLUME: Package,
  DIGITAL_STORAGE: HardDrive,
  BANDWIDTH: Wifi,
  POWER: Zap,
  DURATION: Clock,
  TEMPERATURE: Thermometer,
  OTHER: Package,
};

const FAMILY_LABELS: Record<string, string> = {
  WEIGHT: 'Poids',
  LENGTH: 'Longueur',
  VOLUME: 'Volume',
  DIGITAL_STORAGE: 'Stockage numérique',
  BANDWIDTH: 'Débit',
  POWER: 'Puissance',
  DURATION: 'Durée',
  TEMPERATURE: 'Température',
  OTHER: 'Autre',
};

export function UnitsSection({ staffUser, canManage, onReload, onNotify }: UnitsSectionProps) {
  const [query, setQuery] = useState('');
  const [familyFilter, setFamilyFilter] = useState<string>('all');
  const [showCreate, setShowCreate] = useState(false);
  const [showFamilies, setShowFamilies] = useState(false);
  const [showConverter, setShowConverter] = useState(false);

  // Create form
  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newSymbol, setNewSymbol] = useState('');
  const [newFamily, setNewFamily] = useState('WEIGHT');
  const [newFactor, setNewFactor] = useState('1');
  const [newIsReference, setNewIsReference] = useState(false);

  // Converter
  const [convValue, setConvValue] = useState('1');
  const [convFrom, setConvFrom] = useState('KG');
  const [convTo, setConvTo] = useState('G');
  const [convResult, setConvResult] = useState<string | null>(null);

  // Data
  const [units, setUnits] = useState<Array<{ code: string; name: string; symbol: string; family: string; factor: number; isReference: boolean }>>([]);
  const [families, setFamilies] = useState<Array<{ code: string; name: string; referenceUnit: string }>>([]);
  const [loading, setLoading] = useState(false);

  React.useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    setLoading(true);
    try {
      const [uRes, fRes] = await Promise.all([
        apiRequest<{ units: typeof units }>('/units'),
        apiRequest<{ families: typeof families }>('/unit-families'),
      ]);
      setUnits(uRes.units);
      setFamilies(fRes.families);
    } catch (err) {
      onNotify({ type: 'err', text: err instanceof Error ? err.message : 'Erreur chargement unités.' });
    } finally {
      setLoading(false);
    }
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return units.filter((u) => {
      if (familyFilter !== 'all' && u.family !== familyFilter) return false;
      if (q && !`${u.name} ${u.code} ${u.symbol}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [units, query, familyFilter]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/units', {
        method: 'POST',
        body: JSON.stringify({
          code: newCode,
          name: newName,
          symbol: newSymbol,
          family: newFamily,
          factor: Number(newFactor),
          isReference: newIsReference,
        }),
      });
      setNewCode('');
      setNewName('');
      setNewSymbol('');
      setNewFactor('1');
      setNewIsReference(false);
      setShowCreate(false);
      await loadData();
      onNotify({ type: 'ok', text: 'Unité créée.' });
    } catch (err) {
      onNotify({ type: 'err', text: err instanceof Error ? err.message : 'Erreur création.' });
    }
  }

  async function handleConvert() {
    try {
      const res = await apiRequest<{ targetValue: number; targetUnit: string }>('/units/convert', {
        method: 'POST',
        body: JSON.stringify({ value: Number(convValue), fromUnit: convFrom, toUnit: convTo }),
      });
      setConvResult(`${res.targetValue} ${res.targetUnit}`);
    } catch (err) {
      setConvResult(`Erreur: ${err instanceof Error ? err.message : 'Conversion impossible'}`);
    }
  }

  const familyIcon = (family: string) => {
    const Icon = FAMILY_ICONS[family] ?? Package;
    return <Icon className="h-3.5 w-3.5" />;
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0A2540]">
            Unités de mesure <span className="text-[#3B66F5]">({units.length})</span>
          </h1>
          <p className="text-sm text-slate-600">
            Gérez les unités utilisées dans les produits et attributs.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {canManage && (
            <button
              type="button"
              onClick={() => setShowCreate((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#3B66F5] px-4 py-2 text-xs font-semibold text-white shadow-md hover:bg-[#2563EB] transition-all"
            >
              <Plus className="h-3.5 w-3.5" />
              Ajouter une unité
            </button>
          )}
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowFamilies((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-600 hover:border-[#3B66F5] transition-colors"
          >
            <Package className="h-3.5 w-3.5" />
            Familles
          </button>
          <button
            type="button"
            onClick={() => setShowConverter((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-600 hover:border-[#3B66F5] transition-colors"
          >
            <ArrowRightLeft className="h-3.5 w-3.5" />
            Convertisseur
          </button>
        </div>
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
            value={familyFilter}
            onChange={(e) => setFamilyFilter(e.target.value)}
            className="rounded-full border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs text-slate-600"
          >
            <option value="all">Toutes les familles</option>
            {families.map((f) => (
              <option key={f.code} value={f.code}>
                {f.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Create form */}
      {showCreate && canManage && (
        <form onSubmit={handleCreate} className="tb-dash-card border-[#DBEAFE] p-5 space-y-4">
          <h2 className="text-sm font-bold text-[#0A2540]">Ajouter une unité</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Nom *</label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Ex: Kilogramme"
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
                placeholder="Ex: KG"
                className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-mono uppercase focus:border-[#3B66F5] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Symbole *</label>
              <input
                type="text"
                required
                value={newSymbol}
                onChange={(e) => setNewSymbol(e.target.value)}
                placeholder="Ex: kg"
                className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs focus:border-[#3B66F5] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Famille *</label>
              <select
                value={newFamily}
                onChange={(e) => setNewFamily(e.target.value)}
                className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs focus:border-[#3B66F5] focus:outline-none"
              >
                {families.map((f) => (
                  <option key={f.code} value={f.code}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Facteur</label>
              <input
                type="number"
                value={newFactor}
                onChange={(e) => setNewFactor(e.target.value)}
                min="0"
                step="0.001"
                className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs focus:border-[#3B66F5] focus:outline-none"
              />
            </div>
            <label className="flex items-center gap-2 cursor-pointer select-none pt-6">
              <input
                type="checkbox"
                checked={newIsReference}
                onChange={(e) => setNewIsReference(e.target.checked)}
                className="rounded border-[#E2E8F0] bg-white text-[#3B66F5] focus:ring-[#3B6AF7]"
              />
              <span className="text-xs font-semibold text-slate-600">Unité de référence</span>
            </label>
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

      {/* Families panel */}
      {showFamilies && (
        <div className="tb-dash-card p-5">
          <h2 className="text-sm font-bold text-[#0A2540] mb-3">Familles d'unités</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {families.map((f) => (
              <div key={f.code} className="rounded-xl border border-[#E2E8F0] p-3">
                <div className="flex items-center gap-2 mb-1">
                  {familyIcon(f.code)}
                  <span className="font-bold text-xs text-[#0A2540]">{f.name}</span>
                </div>
                <p className="text-[10px] text-slate-500">Réf: {f.referenceUnit || '—'}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Converter panel */}
      {showConverter && (
        <div className="tb-dash-card p-5">
          <h2 className="text-sm font-bold text-[#0A2540] mb-3">Convertisseur</h2>
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Valeur</label>
              <input
                type="number"
                value={convValue}
                onChange={(e) => setConvValue(e.target.value)}
                className="w-24 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs focus:border-[#3B66F5] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">De</label>
              <select value={convFrom} onChange={(e) => setConvFrom(e.target.value)} className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs">
                {units.map((u) => <option key={u.code} value={u.code}>{u.symbol} ({u.code})</option>)}
              </select>
            </div>
            <ArrowRight className="h-4 w-4 text-slate-400 mt-6" />
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Vers</label>
              <select value={convTo} onChange={(e) => setConvTo(e.target.value)} className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs">
                {units.map((u) => <option key={u.code} value={u.code}>{u.symbol} ({u.code})</option>)}
              </select>
            </div>
            <button type="button" onClick={handleConvert} className="rounded-xl bg-[#3B66F5] px-4 py-2 text-xs font-semibold text-white">
              Convertir
            </button>
          </div>
          {convResult && (
            <div className="mt-3 rounded-xl bg-[#EFF6FF] p-3 text-sm font-bold text-[#0A2540]">
              Résultat: {convResult}
            </div>
          )}
        </div>
      )}

      {/* Table */}
      <div className="tb-dash-card overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#E2E8F0] bg-[#F9FAFB] text-slate-500">
            <tr>
              <th className="px-4 py-3 font-bold">Nom</th>
              <th className="px-4 py-3 font-bold">Code</th>
              <th className="px-4 py-3 font-bold">Symbole</th>
              <th className="px-4 py-3 font-bold">Famille</th>
              <th className="px-4 py-3 font-bold">Référence</th>
              <th className="px-4 py-3 font-bold text-right">Facteur</th>
              <th className="px-4 py-3 font-bold text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {filtered.map((u) => (
              <tr key={u.code} className="hover:bg-[#F9FAFB] transition-colors">
                <td className="px-4 py-3 font-semibold text-[#0A2540]">{u.name}</td>
                <td className="px-4 py-3 font-mono text-[10px] text-slate-500">{u.code}</td>
                <td className="px-4 py-3 font-bold text-[#3B66F5]">{u.symbol}</td>
                <td className="px-4 py-3">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[10px] font-semibold text-slate-600">
                    {familyIcon(u.family)}
                    {FAMILY_LABELS[u.family] ?? u.family}
                  </span>
                </td>
                <td className="px-4 py-3">
                  {u.isReference ? (
                    <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700">Référence</span>
                  ) : (
                    <span className="text-slate-400">—</span>
                  )}
                </td>
                <td className="px-4 py-3 text-right font-mono tabular-nums">{u.factor}</td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-end gap-1">
                    {canManage && (
                      <button type="button" className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors" title="Supprimer">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-xs text-slate-400">
                  Aucune unité trouvée. Créez votre première unité.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}