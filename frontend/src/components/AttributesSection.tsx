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
  EyeOff,
  Layers,
  Tag,
  Type,
  Hash,
  ToggleLeft,
  List,
  Palette,
  Calendar,
  Link,
  FileText,
  Image,
  Package,
  CheckCircle2,
  AlertCircle,
  Info,
  ChevronDown,
} from 'lucide-react';
import type { AttributeDefinition, Category, Product, PublicStaffUser } from '../../../shared/types.ts';
import { apiRequest } from '../lib/api.ts';

interface AttributesSectionProps {
  staffUser: PublicStaffUser;
  categories: Category[];
  products: Product[];
  canManage: boolean;
  onReload: () => Promise<void>;
  onNotify: (msg: { type: 'ok' | 'err'; text: string }) => void;
}

const ATTR_TYPES = [
  { value: 'text', label: 'Texte court', icon: Type, color: 'bg-blue-50 text-blue-700' },
  { value: 'textarea', label: 'Texte long', icon: FileText, color: 'bg-blue-50 text-blue-700' },
  { value: 'number', label: 'Nombre', icon: Hash, color: 'bg-green-50 text-green-700' },
  { value: 'select', label: 'Liste simple', icon: List, color: 'bg-purple-50 text-purple-700' },
  { value: 'multiselect', label: 'Liste multiple', icon: List, color: 'bg-purple-50 text-purple-700' },
  { value: 'boolean', label: 'Oui / Non', icon: ToggleLeft, color: 'bg-gray-50 text-gray-700' },
  { value: 'color', label: 'Couleur', icon: Palette, color: 'bg-pink-50 text-pink-700' },
  { value: 'date', label: 'Date', icon: Calendar, color: 'bg-orange-50 text-orange-700' },
  { value: 'url', label: 'URL', icon: Link, color: 'bg-cyan-50 text-cyan-700' },
  { value: 'file', label: 'Fichier', icon: FileText, color: 'bg-gray-50 text-gray-700' },
  { value: 'image', label: 'Image', icon: Image, color: 'bg-pink-50 text-pink-700' },
];

export function AttributesSection({ staffUser, categories, products, canManage, onReload, onNotify }: AttributesSectionProps) {
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [showCreate, setShowCreate] = useState(false);

  // Create form state
  const [newKey, setNewKey] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [newFieldType, setNewFieldType] = useState<string>('text');
  const [newValues, setNewValues] = useState('');
  const [newUnit, setNewUnit] = useState('');
  const [newRequired, setNewRequired] = useState(false);
  const [newFilterable, setNewFilterable] = useState(false);
  const [newComparable, setNewComparable] = useState(false);
  const [newVariantAxis, setNewVariantAxis] = useState(false);
  const [newCategoryId, setNewCategoryId] = useState(categories[0]?.id || '');

  // Collect all unique attributes from all categories
  const allAttributes = useMemo(() => {
    const seen = new Map<string, AttributeDefinition & { categories: string[] }>();
    for (const cat of categories) {
      for (const attr of cat.attributes ?? []) {
        if (!seen.has(attr.key)) {
          seen.set(attr.key, { ...attr, categories: [cat.name] });
        } else {
          const existing = seen.get(attr.key)!;
          if (!existing.categories.includes(cat.name)) {
            existing.categories.push(cat.name);
          }
        }
      }
    }
    return Array.from(seen.values());
  }, [categories]);

  // Usage count per attribute key
  const usageCount = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of products) {
      for (const key of Object.keys(p.attributes ?? {})) {
        map.set(key, (map.get(key) ?? 0) + 1);
      }
    }
    return map;
  }, [products]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allAttributes.filter((a) => {
      if (typeFilter !== 'all' && (a.fieldType ?? 'text') !== typeFilter) return false;
      if (q && !`${a.label} ${a.key}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [allAttributes, query, typeFilter]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!newCategoryId) {
      onNotify({ type: 'err', text: 'Sélectionnez une catégorie.' });
      return;
    }
    try {
      const values = newValues.split(',').map((v) => v.trim()).filter(Boolean);
      await apiRequest('/attributes', {
        method: 'POST',
        body: JSON.stringify({
          categoryId: newCategoryId,
          attribute: {
            key: newKey.trim(),
            label: newLabel.trim(),
            fieldType: newFieldType as AttributeDefinition['fieldType'],
            values,
            filterable: newFilterable,
            unit: newUnit || undefined,
            required: newRequired,
            order: allAttributes.length + 1,
            storeVisible: true,
            variantAxis: newVariantAxis,
            comparable: newComparable,
          },
        }),
      });
      setNewKey('');
      setNewLabel('');
      setNewValues('');
      setNewUnit('');
      setNewRequired(false);
      setNewFilterable(false);
      setNewComparable(false);
      setNewVariantAxis(false);
      setShowCreate(false);
      await onReload();
      onNotify({ type: 'ok', text: 'Attribut créé avec succès.' });
    } catch (err) {
      onNotify({ type: 'err', text: err instanceof Error ? err.message : 'Erreur création attribut.' });
    }
  }

  async function handleDelete(key: string) {
    // Find which category has this attribute
    for (const cat of categories) {
      if (cat.attributes?.some((a) => a.key === key)) {
        try {
          await apiRequest(`/attributes/${cat.id}/${key}`, { method: 'DELETE' });
          await onReload();
          onNotify({ type: 'ok', text: `Attribut "${key}" supprimé.` });
        } catch (err) {
          onNotify({ type: 'err', text: err instanceof Error ? err.message : 'Suppression refusée.' });
        }
        return;
      }
    }
  }

  const typeIcon = (fieldType?: string) => {
    const t = ATTR_TYPES.find((a) => a.value === (fieldType ?? 'text'));
    return t?.icon ?? Type;
  };

  const typeColor = (fieldType?: string) => {
    const t = ATTR_TYPES.find((a) => a.value === (fieldType ?? 'text'));
    return t?.color ?? 'bg-gray-50 text-gray-700';
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0A2540]">
            Attributs <span className="text-[#3B66F5]">({allAttributes.length})</span>
          </h1>
          <p className="text-sm text-slate-600">
            Définissez les caractéristiques dynamiques utilisées par les catégories et les produits.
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
              Ajouter un attribut
            </button>
          )}
        </div>
      </div>

      {/* Stats cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="tb-dash-card p-4">
          <p className="text-[10px] font-bold text-slate-400 uppercase">Total</p>
          <p className="font-display text-xl font-bold text-[#0A2540] mt-1">{allAttributes.length}</p>
        </div>
        <div className="tb-dash-card p-4">
          <p className="text-[10px] font-bold text-slate-400 uppercase">Actifs</p>
          <p className="font-display text-xl font-bold text-[#16A34A] mt-1">
            {allAttributes.filter((a) => a.required !== false).length}
          </p>
        </div>
        <div className="tb-dash-card p-4">
          <p className="text-[10px] font-bold text-slate-400 uppercase">Utilisés</p>
          <p className="font-display text-xl font-bold text-[#3B66F5] mt-1">
            {allAttributes.filter((a) => (usageCount.get(a.key) ?? 0) > 0).length}
          </p>
        </div>
        <div className="tb-dash-card p-4">
          <p className="text-[10px] font-bold text-slate-400 uppercase">Variantes</p>
          <p className="font-display text-xl font-bold text-[#8B5CF6] mt-1">
            {allAttributes.filter((a) => a.variantAxis).length}
          </p>
        </div>
      </div>

      {/* Create form */}
      {showCreate && canManage && (
        <form onSubmit={handleCreate} className="tb-dash-card border-[#DBEAFE] p-5 space-y-4">
          <h2 className="text-sm font-bold text-[#0A2540]">Ajouter un attribut</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Nom *</label>
              <input
                type="text"
                required
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                placeholder="Ex: Mémoire RAM"
                className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs focus:border-[#3B66F5] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Code *</label>
              <input
                type="text"
                required
                value={newKey}
                onChange={(e) => setNewKey(e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '_'))}
                placeholder="Ex: RAM"
                className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-mono uppercase focus:border-[#3B66F5] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Type</label>
              <select
                value={newFieldType}
                onChange={(e) => setNewFieldType(e.target.value)}
                className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs focus:border-[#3B66F5] focus:outline-none"
              >
                {ATTR_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Catégorie</label>
              <select
                value={newCategoryId}
                onChange={(e) => setNewCategoryId(e.target.value)}
                className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs focus:border-[#3B66F5] focus:outline-none"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Unité</label>
              <input
                type="text"
                value={newUnit}
                onChange={(e) => setNewUnit(e.target.value)}
                placeholder="Ex: Go, kg, cm..."
                className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs focus:border-[#3B66F5] focus:outline-none"
              />
            </div>
            {(newFieldType === 'select' || newFieldType === 'multiselect' || newFieldType === 'color') && (
              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                  Valeurs (séparées par virgule)
                </label>
                <input
                  type="text"
                  value={newValues}
                  onChange={(e) => setNewValues(e.target.value)}
                  placeholder="Ex: 8 Go, 16 Go, 32 Go"
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs focus:border-[#3B66F5] focus:outline-none"
                />
              </div>
            )}
          </div>
          <div className="flex flex-wrap gap-4 pt-2">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input type="checkbox" checked={newRequired} onChange={(e) => setNewRequired(e.target.checked)} className="rounded border-[#E2E8F0] bg-white text-[#3B66F5] focus:ring-[#3B6AF7]" />
              <span className="text-xs font-semibold text-slate-600">Obligatoire</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input type="checkbox" checked={newFilterable} onChange={(e) => setNewFilterable(e.target.checked)} className="rounded border-[#E2E8F0] bg-white text-[#3B66F5] focus:ring-[#3B6AF7]" />
              <span className="text-xs font-semibold text-slate-600">Filtrable</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input type="checkbox" checked={newComparable} onChange={(e) => setNewComparable(e.target.checked)} className="rounded border-[#E2E8F0] bg-white text-[#3B66F5] focus:ring-[#3B6AF7]" />
              <span className="text-xs font-semibold text-slate-600">Comparable</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input type="checkbox" checked={newVariantAxis} onChange={(e) => setNewVariantAxis(e.target.checked)} className="rounded border-[#E2E8F0] bg-white text-[#3B66F5] focus:ring-[#3B6AF7]" />
              <span className="text-xs font-semibold text-slate-600">Axe de variante</span>
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowCreate(false)} className="rounded-xl border border-[#E2E8F0] px-4 py-2 text-xs font-semibold text-slate-600">
              Annuler
            </button>
            <button type="submit" className="rounded-xl bg-[#3B66F5] px-4 py-2 text-xs font-semibold text-white">
              Enregistrer
            </button>
          </div>
        </form>
      )}

      {/* Filters */}
      <div className="tb-dash-card flex flex-wrap items-center gap-3 p-4">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher un attribut..."
            className="w-full rounded-xl border border-[#E2E8F0] bg-white py-1.5 pl-9 pr-3 text-xs text-slate-600 focus:border-[#3B66F5] focus:outline-none"
          />
        </div>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs text-slate-600"
        >
          <option value="all">Tous les types</option>
          {ATTR_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="tb-dash-card overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#E2E8F0] bg-[#F9FAFB] text-slate-500">
            <tr>
              <th className="px-4 py-3 font-bold">Nom</th>
              <th className="px-4 py-3 font-bold">Code</th>
              <th className="px-4 py-3 font-bold">Type</th>
              <th className="px-4 py-3 font-bold">Catégories</th>
              <th className="px-4 py-3 font-bold text-right">Produits</th>
              <th className="px-4 py-3 font-bold">Filtres</th>
              <th className="px-4 py-3 font-bold text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {filtered.map((attr) => {
              const Icon = typeIcon(attr.fieldType);
              const count = usageCount.get(attr.key) ?? 0;
              return (
                <tr key={attr.key} className="hover:bg-[#F9FAFB] transition-colors">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${typeColor(attr.fieldType)}`}>
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      <span className="font-semibold text-[#0A2540]">{attr.label}</span>
                    </div>
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[10px] text-slate-500">{attr.key}</td>
                  <td className="px-4 py-2.5">
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${typeColor(attr.fieldType)}`}>
                      {ATTR_TYPES.find((t) => t.value === (attr.fieldType ?? 'text'))?.label ?? attr.fieldType}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-slate-600">
                    {attr.categories.slice(0, 2).join(', ')}
                    {attr.categories.length > 2 && ` +${attr.categories.length - 2}`}
                  </td>
                  <td className="px-4 py-2.5 text-right font-bold tabular-nums text-[#0A2540]">
                    {count}
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="flex gap-1">
                      {attr.filterable && <span className="rounded-full bg-blue-50 px-1.5 py-0.5 text-[9px] font-bold text-blue-700">Filtre</span>}
                      {attr.variantAxis && <span className="rounded-full bg-purple-50 px-1.5 py-0.5 text-[9px] font-bold text-purple-700">Variante</span>}
                      {attr.required && <span className="rounded-full bg-red-50 px-1.5 py-0.5 text-[9px] font-bold text-red-700">Requis</span>}
                    </div>
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="flex items-center justify-end gap-1">
                      <button type="button" onClick={() => handleDelete(attr.key)} disabled={!canManage} className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30 transition-colors">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-xs text-slate-400">
                  Aucun attribut trouvé. Créez votre premier attribut pour construire un catalogue dynamique.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}