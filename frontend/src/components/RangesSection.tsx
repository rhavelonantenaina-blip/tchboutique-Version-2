import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  LayoutGrid,
  List,
  ChevronRight,
  ArrowLeft,
  Star,
  X,
  CheckCircle2,
  Eye,
  Package,
  Tag,
  Globe,
} from 'lucide-react';
import type { BrandRange, Brand, Product, Category, PublicStaffUser } from '../../../shared/types.ts';
import { apiRequest } from '../lib/api.ts';

interface RangesSectionProps {
  staffUser: PublicStaffUser;
  brands: Brand[];
  products: Product[];
  categories: Category[];
  canManage: boolean;
  onReload: () => Promise<void>;
  onNotify: (msg: { type: 'ok' | 'err'; text: string }) => void;
}

const STEPS = [
  { id: 1, label: 'Informations', short: 'Info' },
  { id: 2, label: 'Marque', short: 'Marque' },
  { id: 3, label: 'Catégories', short: 'Catég.' },
  { id: 4, label: 'Médias', short: 'Médias' },
  { id: 5, label: 'SEO & visibilité', short: 'SEO' },
  { id: 6, label: 'Résumé', short: 'Résumé' },
];

const TYPE_LABELS: Record<string, string> = {
  RANGE: 'Gamme',
  COLLECTION: 'Collection',
  SERIES: 'Série',
  FAMILY: 'Famille',
};

export function RangesSection({ staffUser, brands, products, categories, canManage, onReload, onNotify }: RangesSectionProps) {
  const [query, setQuery] = useState('');
  const [brandFilter, setBrandFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [showCreate, setShowCreate] = useState(false);
  const [currentStep, setCurrentStep] = useState(1);
  const [ranges, setRanges] = useState<BrandRange[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedRange, setSelectedRange] = useState<BrandRange | null>(null);

  // Form state
  const [newName, setNewName] = useState('');
  const [newCode, setNewCode] = useState('');
  const [newSlug, setNewSlug] = useState('');
  const [newType, setNewType] = useState<'RANGE' | 'COLLECTION' | 'SERIES' | 'FAMILY'>('RANGE');
  const [newBrandId, setNewBrandId] = useState(brands[0]?.id || '');
  const [newShortDesc, setNewShortDesc] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newLogo, setNewLogo] = useState('');
  const [newBanner, setNewBanner] = useState('');
  const [newColorPrimary, setNewColorPrimary] = useState('#3B66F5');
  const [newColorSecondary, setNewColorSecondary] = useState('#8B5CF6');
  const [newFeatured, setNewFeatured] = useState(false);
  const [newVisible, setNewVisible] = useState(true);
  const [newShowInFilters, setNewShowInFilters] = useState(true);
  const [newPublicPage, setNewPublicPage] = useState(true);
  const [newMetaTitle, setNewMetaTitle] = useState('');
  const [newMetaDesc, setNewMetaDesc] = useState('');
  const [newSortOrder, setNewSortOrder] = useState('0');
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);

  React.useEffect(() => {
    loadRanges();
  }, []);

  async function loadRanges() {
    setLoading(true);
    try {
      const res = await apiRequest<{ ranges: BrandRange[] }>('/ranges');
      setRanges(res.ranges);
    } catch (err) {
      onNotify({ type: 'err', text: err instanceof Error ? err.message : 'Erreur chargement gammes.' });
    } finally {
      setLoading(false);
    }
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ranges.filter((r) => {
      if (brandFilter !== 'all' && r.brandId !== brandFilter) return false;
      if (typeFilter !== 'all' && r.type !== typeFilter) return false;
      if (q && !`${r.name} ${r.code}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [ranges, query, brandFilter, typeFilter]);

  const brandName = (brandId: string) => brands.find((b) => b.id === brandId)?.name ?? '—';
  const productCount = (range: BrandRange) => products.filter((p) => (p as any).rangeId === range.id).length;

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    try {
      const slug = newSlug || undefined;
      await apiRequest('/ranges', {
        method: 'POST',
        body: JSON.stringify({
          brandId: newBrandId,
          name: newName,
          code: newCode,
          slug,
          type: newType,
          shortDescription: newShortDesc || undefined,
          description: newDesc || undefined,
          logoUrl: newLogo || undefined,
          bannerUrl: newBanner || undefined,
          colorPrimary: newColorPrimary,
          colorSecondary: newColorSecondary,
          featured: newFeatured,
          visiblePublic: newVisible,
          showInFilters: newShowInFilters,
          publicPageEnabled: newPublicPage,
          metaTitle: newMetaTitle || undefined,
          metaDescription: newMetaDesc || undefined,
          sortOrder: Number(newSortOrder),
        }),
      });
      resetForm();
      setShowCreate(false);
      await loadRanges();
      onNotify({ type: 'ok', text: 'Gamme créée.' });
    } catch (err) {
      onNotify({ type: 'err', text: err instanceof Error ? err.message : 'Erreur création.' });
    }
  }

  function resetForm() {
    setNewName(''); setNewCode(''); setNewSlug(''); setNewType('RANGE');
    setNewBrandId(brands[0]?.id || ''); setNewShortDesc(''); setNewDesc('');
    setNewLogo(''); setNewBanner(''); setNewColorPrimary('#3B66F5'); setNewColorSecondary('#8B5CF6');
    setNewFeatured(false); setNewVisible(true); setNewShowInFilters(true); setNewPublicPage(true);
    setNewMetaTitle(''); setNewMetaDesc(''); setNewSortOrder('0');
    setSelectedCategories([]); setCurrentStep(1); setSelectedRange(null);
  }

  async function toggleStatus(range: BrandRange) {
    try {
      await apiRequest(`/ranges/${range.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: range.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' }),
      });
      await loadRanges();
      onNotify({ type: 'ok', text: `Gamme ${range.status === 'ACTIVE' ? 'désactivée' : 'activée'}.` });
    } catch (err) {
      onNotify({ type: 'err', text: err instanceof Error ? err.message : 'Erreur statut.' });
    }
  }

  function nextStep() { setCurrentStep((s) => Math.min(6, s + 1)); }
  function prevStep() { setCurrentStep((s) => Math.max(1, s - 1)); }

  const statusBadge = (status: string) => {
    const colors: Record<string, string> = {
      ACTIVE: 'bg-[#D1FAE5] text-[#166534]',
      INACTIVE: 'bg-[#F3F4F6] text-[#4B5563]',
      ARCHIVED: 'bg-[#FEF3C7] text-[#92400E]',
    };
    return <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${colors[status] ?? 'bg-gray-100 text-gray-600'}`}>{status}</span>;
  };

  const typeBadge = (type: string) => (
    <span className="rounded-full bg-[#EFF6FF] px-2 py-0.5 text-[10px] font-bold text-[#2563EB]">{TYPE_LABELS[type] ?? type}</span>
  );

  // Detail view
  if (selectedRange) {
    return (
      <div className="space-y-5">
        <button type="button" onClick={() => setSelectedRange(null)} className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3B66F5]">
          <ArrowLeft className="h-3.5 w-3.5" /> Retour
        </button>
        <div className="tb-dash-card p-6">
          <div className="flex items-center gap-4 mb-6">
            {selectedRange.logoUrl ? (
              <img src={selectedRange.logoUrl} alt={selectedRange.name} className="h-16 w-16 rounded-xl object-cover" />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-[#0A2540] text-white font-bold text-lg">{selectedRange.name.substring(0, 2).toUpperCase()}</div>
            )}
            <div>
              <h2 className="font-display text-xl font-bold text-[#0A2540]">{selectedRange.name}</h2>
              <p className="text-xs text-slate-500">{brandName(selectedRange.brandId)} · {selectedRange.code}</p>
            </div>
            {statusBadge(selectedRange.status)}
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl bg-[#F8FAFC] p-3"><p className="text-[10px] font-bold text-slate-400 uppercase">Produits</p><p className="font-display text-lg font-bold text-[#0A2540]">{productCount(selectedRange)}</p></div>
            <div className="rounded-xl bg-[#F8FAFC] p-3"><p className="text-[10px] font-bold text-slate-400 uppercase">Type</p><div className="mt-1">{typeBadge(selectedRange.type)}</div></div>
            <div className="rounded-xl bg-[#F8FAFC] p-3"><p className="text-[10px] font-bold text-slate-400 uppercase">Visibilité</p><p className="font-display text-lg font-bold text-[#0A2540]">{selectedRange.visiblePublic ? 'Oui' : 'Non'}</p></div>
            <div className="rounded-xl bg-[#F8FAFC] p-3"><p className="text-[10px] font-bold text-slate-400 uppercase">Ordre</p><p className="font-display text-lg font-bold text-[#0A2540]">{selectedRange.sortOrder}</p></div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0A2540]">Gammes & Collections <span className="text-[#3B66F5]">({ranges.length})</span></h1>
          <p className="text-sm text-slate-600">Organisez les produits à l'intérieur de chaque marque.</p>
        </div>
        {canManage && (
          <button type="button" onClick={() => { setShowCreate((v) => !v); setCurrentStep(1); }} className="inline-flex items-center gap-1.5 rounded-full bg-[#3B66F5] px-4 py-2 text-xs font-semibold text-white shadow-md hover:bg-[#2563EB]">
            <Plus className="h-3.5 w-3.5" /> Ajouter une gamme
          </button>
        )}
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2 left-3 h-3.5 w-3.5 text-slate-400" />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher..." className="w-48 rounded-full border border-[#E2E8F0] bg-white py-1.5 pl-8 pr-3 text-xs text-slate-600 focus:border-[#3B66F5] focus:outline-none" />
          </div>
          <select value={brandFilter} onChange={(e) => setBrandFilter(e.target.value)} className="rounded-full border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs text-slate-600">
            <option value="all">Toutes marques</option>
            {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
          <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="rounded-full border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs text-slate-600">
            <option value="all">Tous types</option>
            <option value="RANGE">Gamme</option>
            <option value="COLLECTION">Collection</option>
            <option value="SERIES">Série</option>
            <option value="FAMILY">Famille</option>
          </select>
        </div>
        <div className="flex items-center gap-1 rounded-full bg-[#F1F5F9] p-1">
          <button type="button" onClick={() => setViewMode('table')} className={`rounded-full p-1.5 ${viewMode === 'table' ? 'bg-white shadow-sm' : ''}`}><List className="h-3.5 w-3.5" /></button>
          <button type="button" onClick={() => setViewMode('cards')} className={`rounded-full p-1.5 ${viewMode === 'cards' ? 'bg-white shadow-sm' : ''}`}><LayoutGrid className="h-3.5 w-3.5" /></button>
        </div>
      </div>

      {/* Create form with stepper */}
      {showCreate && canManage && (
        <div className="tb-dash-card p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 overflow-x-auto pb-2">
            <button type="button" onClick={prevStep} disabled={currentStep === 1} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#E2E8F0] bg-white text-slate-600 disabled:opacity-30"><ArrowLeft className="h-4 w-4" /></button>
            <div className="flex items-center gap-1">
              {STEPS.map((s) => (
                <button key={s.id} type="button" onClick={() => setCurrentStep(s.id)} className={`whitespace-nowrap rounded-full px-3 py-1.5 text-[10px] font-semibold ${currentStep === s.id ? 'bg-[#3B66F5] text-white' : 'text-slate-500 hover:bg-[#F1F5F9]'}`}>
                  {s.short}
                </button>
              ))}
            </div>
            <button type="button" onClick={nextStep} disabled={currentStep === 6} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#E2E8F0] bg-white text-slate-600 disabled:opacity-30"><ChevronRight className="h-4 w-4" /></button>
          </div>

          <form onSubmit={handleCreate} className="space-y-4">
            {currentStep === 1 && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div><label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Nom *</label><input type="text" required value={newName} onChange={(e) => { setNewName(e.target.value); if (!newSlug) setNewSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-')); }} placeholder="Ex: ThinkPad" className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs focus:border-[#3B66F5] focus:outline-none" /></div>
                <div><label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Code *</label><input type="text" required value={newCode} onChange={(e) => setNewCode(e.target.value.toUpperCase())} placeholder="Ex: THINKPAD" className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-mono uppercase focus:border-[#3B66F5] focus:outline-none" /></div>
                <div><label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Slug</label><input type="text" value={newSlug} onChange={(e) => setNewSlug(e.target.value)} placeholder="thinkpad" className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs focus:border-[#3B66F5] focus:outline-none" /></div>
                <div><label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Type *</label><select value={newType} onChange={(e) => setNewType(e.target.value as any)} className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs focus:border-[#3B66F5] focus:outline-none">
                  <option value="RANGE">Gamme</option>
                  <option value="COLLECTION">Collection</option>
                  <option value="SERIES">Série</option>
                  <option value="FAMILY">Famille</option>
                </select></div>
                <div><label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Description courte</label><input type="text" value={newShortDesc} onChange={(e) => setNewShortDesc(e.target.value)} placeholder="Résumé" className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs focus:border-[#3B66F5] focus:outline-none" /></div>
              </div>
            )}
            {currentStep === 2 && (
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-2">Marque *</label>
                <select value={newBrandId} onChange={(e) => setNewBrandId(e.target.value)} className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs focus:border-[#3B66F5] focus:outline-none">
                  {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </div>
            )}
            {currentStep === 3 && (
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-2">Catégories associées</label>
                <div className="flex flex-wrap gap-2">
                  {categories.slice(0, 10).map((c) => (
                    <label key={c.id} className={`flex items-center gap-1.5 cursor-pointer select-none rounded-full border px-3 py-1.5 text-xs font-semibold ${selectedCategories.includes(c.id) ? 'border-[#3B66F5] bg-[#EFF6FF] text-[#3B66F5]' : 'border-[#E2E8F0] bg-white text-slate-600'}`}>
                      <input type="checkbox" checked={selectedCategories.includes(c.id)} onChange={(e) => setSelectedCategories((prev) => e.target.checked ? [...prev, c.id] : prev.filter((id) => id !== c.id))} className="rounded border-[#E2E8F0] bg-white text-[#3B66F5]" />
                      {c.name}
                    </label>
                  ))}
                </div>
              </div>
            )}
            {currentStep === 4 && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div><label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Logo URL</label><input type="url" value={newLogo} onChange={(e) => setNewLogo(e.target.value)} placeholder="https://..." className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs focus:border-[#3B66F5] focus:outline-none" /></div>
                <div><label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Bannière URL</label><input type="url" value={newBanner} onChange={(e) => setNewBanner(e.target.value)} placeholder="https://..." className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs focus:border-[#3B66F5] focus:outline-none" /></div>
                <div><label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Couleur principale</label><input type="color" value={newColorPrimary} onChange={(e) => setNewColorPrimary(e.target.value)} className="h-8 w-full rounded border border-[#E2E8F0]" /></div>
                <div><label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Couleur secondaire</label><input type="color" value={newColorSecondary} onChange={(e) => setNewColorSecondary(e.target.value)} className="h-8 w-full rounded border border-[#E2E8F0]" /></div>
              </div>
            )}
            {currentStep === 5 && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2"><label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Meta title</label><input type="text" value={newMetaTitle} onChange={(e) => setNewMetaTitle(e.target.value)} maxLength={60} className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs focus:border-[#3B66F5] focus:outline-none" /></div>
                <div className="sm:col-span-2"><label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Meta description</label><textarea value={newMetaDesc} onChange={(e) => setNewMetaDesc(e.target.value)} maxLength={160} rows={2} className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs focus:border-[#3B66F5] focus:outline-none resize-none" /></div>
                <div className="sm:col-span-2 flex flex-wrap gap-4">
                  <label className="flex items-center gap-2 cursor-pointer select-none"><input type="checkbox" checked={newVisible} onChange={(e) => setNewVisible(e.target.checked)} className="rounded border-[#E2E8F0] bg-white text-[#3B66F5]" /><span className="text-xs font-semibold text-slate-600">Visible public</span></label>
                  <label className="flex items-center gap-2 cursor-pointer select-none"><input type="checkbox" checked={newFeatured} onChange={(e) => setNewFeatured(e.target.checked)} className="rounded border-[#E2E8F0] bg-white text-[#3B66F5]" /><span className="text-xs font-semibold text-slate-600">Mise en avant</span></label>
                  <label className="flex items-center gap-2 cursor-pointer select-none"><input type="checkbox" checked={newPublicPage} onChange={(e) => setNewPublicPage(e.target.checked)} className="rounded border-[#E2E8F0] bg-white text-[#3B66F5]" /><span className="text-xs font-semibold text-slate-600">Page publique</span></label>
                </div>
              </div>
            )}
            {currentStep === 6 && (
              <div className="rounded-xl bg-[#F8FAFC] p-4 space-y-2">
                <h3 className="font-bold text-sm text-[#0A2540]">Résumé</h3>
                <div className="flex justify-between text-xs"><span className="text-slate-500">Nom</span><span className="font-bold">{newName}</span></div>
                <div className="flex justify-between text-xs"><span className="text-slate-500">Marque</span><span className="font-bold">{brandName(newBrandId)}</span></div>
                <div className="flex justify-between text-xs"><span className="text-slate-500">Type</span><span className="font-bold">{TYPE_LABELS[newType]}</span></div>
                <div className="flex justify-between text-xs"><span className="text-slate-500">Catégories</span><span className="font-bold">{selectedCategories.length}</span></div>
                <div className="flex justify-between text-xs"><span className="text-slate-500">Visible</span><span className="font-bold">{newVisible ? 'Oui' : 'Non'}</span></div>
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => { setShowCreate(false); resetForm(); }} className="rounded-xl border border-[#E2E8F0] px-4 py-2 text-xs font-semibold text-slate-600">Annuler</button>
              {currentStep < 6 ? (
                <button type="button" onClick={nextStep} className="rounded-xl bg-[#3B66F5] px-4 py-2 text-xs font-semibold text-white">Suivant</button>
              ) : (
                <button type="submit" className="rounded-xl bg-[#3B66F5] px-4 py-2 text-xs font-semibold text-white">Créer la gamme</button>
              )}
            </div>
          </form>
        </div>
      )}

      {/* Table view */}
      {viewMode === 'table' && (
        <div className="tb-dash-card overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E2E8F0] bg-[#F9FAFB] text-slate-500">
              <tr><th className="px-4 py-3 font-bold">Nom</th><th className="px-4 py-3 font-bold">Type</th><th className="px-4 py-3 font-bold">Marque</th><th className="px-4 py-3 font-bold text-right">Produits</th><th className="px-4 py-3 font-bold">Statut</th><th className="px-4 py-3 font-bold text-right">Actions</th></tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {filtered.map((r) => (
                <tr key={r.id} className="hover:bg-[#F9FAFB] transition-colors">
                  <td className="px-4 py-3"><div className="flex items-center gap-2">{r.featured && <Star className="h-3.5 w-3.5 text-[#F59E0B]" />}<span className="font-semibold text-[#0A2540]">{r.name}</span></div></td>
                  <td className="px-4 py-3">{typeBadge(r.type)}</td>
                  <td className="px-4 py-3 text-slate-600">{brandName(r.brandId)}</td>
                  <td className="px-4 py-3 text-right font-bold tabular-nums">{productCount(r)}</td>
                  <td className="px-4 py-3">{statusBadge(r.status)}</td>
                  <td className="px-4 py-3"><div className="flex items-center justify-end gap-1">
                    <button type="button" onClick={() => setSelectedRange(r)} className="rounded-lg p-1.5 text-slate-400 hover:bg-[#F1F5F9] hover:text-[#3B66F5]"><Eye className="h-3.5 w-3.5" /></button>
                    {canManage && <button type="button" onClick={() => toggleStatus(r)} className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600">{r.status === 'ACTIVE' ? <X className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-3.5 w-3.5" />}</button>}
                  </div></td>
                </tr>
              ))}
              {filtered.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-400">Aucune gamme trouvée.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {/* Cards view */}
      {viewMode === 'cards' && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((r) => (
            <div key={r.id} className="tb-dash-card p-4 space-y-3">
              <div className="flex items-center justify-between">
                {r.logoUrl ? <img src={r.logoUrl} alt={r.name} className="h-10 w-10 rounded-lg object-cover" /> : <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#0A2540] text-white font-bold text-xs">{r.name.substring(0,2).toUpperCase()}</div>}
                {statusBadge(r.status)}
              </div>
              <div><h3 className="font-bold text-sm text-[#0A2540]">{r.name}</h3><p className="text-[10px] text-slate-500">{brandName(r.brandId)} · {TYPE_LABELS[r.type]}</p></div>
              <div className="flex items-center justify-between text-xs"><span className="text-slate-500">{productCount(r)} produit(s)</span><button type="button" onClick={() => setSelectedRange(r)} className="text-[#3B66F5] font-semibold">Voir</button></div>
              {canManage && <button type="button" onClick={() => toggleStatus(r)} className={`w-full rounded-lg py-1.5 text-[10px] font-semibold ${r.status === 'ACTIVE' ? 'bg-red-50 text-red-600' : 'bg-emerald-50 text-emerald-600'}`}>{r.status === 'ACTIVE' ? 'Désactiver' : 'Activer'}</button>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}