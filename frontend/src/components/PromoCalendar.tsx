import React, { useMemo, useState } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  PauseCircle,
  PlayCircle,
  Plus,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import {
  canAccessStore,
  getPromoCampaignStatus,
  validatePromoCampaignDates,
} from '../../../shared/rules.ts';
import type {
  ChannelType,
  PromoCampaign,
  PromoCampaignKind,
  PromoCampaignLifecycle,
  PublicStaffUser,
  Store,
} from '../../../shared/types.ts';
import { apiRequest } from '../lib/api.ts';

interface PromoCalendarProps {
  promotions: PromoCampaign[];
  stores: Store[];
  staffUser: PublicStaffUser;
  canManage: boolean;
  onReload: () => Promise<void>;
  onNotify: (msg: { type: 'ok' | 'err'; text: string }) => void;
  onExpandModule?: () => void;
}

const WEEKDAY_LABELS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];

function addDaysIso(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function formatDateFr(isoDate: string): string {
  const [y, m, d] = isoDate.split('-');
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
}

const LIFECYCLE_META: Record<PromoCampaignLifecycle, { label: string; textCls: string }> = {
  active: { label: 'Active', textCls: 'text-[#16A34A] dark:text-emerald-400' },
  scheduled: { label: 'Planifiée', textCls: 'text-[#2563EB] dark:text-blue-400' },
  paused: { label: 'En pause', textCls: 'text-[#D97706] dark:text-amber-400' },
  ended: { label: 'Terminée', textCls: 'text-slate-500 dark:text-slate-400' },
};

export const PromoCalendar: React.FC<PromoCalendarProps> = ({
  promotions,
  stores,
  staffUser,
  canManage,
  onReload,
  onNotify,
  onExpandModule,
}) => {
  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const initialDate = useMemo(() => new Date(), []);

  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());
  const [kindFilter, setKindFilter] = useState<'all' | PromoCampaignKind>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | PromoCampaignLifecycle>('all');
  const [selectedDayIso, setSelectedDayIso] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<PromoCampaignKind>('campaign');
  const [promoCode, setPromoCode] = useState('');
  const [discountPercent, setDiscountPercent] = useState('15');
  const [discountLabel, setDiscountLabel] = useState('');
  const [channel, setChannel] = useState<'all' | ChannelType>('all');
  const [selectedStoreId, setSelectedStoreId] = useState<string>(
    staffUser.role === 'SUPERADMIN' ? 'all' : staffUser.storeIds[0] || '',
  );
  const [startDate, setStartDate] = useState(todayIso);
  const [endDate, setEndDate] = useState(() => addDaysIso(todayIso, 3));
  const [active, setActive] = useState(true);
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const isSuperadmin = staffUser.role === 'SUPERADMIN';
  const manageableStores = useMemo(
    () => (isSuperadmin ? stores : stores.filter((s) => staffUser.storeIds.includes(s.id))),
    [isSuperadmin, stores, staffUser.storeIds],
  );
  const storeNameMap = useMemo(() => new Map(stores.map((s) => [s.id, s.name])), [stores]);

  const canEditPromo = (promo: PromoCampaign): boolean => {
    if (!canManage) return false;
    if (isSuperadmin) return true;
    return promo.storeIds.length > 0 && promo.storeIds.every((sid) => canAccessStore(staffUser, sid));
  };

  const monthTitle = useMemo(() => {
    const label = new Date(Date.UTC(viewYear, viewMonth, 15)).toLocaleDateString('fr-FR', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    });
    return label.charAt(0).toUpperCase() + label.slice(1);
  }, [viewYear, viewMonth]);

  const calendarCells = useMemo(() => {
    const firstDayUtc = new Date(Date.UTC(viewYear, viewMonth, 1));
    const daysInMonth = new Date(Date.UTC(viewYear, viewMonth + 1, 0)).getUTCDate();
    // Monday-first grid offset (0 = Mon .. 6 = Sun)
    const jsDay = firstDayUtc.getUTCDay();
    const startOffset = jsDay === 0 ? 6 : jsDay - 1;
    const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;

    const cells: { iso: string; day: number; inMonth: boolean }[] = [];
    for (let i = 0; i < totalCells; i++) {
      const dayNumber = i - startOffset + 1;
      const cellDate = new Date(Date.UTC(viewYear, viewMonth, dayNumber));
      const iso = cellDate.toISOString().slice(0, 10);
      cells.push({
        iso,
        day: cellDate.getUTCDate(),
        inMonth: dayNumber >= 1 && dayNumber <= daysInMonth,
      });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const filteredPromotions = useMemo(() => {
    return promotions.filter((p) => {
      if (kindFilter !== 'all' && p.kind !== kindFilter) return false;
      const status = getPromoCampaignStatus(p, todayIso);
      if (statusFilter !== 'all' && status !== statusFilter) return false;
      if (selectedDayIso && (selectedDayIso < p.startDate || selectedDayIso > p.endDate)) return false;
      return true;
    });
  }, [promotions, kindFilter, statusFilter, selectedDayIso, todayIso]);

  const summaryCounts = useMemo(() => {
    let activeCount = 0;
    let flashCount = 0;
    let scheduledCount = 0;
    for (const p of promotions) {
      const st = getPromoCampaignStatus(p, todayIso);
      if (st === 'active') activeCount += 1;
      if (st === 'scheduled') scheduledCount += 1;
      if (p.kind === 'flash_sale' && st !== 'ended' && st !== 'paused') flashCount += 1;
    }
    return { activeCount, flashCount, scheduledCount };
  }, [promotions, todayIso]);

  function handlePrevMonth() {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function handleNextMonth() {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  function handleJumpToday() {
    const now = new Date();
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    setSelectedDayIso(todayIso);
  }

  function openCreateForm(preselectedDate?: string) {
    const baseDate = preselectedDate || selectedDayIso || todayIso;
    setEditingId(null);
    setTitle('');
    setKind('campaign');
    setPromoCode('');
    setDiscountPercent('15');
    setDiscountLabel('');
    setChannel('all');
    setSelectedStoreId(isSuperadmin ? 'all' : manageableStores[0]?.id || '');
    setStartDate(baseDate);
    setEndDate(addDaysIso(baseDate, 3));
    setActive(true);
    setDescription('');
    setFormError(null);
    setShowForm(true);
  }

  function openEditForm(promo: PromoCampaign) {
    setEditingId(promo.id);
    setTitle(promo.title);
    setKind(promo.kind);
    setPromoCode(promo.promoCode ?? '');
    setDiscountPercent(promo.discountPercent !== undefined ? String(promo.discountPercent) : '');
    setDiscountLabel(promo.discountLabel);
    setChannel(promo.channel);
    setSelectedStoreId(promo.storeIds.length === 0 ? 'all' : promo.storeIds[0]);
    setStartDate(promo.startDate);
    setEndDate(promo.endDate);
    setActive(promo.active);
    setDescription(promo.description ?? '');
    setFormError(null);
    setShowForm(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    const dateCheck = validatePromoCampaignDates(startDate, endDate);
    if (!dateCheck.valid) {
      setFormError(dateCheck.reason || 'Dates invalides.');
      return;
    }

    const storeIds =
      selectedStoreId === 'all'
        ? isSuperadmin
          ? []
          : manageableStores.map((s) => s.id)
        : selectedStoreId
          ? [selectedStoreId]
          : [];

    const payload = {
      title: title.trim(),
      kind,
      promoCode: promoCode.trim() ? promoCode.trim().toUpperCase() : '',
      discountPercent: discountPercent.trim() ? Number(discountPercent) : undefined,
      discountLabel:
        discountLabel.trim() ||
        (discountPercent.trim() ? `-${Math.round(Number(discountPercent))}%` : 'Offre promotionnelle'),
      storeIds,
      channel,
      startDate,
      endDate,
      active,
      description: description.trim(),
    };

    setSubmitting(true);
    try {
      if (editingId) {
        await apiRequest(`/promotions/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        onNotify({ type: 'ok', text: `Dates et paramètres mis à jour pour "${payload.title}".` });
      } else {
        await apiRequest('/promotions', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        onNotify({ type: 'ok', text: `${kind === 'flash_sale' ? 'Vente flash' : 'Campagne'} "${payload.title}" planifiée.` });
      }
      setShowForm(false);
      setEditingId(null);
      await onReload();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur lors de l’enregistrement.';
      setFormError(msg);
      onNotify({ type: 'err', text: msg });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleActive(promo: PromoCampaign) {
    try {
      await apiRequest(`/promotions/${promo.id}`, {
        method: 'PUT',
        body: JSON.stringify({ active: !promo.active }),
      });
      await onReload();
      onNotify({
        type: 'ok',
        text: promo.active ? `"${promo.title}" mise en pause.` : `"${promo.title}" réactivée.`,
      });
    } catch (err) {
      onNotify({ type: 'err', text: err instanceof Error ? err.message : 'Modification refusée.' });
    }
  }

  async function handleExtendValidity(promo: PromoCampaign, extraDays: number) {
    const nextEnd = addDaysIso(promo.endDate, extraDays);
    try {
      await apiRequest(`/promotions/${promo.id}`, {
        method: 'PUT',
        body: JSON.stringify({ endDate: nextEnd }),
      });
      await onReload();
      onNotify({
        type: 'ok',
        text: `Validité prolongée jusqu’au ${formatDateFr(nextEnd)} pour "${promo.title}".`,
      });
    } catch (err) {
      onNotify({ type: 'err', text: err instanceof Error ? err.message : 'Impossible de prolonger.' });
    }
  }

  async function handleDelete(promo: PromoCampaign) {
    try {
      await apiRequest(`/promotions/${promo.id}`, { method: 'DELETE' });
      setConfirmDeleteId(null);
      await onReload();
      onNotify({ type: 'ok', text: `"${promo.title}" supprimée du calendrier.` });
    } catch (err) {
      onNotify({ type: 'err', text: err instanceof Error ? err.message : 'Suppression impossible.' });
    }
  }

  return (
    <section
      aria-label="Calendrier des promotions"
      className="tb-dash-card p-5 sm:p-6 space-y-5"
    >
      {/* Header row */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E8EDF5] pb-4 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-[#3B6AF7] dark:text-blue-400" />
            <h2 className="font-display text-base font-bold text-[#0A2540] dark:text-slate-100">
              Calendrier des promotions
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            <span className="tabular-nums font-semibold text-[#16A34A] dark:text-emerald-400">
              {summaryCounts.activeCount} active(s)
            </span>
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span className="tabular-nums font-semibold text-[#EA580C] dark:text-orange-400">
              {summaryCounts.flashCount} vente(s) flash
            </span>
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span className="tabular-nums">
              {summaryCounts.scheduledCount} planifiée(s)
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Type filter segmented buttons */}
          <div
            role="group"
            aria-label="Filtrer par type de promotion"
            className="inline-flex items-center gap-1 rounded-full border border-[#E8EDF5] bg-[#F8FAFC] p-1 dark:border-slate-700 dark:bg-slate-800/80"
          >
            {(
              [
                { id: 'all', label: 'Toutes' },
                { id: 'campaign', label: 'Campagnes' },
                { id: 'flash_sale', label: 'Ventes flash' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setKindFilter(opt.id)}
                className={`whitespace-nowrap shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                  kindFilter === opt.id
                    ? 'bg-[#3B6AF7] text-white'
                    : 'text-slate-600 hover:text-[#0A2540] dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | PromoCampaignLifecycle)}
            aria-label="Filtrer par statut de validité"
            className="rounded-full border border-[#E8EDF5] bg-white px-3 py-1.5 text-xs font-semibold text-[#0A2540] focus:border-[#3B6AF7] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          >
            <option value="all">Tous statuts</option>
            <option value="active">Actives</option>
            <option value="scheduled">Planifiées</option>
            <option value="paused">En pause</option>
            <option value="ended">Terminées</option>
          </select>

          {onExpandModule && (
            <button
              type="button"
              onClick={onExpandModule}
              className="tb-dash-outline-btn whitespace-nowrap shrink-0 px-3.5 py-1.5 text-xs"
            >
              Plein écran
            </button>
          )}

          {canManage && (
            <button
              type="button"
              onClick={() => openCreateForm()}
              className="tb-dash-pill-active inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 px-4 py-1.5 text-xs font-semibold"
            >
              <Plus className="h-3.5 w-3.5" />
              Nouvelle opération
            </button>
          )}
        </div>
      </div>

      {/* Create / Edit Validity Form */}
      {showForm && canManage && (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-[#DBEAFE] bg-[#F8FAFF] p-4 sm:p-5 space-y-4 dark:border-blue-900/60 dark:bg-slate-900/90"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-[#0A2540] dark:text-slate-100">
              {editingId ? 'Modifier la validité et les paramètres' : 'Planifier une campagne ou vente flash'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
              }}
              aria-label="Fermer le formulaire"
              className="rounded-full p-1 text-slate-400 hover:bg-white hover:text-[#0A2540] dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {formError && (
            <div className="rounded-xl border border-[#EF4444]/40 bg-red-50 px-3 py-2 text-xs font-medium text-[#DC2626] dark:bg-red-950/50 dark:text-red-300">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Nom de l’opération
              </label>
              <input
                type="text"
                required
                minLength={3}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex: Vente Flash Week-End Audio"
                className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#0A2540] focus:border-[#3B6AF7] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Type
              </label>
              <select
                value={kind}
                onChange={(e) => setKind(e.target.value as PromoCampaignKind)}
                className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#0A2540] focus:border-[#3B6AF7] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="campaign">Campagne marketing</option>
                <option value="flash_sale">Vente flash</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Canal cible
              </label>
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value as 'all' | ChannelType)}
                className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#0A2540] focus:border-[#3B6AF7] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="all">Tous canaux</option>
                <option value="marketplace">Marketplace</option>
                <option value="pos">Caisse POS</option>
                <option value="web">Web</option>
                <option value="mobile">Mobile</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Date de début
              </label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs tabular-nums text-[#0A2540] focus:border-[#3B6AF7] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Date de fin (validité)
              </label>
              <input
                type="date"
                required
                min={startDate}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs tabular-nums text-[#0A2540] focus:border-[#3B6AF7] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Remise (%) ou libellé
              </label>
              <div className="flex gap-2">
                <input
                  type="number"
                  min={1}
                  max={95}
                  value={discountPercent}
                  onChange={(e) => setDiscountPercent(e.target.value)}
                  placeholder="%"
                  className="w-20 rounded-xl border border-[#E2E8F0] bg-white px-2.5 py-2 text-xs tabular-nums text-[#0A2540] focus:border-[#3B6AF7] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                <input
                  type="text"
                  value={discountLabel}
                  onChange={(e) => setDiscountLabel(e.target.value)}
                  placeholder="Ex: -20% sélection"
                  className="min-w-0 flex-1 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#0A2540] focus:border-[#3B6AF7] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Code promo (optionnel)
              </label>
              <input
                type="text"
                value={promoCode}
                onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                placeholder="EX: FLASH25"
                className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 font-mono text-xs uppercase text-[#0A2540] focus:border-[#3B6AF7] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Boutique concernée
              </label>
              <select
                value={selectedStoreId}
                onChange={(e) => setSelectedStoreId(e.target.value)}
                className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#0A2540] focus:border-[#3B6AF7] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {isSuperadmin ? (
                  <option value="all">Toutes les boutiques (Plateforme)</option>
                ) : (
                  manageableStores.length > 1 && (
                    <option value="all">Toutes mes boutiques ({manageableStores.length})</option>
                  )
                )}
                {manageableStores.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name} · {st.city}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2 flex items-end justify-between gap-3">
              <div className="flex-1">
                <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Note interne (optionnelle)
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Conditions ou périmètre produits..."
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#0A2540] focus:border-[#3B6AF7] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <label className="flex items-center gap-2 pb-2 text-xs font-semibold text-[#0A2540] dark:text-slate-200 whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-[#3B6AF7]"
                />
                Active
              </label>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
              }}
              className="rounded-full border border-[#E2E8F0] bg-white px-4 py-1.5 text-xs font-semibold text-slate-600 hover:text-[#0A2540] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="tb-dash-pill-active px-5 py-1.5 text-xs font-semibold disabled:opacity-60"
            >
              {submitting ? 'Enregistrement...' : editingId ? 'Mettre à jour' : 'Enregistrer'}
            </button>
          </div>
        </form>
      )}

      {/* Main Split: Monthly Calendar Grid (7 cols) + Agenda & Validity Manager (5 cols) */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left: Interactive Monthly Calendar Grid */}
        <div className="xl:col-span-7 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePrevMonth}
                aria-label="Mois précédent"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E8EDF5] bg-white text-slate-600 transition-colors hover:border-[#DBEAFE] hover:text-[#2563EB] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="min-w-[140px] text-center font-display text-sm font-bold text-[#0A2540] dark:text-slate-100">
                {monthTitle}
              </span>
              <button
                type="button"
                onClick={handleNextMonth}
                aria-label="Mois suivant"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E8EDF5] bg-white text-slate-600 transition-colors hover:border-[#DBEAFE] hover:text-[#2563EB] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleJumpToday}
                className="tb-dash-outline-btn whitespace-nowrap px-3 py-1 text-[11px]"
              >
                Aujourd’hui
              </button>
            </div>

            {/* Clean unboxed legend */}
            <div className="flex items-center gap-4 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#3B6AF7]" aria-hidden="true" />
                Campagne marketing
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#EA580C]" aria-hidden="true" />
                Vente flash
              </span>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-[#E8EDF5] bg-[#FAFBFD] dark:border-slate-800 dark:bg-slate-900/70">
            <div className="grid grid-cols-7 border-b border-[#E8EDF5] bg-white dark:border-slate-800 dark:bg-slate-900">
              {WEEKDAY_LABELS.map((wd) => (
                <div
                  key={wd}
                  className="py-2 text-center text-[11px] font-bold text-slate-500 dark:text-slate-400"
                >
                  {wd}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 divide-x divide-y divide-[#E8EDF5] dark:divide-slate-800">
              {calendarCells.map((cell) => {
                const dayPromos = promotions.filter((p) => {
                  if (kindFilter !== 'all' && p.kind !== kindFilter) return false;
                  const st = getPromoCampaignStatus(p, todayIso);
                  if (statusFilter !== 'all' && st !== statusFilter) return false;
                  return cell.iso >= p.startDate && cell.iso <= p.endDate;
                });
                const isToday = cell.iso === todayIso;
                const isSelected = cell.iso === selectedDayIso;

                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => setSelectedDayIso((prev) => (prev === cell.iso ? null : cell.iso))}
                    aria-label={`${formatDateFr(cell.iso)} (${dayPromos.length} promotion${dayPromos.length > 1 ? 's' : ''})`}
                    className={`group flex min-h-[78px] flex-col items-stretch justify-between p-1.5 text-left transition-colors ${
                      isSelected
                        ? 'bg-[#EFF6FF] ring-1 ring-inset ring-[#3B6AF7] dark:bg-blue-950/60 dark:ring-blue-500'
                        : cell.inMonth
                          ? 'bg-white hover:bg-[#F8FAFF] dark:bg-slate-900 dark:hover:bg-slate-800/70'
                          : 'bg-[#F8FAFC] text-slate-400 hover:bg-[#F1F5F9] dark:bg-slate-950/60 dark:text-slate-600'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold tabular-nums ${
                          isToday
                            ? 'bg-[#3B6AF7] text-white'
                            : cell.inMonth
                              ? 'text-[#0A2540] dark:text-slate-200'
                              : 'text-slate-400 dark:text-slate-600'
                        }`}
                      >
                        {cell.day}
                      </span>
                      {dayPromos.length > 2 && (
                        <span className="text-[10px] font-semibold tabular-nums text-slate-400">
                          +{dayPromos.length - 2}
                        </span>
                      )}
                    </div>

                    <div className="mt-1 space-y-1">
                      {dayPromos.slice(0, 2).map((pr) => {
                        const lifecycle = getPromoCampaignStatus(pr, todayIso);
                        const muted = lifecycle === 'paused' || lifecycle === 'ended';
                        const isFlash = pr.kind === 'flash_sale';
                        return (
                          <div
                            key={pr.id}
                            title={`${pr.title} (${formatDateFr(pr.startDate)} → ${formatDateFr(pr.endDate)})`}
                            className={`truncate rounded px-1.5 py-0.5 text-[10px] font-semibold leading-tight ${
                              muted
                                ? 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                                : isFlash
                                  ? 'bg-[#FFF7ED] text-[#C2410C] dark:bg-orange-950/60 dark:text-orange-300'
                                  : 'bg-[#EFF6FF] text-[#1D4ED8] dark:bg-blue-950/70 dark:text-blue-300'
                            }`}
                          >
                            {pr.title}
                          </div>
                        );
                      })}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {selectedDayIso && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#F4F7FC] px-3.5 py-2 text-xs dark:bg-slate-800/70">
              <span className="font-medium text-[#0A2540] dark:text-slate-200">
                Filtré sur le <span className="font-bold tabular-nums">{formatDateFr(selectedDayIso)}</span>
              </span>
              <div className="flex items-center gap-2">
                {canManage && (
                  <button
                    type="button"
                    onClick={() => openCreateForm(selectedDayIso)}
                    className="font-semibold text-[#3B6AF7] hover:underline dark:text-blue-400"
                  >
                    + Planifier ce jour
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedDayIso(null)}
                  className="font-semibold text-slate-500 hover:text-[#0A2540] dark:text-slate-400 dark:hover:text-white"
                >
                  Tout afficher
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right: Campaign & Flash Sale Validity Agenda */}
        <div className="xl:col-span-5 flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-[#0A2540] dark:text-slate-100">
              Validité des campagnes ({filteredPromotions.length})
            </h3>
            <span className="text-[11px] font-medium text-slate-400 tabular-nums">
              Réf. {formatDateFr(todayIso)}
            </span>
          </div>

          {filteredPromotions.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-[#E2E8F0] p-6 text-center dark:border-slate-700">
              <p className="text-xs font-semibold text-[#0A2540] dark:text-slate-200">
                Aucune opération promotionnelle pour cette sélection.
              </p>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Ajustez le filtre ou planifiez une nouvelle campagne marketing / vente flash.
              </p>
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                {(selectedDayIso || kindFilter !== 'all' || statusFilter !== 'all') && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedDayIso(null);
                      setKindFilter('all');
                      setStatusFilter('all');
                    }}
                    className="tb-dash-outline-btn px-3 py-1.5 text-xs"
                  >
                    Réinitialiser les filtres
                  </button>
                )}
                {canManage && (
                  <button
                    type="button"
                    onClick={() => openCreateForm(selectedDayIso ?? todayIso)}
                    className="tb-dash-pill-active px-3.5 py-1.5 text-xs font-semibold"
                  >
                    + Créer une promotion
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="max-h-[450px] space-y-2.5 overflow-y-auto pr-1">
              {filteredPromotions.map((promo) => {
                const lifecycle = getPromoCampaignStatus(promo, todayIso);
                const meta = LIFECYCLE_META[lifecycle];
                const editable = canEditPromo(promo);
                const storeSummary =
                  promo.storeIds.length === 0
                    ? 'Toutes boutiques'
                    : promo.storeIds.map((sid) => storeNameMap.get(sid)?.split(' ')[0] || sid).join(', ');

                return (
                  <div
                    key={promo.id}
                    className="rounded-2xl border border-[#E8EDF5] bg-white p-3.5 transition-colors hover:border-[#DBEAFE] dark:border-slate-800 dark:bg-slate-900/90 dark:hover:border-slate-700"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          {promo.kind === 'flash_sale' ? (
                            <Zap className="h-3.5 w-3.5 shrink-0 text-[#EA580C] dark:text-orange-400" />
                          ) : (
                            <CalendarDays className="h-3.5 w-3.5 shrink-0 text-[#3B6AF7] dark:text-blue-400" />
                          )}
                          <p className="truncate font-display text-xs font-bold text-[#0A2540] dark:text-slate-100">
                            {promo.title}
                          </p>
                        </div>

                        {/* Unboxed typographic metadata (Zero-Pill discipline) */}
                        <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="font-semibold text-[#0A2540] dark:text-slate-200">
                            {promo.kind === 'flash_sale' ? 'Vente flash' : 'Campagne'}
                          </span>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span className="font-semibold text-[#2563EB] dark:text-blue-400">
                            {promo.discountLabel}
                          </span>
                          {promo.promoCode && (
                            <>
                              <span className="mx-1.5" aria-hidden="true">·</span>
                              <span className="font-mono font-semibold text-[#0A2540] dark:text-slate-200">
                                {promo.promoCode}
                              </span>
                            </>
                          )}
                        </p>

                        <p className="mt-1 flex items-center gap-1.5 text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                          <Clock className="h-3 w-3 shrink-0" />
                          <span>
                            {formatDateFr(promo.startDate)} → {formatDateFr(promo.endDate)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{storeSummary}</span>
                        </p>
                      </div>

                      <span className={`shrink-0 text-[11px] font-bold ${meta.textCls}`}>
                        {meta.label}
                      </span>
                    </div>

                    {editable && (
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#F1F5F9] pt-2.5 text-[11px] font-semibold dark:border-slate-800">
                        <div className="flex flex-wrap items-center gap-3">
                          <button
                            type="button"
                            onClick={() => openEditForm(promo)}
                            className="inline-flex items-center gap-1 text-[#2563EB] hover:underline dark:text-blue-400"
                          >
                            <Edit3 className="h-3 w-3" />
                            Modifier dates
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleExtendValidity(promo, 3)}
                            className="text-slate-600 hover:text-[#0A2540] hover:underline dark:text-slate-300 dark:hover:text-white"
                          >
                            +3j validité
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleToggleActive(promo)}
                            className="inline-flex items-center gap-1 text-slate-600 hover:text-[#0A2540] hover:underline dark:text-slate-300 dark:hover:text-white"
                          >
                            {promo.active ? (
                              <>
                                <PauseCircle className="h-3 w-3 text-[#D97706]" />
                                Pause
                              </>
                            ) : (
                              <>
                                <PlayCircle className="h-3 w-3 text-[#16A34A]" />
                                Activer
                              </>
                            )}
                          </button>
                        </div>

                        {confirmDeleteId === promo.id ? (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void handleDelete(promo)}
                              className="text-[#DC2626] hover:underline dark:text-red-400"
                            >
                              Confirmer
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="text-slate-400 hover:text-slate-600"
                            >
                              Annuler
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(promo.id)}
                            aria-label={`Supprimer ${promo.title}`}
                            className="inline-flex items-center gap-1 text-slate-400 hover:text-[#DC2626] dark:hover:text-red-400"
                          >
                            <Trash2 className="h-3 w-3" />
                            Supprimer
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
