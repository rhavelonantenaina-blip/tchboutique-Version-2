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
  Package,
  Tag,
  CheckCircle2,
  AlertCircle,
  Globe,
  Star,
  LayoutGrid,
  List,
  ChevronRight,
  ArrowLeft,
  Save,
  X,
} from 'lucide-react';
import type { Brand, Product, PublicStaffUser, Category } from '../../../shared/types.ts';
import { apiRequest } from '../lib/api.ts';

interface BrandsSectionProps {
  staffUser: PublicStaffUser;
  products: Product[];
  categories: Category[];
  canManage: boolean;
  onReload: () => Promise<void>;
  onNotify: (msg: { type: 'ok' | 'err'; text: string }) => void;
}

const STEPS = [
  { id: 1, label: 'Informations', short: 'Info' },
  { id: 2, label: 'Médias & identité', short: 'Médias' },
  { id: 3, label: 'Officiel', short: 'Officiel' },
  { id: 4, label: 'Catégories', short: 'Catég.' },
  { id: 5, label: 'SEO & visibilité', short: 'SEO' },
  { id: 6, label: 'Résumé', short: 'Résumé' },
];

export function BrandsSection({ staffUser, products, categories, canManage, onReload, onNotify }: BrandsSectionProps) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [showCreate, setShowCreate] = useState(false);
  const [currentStep, setCurrentStep] = useState(1);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedBrand, setSelectedBrand] = useState<Brand | null>(null);

  // Form state
  const [newName, setNewName] = useState('');
  const [newCode, setNewCode] = useState('');
  const [newSlug, setNewSlug] = useState('');
  const [newShortDesc, setNewShortDesc] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newCountry, setNewCountry] = useState('');
  const [newWebsite, setNewWebsite] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newLogo, setNewLogo] = useState('');
  const [newBanner, setNewBanner] = useState('');
  const [newColorPrimary, setNewColorPrimary] = useState('#3B66F5');
  const [newColorSecondary, setNewColorSecondary] = useState('#8B5CF6');
  const [newFeatured, setNewFeatured] = useState(false);
  const [newVisible, setNewVisible] = useState(true);
  const [newShowInNav, setNewShowInNav] = useState(false);
  const [newShowInFilters, setNewShowInFilters] = useState(true);
  const [newPublicPage, setNewPublicPage] = useState(true);
  const [newMetaTitle, setNewMetaTitle] = useState('');
  const [newMetaDesc, setNewMetaDesc] = useState('');
  const [newSortOrder, setNewSortOrder] = useState('0');
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);

  React.useEffect(() => {
    loadBrands();
  }, []);

  async function loadBrands() {
    setLoading(true);
    try {
      const res = await apiRequest<{ brands: Brand[] }>('/brands');
      setBrands(res.brands);
    } catch (err) {
      onNotify({ type: 'err', text: err instanceof Error ? err.message : 'Erreur chargement marques.' });
    } finally {
      setLoading(false);
    }
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return brands.filter((b) => {
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      if (q && !`${b.name} ${b.code} ${b.country ?? ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [brands, query, statusFilter]);

  const productCount = (brand: Brand) => products.filter((p) => p.brand === brand.name).length;

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    try {
      const slug = newSlug || undefined;
      await apiRequest('/brands', {
        method: 'POST',
        body: JSON.stringify({
          name: newName,
          code: newCode,
          slug,
          shortDescription: newShortDesc || undefined,
          description: newDesc || undefined,
          country: newCountry || undefined,
          website: newWebsite || undefined,
          email: newEmail || undefined,
          phone: newPhone || undefined,
          logoUrl: newLogo || undefined,
          bannerUrl: newBanner || undefined,
          colorPrimary: newColorPrimary,
          colorSecondary: newColorSecondary,
          featured: newFeatured,
          visiblePublic: newVisible,
          showInNav: newShowInNav,
          showInFilters: newShowInFilters,
          publicPageEnabled: newPublicPage,
          metaTitle: newMetaTitle || undefined,
          metaDescription: newMetaDesc || undefined,
          sortOrder: Number(newSortOrder),
        }),
      });
      resetForm();
      setShowCreate(false);
      await loadBrands();
      onNotify({ type: 'ok', text: 'Marque créée.' });
    } catch (err) {
      onNotify({ type: 'err', text: err instanceof Error ? err.message : 'Erreur création.' });
    }
  }

  function resetForm() {
    setNewName(''); setNewCode(''); setNewSlug(''); setNewShortDesc(''); setNewDesc('');
    setNewCountry(''); setNewWebsite(''); setNewEmail(''); setNewPhone('');
    setNewLogo(''); setNewBanner(''); setNewColorPrimary('#3B66F5'); setNewColorSecondary('#8B5CF6');
    setNewFeatured(false); setNewVisible(true); setNewShowInNav(false); setNewShowInFilters(true);
    setNewPublicPage(true); setNewMetaTitle(''); setNewMetaDesc(''); setNewSortOrder('0');
    setSelectedCategories([]); setCurrentStep(1); setSelectedBrand(null);
  }

  async function toggleStatus(brand: Brand) {
    try {
      await apiRequest(`/brands/${brand.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: brand.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' }),
      });
      await loadBrands();
      onNotify({ type: 'ok', text: `Marque ${brand.status === 'ACTIVE' ? 'désactivée' : 'activée'}.` });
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

  // Detail view
  if (selectedBrand) {
    return (
      <div className="space-y-5">
        <button type="button" onClick={() => setSelectedBrand(null)} className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3B66F5]">
          <ArrowLeft className="h-3.5 w-3.5" /> Retour à la liste
        </button>
        <div className="tb-dash-card p-6">
          <div className="flex items-center gap-4 mb-6">
            {selectedBrand.logoUrl ? (
              <img src={selectedBrand.logoUrl} alt={selectedBrand.name} className="h-16 w-16 rounded-xl object-cover" />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-[#0A2540] text-white font-bold text-lg">
                {selectedBrand.name.substring(0, 2).toUpperCase()}
              </div>
            )}
            <div>
              <h2 className="font-display text-xl font-bold text-[#0A2540]">{selectedBrand.name}</h2>
              <p className="text-xs text-slate-500">{selectedBrand.code} · {selectedBrand.country ?? '—'}</p>
            </div>
            {statusBadge(selectedBrand.status)}
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl bg-[#F8FAFC] p-3"><p className="text-[10px] font-bold text-slate-400 uppercase">Produits</p><p className="font-display text-lg font-bold text-[#0A2540]">{productCount(selectedBrand)}</p></div>
            <div className="rounded-xl bg-[#F8FAFC] p-3"><p className="text-[10px] font-bold text-slate-400 uppercase">Catégories</p><p className="font-display text-lg font-bold text-[#0A2540]">—</p></div>
            <div className="rounded-xl bg-[#F8FAFC] p-3"><p className="text-[10px] font-bold text-slate-400 uppercase">Visibilité</p><p className="font-display text-lg font-bold text-[#0A2540]">{selectedBrand.visiblePublic ? 'Oui' : 'Non'}</p></div>
            <div className="rounded-xl bg-[#F8FAFC] p-3"><p className="text-[10px] font-bold text-slate-400 uppercase">Ordre</p><p className="font-display text-lg font-bold text-[#0A2540]">{selectedBrand.sortOrder}</p></div>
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
          <h1 className="font-display text-2xl font-bold text-[#0A2540]">Marques <span className="text-[#3B66F5]">({brands.length})</span></h1>
          <p className="text-sm text-slate-600">Gérez les marques utilisées dans votre catalogue.</p>
        </div>
        <div className="flex items-center gap-2">
          {canManage && (
            <button type="button" onClick={() => { setShowCreate((v) => !v); setCurrentStep(1); }} className="inline-flex items-center gap-1.5 rounded-full bg-[#3B66F5] px-4 py-2 text-xs font-semibold text-white shadow-md hover:bg-[#2563EB] transition-all">
              <Plus className="h-3.5 w-3.5" /> Ajouter une marque
            </button>
          )}
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2 left-3 h-3.5 w-3.5 text-slate-400" />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher..." className="w-48 rounded-full border border-[#E2E8F0] bg-white py-1.5 pl-8 pr-3 text-xs text-slate-600 focus:border-[#3B66F5] focus:outline-none" />
          </div>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="rounded-full border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs text-slate-600">
            <option value="all">Tous statuts</option>
            <option value="ACTIVE">Actives</option>
            <option value="INACTIVE">Inactives</option>
            <option value="ARCHIVED">Archivées</option>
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
                <div><label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Nom *</label><input type="text" required value={newName} onChange={(e) => { setNewName(e.target.value); if (!newSlug) setNewSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-')); }} placeholder="Ex: TP-Link" className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs focus:border-[#3B66F5] focus:outline-none" /></div>
                <div><label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Code *</label><input type="text" required value={newCode} onChange={(e) => setNewCode(e.target.value.toUpperCase())} placeholder="Ex: TPLINK" className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-mono uppercase focus:border-[#3B66F5] focus:outline-none" /></div>
                <div><label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Slug</label><input type="text" value={newSlug} onChange={(e) => setNewSlug(e.target.value)} placeholder="tp-link" className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs focus:border-[#3B66F5] focus:outline-none" /></div>
                <div><label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Description courte</label><input type="text" value={newShortDesc} onChange={(e) => setNewShortDesc(e.target.value)} placeholder="Résumé" className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs focus:border-[#3B66F5] focus:outline-none" /></div>
              </div>
            )}
            {currentStep === 2 && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div><label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Logo URL</label><input type="url" value={newLogo} onChange={(e) => setNewLogo(e.target.value)} placeholder="https://..." className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs focus:border-[#3B66F5] focus:outline-none" /></div>
                <div><label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Bannière URL</label><input type="url" value={newBanner} onChange={(e) => setNewBanner(e.target.value)} placeholder="https://..." className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs focus:border-[#3B66F5] focus:outline-none" /></div>
                <div><label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Couleur principale</label><div className="flex items-center gap-2"><input type="color" value={newColorPrimary} onChange={(e) => setNewColorPrimary(e.target.value)} className="h-8 w-8 rounded border-0" /><input type="text" value={newColorPrimary} onChange={(e) => setNewColorPrimary(e.target.value)} className="flex-1 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-mono" /></div></div>
                <div><label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Couleur secondaire</label><div className="flex items-center gap-2"><input type="color" value={newColorSecondary} onChange={(e) => setNewColorSecondary(e.target.value)} className="h-8 w-8 rounded border-0" /><input type="text" value={newColorSecondary} onChange={(e) => setNewColorSecondary(e.target.value)} className="flex-1 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-mono" /></div></div>
              </div>
            )}
            {currentStep === 3 && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div><label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Pays</label><input type="text" value={newCountry} onChange={(e) => setNewCountry(e.target.value)} placeholder="Ex: Chine" className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs focus:border-[#3B66F5] focus:outline-none" /></div>
                <div><label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Site web</label><input type="url" value={newWebsite} onChange={(e) => setNewWebsite(e.target.value)} placeholder="https://..." className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs focus:border-[#3B66F5] focus:outline-none" /></div>
                <div><label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Email</label><input type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="contact@..." className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs focus:border-[#3B66F5] focus:outline-none" /></div>
                <div><label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Téléphone</label><input type="tel" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} placeholder="+261..." className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs focus:border-[#3B66F5] focus:outline-none" /></div>
              </div>
            )}
            {currentStep === 4 && (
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
            {currentStep === 5 && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2"><label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Meta title</label><input type="text" value={newMetaTitle} onChange={(e) => setNewMetaTitle(e.target.value)} maxLength={60} className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs focus:border-[#3B66F5] focus:outline-none" /><p className="text-[10px] text-slate-400 mt-1">{newMetaTitle.length}/60</p></div>
                <div className="sm:col-span-2"><label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Meta description</label><textarea value={newMetaDesc} onChange={(e) => setNewMetaDesc(e.target.value)} maxLength={160} rows={2} className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs focus:border-[#3B66F5] focus:outline-none resize-none" /><p className="text-[10px] text-slate-400 mt-1">{newMetaDesc.length}/160</p></div>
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
                <div className="flex justify-between text-xs"><span className="text-slate-500">Code</span><span className="font-mono font-bold">{newCode}</span></div>
                <div className="flex justify-between text-xs"><span className="text-slate-500">Pays</span><span className="font-bold">{newCountry || '—'}</span></div>
                <div className="flex justify-between text-xs"><span className="text-slate-500">Catégories</span><span className="font-bold">{selectedCategories.length}</span></div>
                <div className="flex justify-between text-xs"><span className="text-slate-500">Visible</span><span className="font-bold">{newVisible ? 'Oui' : 'Non'}</span></div>
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => { setShowCreate(false); resetForm(); }} className="rounded-xl border border-[#E2E8F0] px-4 py-2 text-xs font-semibold text-slate-600">Annuler</button>
              {currentStep < 6 ? (
                <button type="button" onClick={nextStep} className="rounded-xl bg-[#3B66F5] px-4 py-2 text-xs font-semibold text-white">Suivant</button>
              ) : (
                <button type="submit" className="rounded-xl bg-[#3B66F5] px-4 py-2 text-xs font-semibold text-white">Créer la marque</button>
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
              <tr><th className="px-4 py-3 font-bold">Marque</th><th className="px-4 py-3 font-bold">Code</th><th className="px-4 py-3 font-bold">Pays</th><th className="px-4 py-3 font-bold text-right">Produits</th><th className="px-4 py-3 font-bold">Statut</th><th className="px-4 py-3 font-bold text-right">Actions</th></tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {filtered.map((b) => (
                <tr key={b.id} className="hover:bg-[#F9FAFB] transition-colors">
                  <td className="px-4 py-3"><div className="flex items-center gap-2">{b.featured && <Star className="h-3.5 w-3.5 text-[#F59E0B]" />}<span className="font-semibold text-[#0A2540]">{b.name}</span></div></td>
                  <td className="px-4 py-3 font-mono text-[10px] text-slate-500">{b.code}</td>
                  <td className="px-4 py-3 text-slate-600">{b.country ?? '—'}</td>
                  <td className="px-4 py-3 text-right font-bold tabular-nums">{productCount(b)}</td>
                  <td className="px-4 py-3">{statusBadge(b.status)}</td>
                  <td className="px-4 py-3"><div className="flex items-center justify-end gap-1">
                    <button type="button" onClick={() => setSelectedBrand(b)} className="rounded-lg p-1.5 text-slate-400 hover:bg-[#F1F5F9] hover:text-[#3B66F5]"><Eye className="h-3.5 w-3.5" /></button>
                    {canManage && <button type="button" onClick={() => toggleStatus(b)} className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600">{b.status === 'ACTIVE' ? <X className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-3.5 w-3.5" />}</button>}
                  </div></td>
                </tr>
              ))}
              {filtered.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-400">Aucune marque trouvée.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {/* Cards view */}
      {viewMode === 'cards' && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((b) => (
            <div key={b.id} className="tb-dash-card p-4 space-y-3">
              <div className="flex items-center justify-between">
                {b.logoUrl ? <img src={b.logoUrl} alt={b.name} className="h-10 w-10 rounded-lg object-cover" /> : <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#0A2540] text-white font-bold text-xs">{b.name.substring(0,2).toUpperCase()}</div>}
                {statusBadge(b.status)}
              </div>
              <div><h3 className="font-bold text-sm text-[#0A2540]">{b.name}</h3><p className="text-[10px] text-slate-500">{b.code} · {b.country ?? '—'}</p></div>
              <div className="flex items-center justify-between text-xs"><span className="text-slate-500">{productCount(b)} produit(s)</span><button type="button" onClick={() => setSelectedBrand(b)} className="text-[#3B66F5] font-semibold">Voir</button></div>
              {canManage && <button type="button" onClick={() => toggleStatus(b)} className={`w-full rounded-lg py-1.5 text-[10px] font-semibold ${b.status === 'ACTIVE' ? 'bg-red-50 text-red-600' : 'bg-emerald-50 text-emerald-600'}`}>{b.status === 'ACTIVE' ? 'Désactiver' : 'Activer'}</button>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}