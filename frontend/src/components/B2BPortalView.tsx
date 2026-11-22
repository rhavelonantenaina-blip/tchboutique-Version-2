import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  Layers,
  MessageSquare,
  PackageCheck,
  Send,
  ShieldCheck,
  Truck,
  WifiOff,
} from 'lucide-react';
import { calculateVolumeUnitPrice, formatAriary } from '../../../shared/rules.ts';
import type {
  B2BRfqRequest,
  CatalogSnapshot,
  Order,
  OrderFrequency,
  PublicClientAccount,
} from '../../../shared/types.ts';
import { useOnlineStatus } from '../hooks/useOnlineStatus.ts';
import { apiRequest } from '../lib/api.ts';

interface B2BPortalViewProps {
  snapshot: CatalogSnapshot;
  clientAccount: PublicClientAccount | null;
  initialProductId?: string;
  onNavigate: (url: string) => void;
  onOrderConverted: (order: Order) => void;
}

export const B2BPortalView: React.FC<B2BPortalViewProps> = ({
  snapshot,
  clientAccount,
  initialProductId,
  onNavigate,
  onOrderConverted,
}) => {
  const [rfqs, setRfqs] = useState<B2BRfqRequest[]>([]);
  const [selectedRfqId, setSelectedRfqId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const isOnline = useOnlineStatus();

  // RFQ creation form
  const [companyOrName, setCompanyOrName] = useState(clientAccount?.name || '');
  const [contact, setContact] = useState(clientAccount?.email || clientAccount?.phone || '');
  const [productId, setProductId] = useState(initialProductId || '');
  const [categoryName, setCategoryName] = useState('Matériel Informatique & Réseau');
  const [quantity, setQuantity] = useState(10);
  const [specifications, setSpecifications] = useState('');
  const [targetBudget, setTargetBudget] = useState('');
  const [desiredLeadTimeDays, setDesiredLeadTimeDays] = useState(5);
  const [deliveryLocation, setDeliveryLocation] = useState('Antananarivo');
  const [frequency, setFrequency] = useState<OrderFrequency>('ponctuelle');
  const [attachmentName, setAttachmentName] = useState('');

  // Negotiation reply input
  const [replyBody, setReplyBody] = useState('');
  const [convertingOfferId, setConvertingOfferId] = useState<string | null>(null);

  const volumeProducts = useMemo(
    () => snapshot.products.filter((p) => p.volumeTiers && p.volumeTiers.length > 0),
    [snapshot.products],
  );

  const loadRfqs = useCallback(async () => {
    try {
      const res = await apiRequest<{ rfqs: B2BRfqRequest[] }>('/public/b2b/quotes');
      setRfqs(res.rfqs);
      if (!selectedRfqId && res.rfqs.length > 0) {
        setSelectedRfqId(res.rfqs[0].id);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [selectedRfqId]);

  useEffect(() => {
    void loadRfqs();
  }, [loadRfqs]);

  useEffect(() => {
    if (initialProductId) {
      setProductId(initialProductId);
      const found = snapshot.products.find((p) => p.id === initialProductId);
      if (found) {
        const cat = snapshot.categories.find((c) => c.id === found.categoryId);
        if (cat) setCategoryName(cat.name);
      }
    }
  }, [initialProductId, snapshot.products, snapshot.categories]);

  const activeRfq = rfqs.find((r) => r.id === selectedRfqId) ?? rfqs[0];

  async function handleSubmitRfq(e: React.FormEvent) {
    e.preventDefault();
    if (!isOnline) {
      setFeedback({ ok: false, msg: 'Vous êtes hors-ligne. Impossible de soumettre un devis sans connexion internet.' });
      return;
    }
    setFeedback(null);
    try {
      const res = await apiRequest<{ rfq: B2BRfqRequest }>('/public/b2b/quotes', {
        method: 'POST',
        body: JSON.stringify({
          companyOrName,
          contact,
          productId: productId || undefined,
          categoryName,
          quantity: Number(quantity),
          specifications,
          targetBudget: targetBudget ? Number(targetBudget) : undefined,
          desiredLeadTimeDays: Number(desiredLeadTimeDays),
          deliveryLocation,
          frequency,
          attachmentName: attachmentName || undefined,
        }),
      });
      setRfqs((prev) => [res.rfq, ...prev]);
      setSelectedRfqId(res.rfq.id);
      setSpecifications('');
      setAttachmentName('');
      setFeedback({
        ok: true,
        msg: `Demande ${res.rfq.rfqNumber} transmise ! ${res.rfq.offers.length} proposition(s) tarifaire(s) pré-chiffrée(s) reçue(s).`,
      });
    } catch (err) {
      setFeedback({ ok: false, msg: err instanceof Error ? err.message : 'Erreur lors de la soumission.' });
    }
  }

  async function handleSendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!isOnline) {
      setFeedback({ ok: false, msg: 'Connexion requise pour envoyer un message de négociation.' });
      return;
    }
    if (!activeRfq || !replyBody.trim()) return;
    setFeedback(null);
    try {
      const res = await apiRequest<{ rfq: B2BRfqRequest }>(`/public/b2b/quotes/${activeRfq.id}/messages`, {
        method: 'POST',
        body: JSON.stringify({
          senderRole: 'buyer',
          senderName: companyOrName || clientAccount?.name || activeRfq.companyOrName,
          body: replyBody,
        }),
      });
      setRfqs((prev) => prev.map((r) => (r.id === res.rfq.id ? res.rfq : r)));
      setReplyBody('');
    } catch (err) {
      setFeedback({ ok: false, msg: err instanceof Error ? err.message : 'Erreur lors de l’envoi.' });
    }
  }

  async function handleConvertQuote(rfq: B2BRfqRequest, offerId: string) {
    if (!isOnline) {
      setFeedback({ ok: false, msg: 'Vous êtes hors-ligne. Impossible de convertir un devis en commande B2B.' });
      return;
    }
    setConvertingOfferId(offerId);
    setFeedback(null);
    try {
      const res = await apiRequest<{ order: Order; rfq: B2BRfqRequest }>(
        `/public/b2b/quotes/${rfq.id}/accept/${offerId}`,
        {
          method: 'POST',
          body: JSON.stringify({
            idempotencyKey: `b2b-${rfq.id}-${offerId}`,
            customerName: rfq.companyOrName,
            customerPhone: rfq.contact,
            customerEmail: clientAccount?.email,
          }),
        },
      );
      setRfqs((prev) => prev.map((r) => (r.id === res.rfq.id ? res.rfq : r)));
      onOrderConverted(res.order);
      setFeedback({
        ok: true,
        msg: `Devis converti en commande B2B ${res.order.orderNumber} (${formatAriary(res.order.totalAmount)}). Consultable dans Commandes.`,
      });
    } catch (err) {
      setFeedback({ ok: false, msg: err instanceof Error ? err.message : 'Erreur de conversion.' });
    } finally {
      setConvertingOfferId(null);
    }
  }

  return (
    <div className="tb-dash-canvas min-h-[calc(100vh-65px)] px-3 py-6 sm:px-6 lg:px-8">
      <div className="tb-dash-shell mx-auto max-w-[1360px] p-4 sm:p-7 space-y-6">
        {/* Top Capsule Workspace Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E8EDF5] pb-5">
          <div className="flex items-center gap-2.5 shrink-0">
            <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#3B6AF7] text-white shadow-[0_6px_16px_rgba(59,106,247,0.28)]">
              <Building2 className="h-4 w-4" />
            </span>
            <span className="font-display text-base font-bold tracking-tight text-[#0A2540] whitespace-nowrap">
              Portail Pro B2B
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-full bg-[#F3F6FB] p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => document.getElementById('b2b-moq')?.scrollIntoView({ behavior: 'smooth' })}
              className="tb-dash-pill-active whitespace-nowrap px-4 py-1.5"
            >
              Tarifs MOQ ({volumeProducts.length})
            </button>
            <button
              type="button"
              onClick={() => document.getElementById('rfq-form')?.scrollIntoView({ behavior: 'smooth' })}
              className="whitespace-nowrap rounded-full px-4 py-1.5 text-slate-600 hover:bg-white hover:text-[#0A2540]"
            >
              Publier un devis
            </button>
            <button
              type="button"
              onClick={() => document.getElementById('b2b-rfqs')?.scrollIntoView({ behavior: 'smooth' })}
              className="whitespace-nowrap rounded-full px-4 py-1.5 text-slate-600 hover:bg-white hover:text-[#0A2540]"
            >
              Devis actifs ({rfqs.length})
            </button>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('/compte')}
            className="tb-dash-outline-btn whitespace-nowrap px-4 py-2 text-xs"
          >
            Mon espace client
          </button>
        </div>

        {/* Greeting & Bento Spotlight Row */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0A2540] sm:text-[32px]">
            Espace B2B, <span className="text-[#3B6AF7]">{clientAccount?.name || 'Entreprise'}!</span>
          </h1>
          <button
            type="button"
            onClick={() => document.getElementById('rfq-form')?.scrollIntoView({ behavior: 'smooth' })}
            className="tb-dash-pill-active whitespace-nowrap px-5 py-2.5 text-xs font-semibold"
          >
            + Nouveau devis RFQ
          </button>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
          <div className="tb-dash-spotlight flex flex-col justify-between p-5">
            <div className="flex items-center justify-between">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white dark:bg-white text-[#3B6AF7] dark:text-[#3B6AF7]">
                <Building2 className="h-4 w-4" />
              </span>
              <span className="rounded-full bg-white dark:bg-white px-3 py-1 text-[11px] font-bold text-[#2563EB] dark:text-[#2563EB]">
                Sourcing Madagascar
              </span>
            </div>
            <div className="mt-4">
              <h2 className="font-display text-base font-bold text-white">Appels d’offres &amp; Lots</h2>
              <p className="mt-1 text-xs leading-relaxed text-[#DBEAFE]">
                Comparez les propositions de nos boutiques vérifiées et convertissez en commande pro en 1 clic.
              </p>
            </div>
          </div>

          <div className="tb-dash-card p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Tarifs dégressifs MOQ</span>
              <Layers className="h-4 w-4 text-[#3B6AF7]" />
            </div>
            <p className="mt-3 font-display text-2xl font-bold tabular-nums text-[#0A2540]">Dès 5 unités</p>
            <p className="mt-1 text-xs text-slate-500">{volumeProducts.length} références éligibles en gros</p>
          </div>

          <div className="tb-dash-card p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Conformité fiscale</span>
              <ShieldCheck className="h-4 w-4 text-[#16A34A]" />
            </div>
            <p className="mt-3 font-display text-2xl font-bold text-[#0A2540]">Facture TVA 20%</p>
            <p className="mt-1 text-xs text-slate-500">NIF / STAT entreprise pris en charge</p>
          </div>

          <div className="tb-dash-card p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Logistique dédiée</span>
              <Truck className="h-4 w-4 text-[#3B6AF7]" />
            </div>
            <p className="mt-3 font-display text-2xl font-bold text-[#0A2540]">24h – 48h</p>
            <p className="mt-1 text-xs text-slate-500">Antananarivo, Fianarantsoa &amp; régions</p>
          </div>
        </div>

        {!isOnline && (
          <div className="flex items-center gap-2 rounded-2xl border border-red-300 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200">
            <WifiOff className="h-4 w-4 shrink-0" />
            <span>Mode hors-ligne actif : la soumission de devis et la conversion en commande B2B sont suspendues.</span>
          </div>
        )}

        {feedback && (
          <div
            className={`rounded-2xl border px-4 py-3 text-xs font-semibold ${
              feedback.ok
                ? 'border-[#16A34A]/30 bg-emerald-50 text-[#16A34A]'
                : 'border-[#DC2626]/30 bg-red-50 text-[#DC2626]'
            }`}
          >
            {feedback.msg}
          </div>
        )}

        {/* Volume Pricing Eligible Products */}
        <section id="b2b-moq">
          <div className="mb-4 flex items-end justify-between">
            <div>
              <h2 className="font-display text-xl font-bold text-[#0A2540]">
                Articles avec grille tarifaire par volume (MOQ)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Cliquez sur un article pour pré-remplir une demande de devis ou négocier un lot sur mesure.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {volumeProducts.slice(0, 6).map((prod) => {
              const store = snapshot.stores.find((s) => s.id === prod.storeId);
              const bestTier = calculateVolumeUnitPrice(prod.price, 25, prod.volumeTiers);
              return (
                <div key={prod.id} className="tb-dash-card tb-dash-card-hover flex flex-col p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-semibold text-[#6D28D9]">
                        {store?.name} · {store?.city}
                      </p>
                      <button
                        type="button"
                        onClick={() => onNavigate(`/produit/${prod.id}`)}
                        className="mt-0.5 text-left font-display text-sm font-bold text-[#0A2540] hover:text-[#2563EB]"
                      >
                        {prod.name}
                      </button>
                    </div>
                    <span className="shrink-0 rounded-full bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-bold text-[#3B6AF7]">
                      Dès {prod.volumeTiers?.[0]?.minQty ?? 5} u.
                    </span>
                  </div>
                  <div className="mt-3 space-y-1 rounded-2xl bg-[#F8FAFC] p-3 text-[11px]">
                    <div className="flex justify-between text-slate-500">
                      <span>Prix unitaire standard</span>
                      <span className="tabular-nums">{formatAriary(prod.price)}</span>
                    </div>
                    {(prod.volumeTiers ?? []).map((tier) => (
                      <div key={tier.minQty} className="flex justify-between font-semibold text-[#0A2540]">
                        <span>Lot ≥ {tier.minQty} unités</span>
                        <span className="tabular-nums text-[#16A34A]">{formatAriary(tier.unitPrice)} / u.</span>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setProductId(prod.id);
                      setQuantity(prod.volumeTiers?.[0]?.minQty ?? 10);
                      document.getElementById('rfq-form')?.scrollIntoView({ behavior: 'smooth' });
                    }}
                    className="tb-dash-outline-btn mt-3 px-3 py-2 text-xs"
                  >
                    Demander un devis (dès {formatAriary(bestTier.unitPrice)}/u.)
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* Main Split: RFQ Form + Active Comparison & Negotiation */}
        <div id="b2b-rfqs" className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Structured RFQ Form */}
          <div id="rfq-form" className="lg:col-span-5">
            <form onSubmit={handleSubmitRfq} className="tb-dash-card p-6 space-y-4">
            <div className="flex items-center gap-2 border-b border-[#E2E8F0] pb-3">
              <FileSpreadsheet className="h-5 w-5 text-[#2563EB]" />
              <div>
                <h2 className="font-display text-base font-bold text-[#0A2540]">
                  Publier une demande de devis (RFQ)
                </h2>
                <p className="text-[11px] text-slate-500">
                  Réponse comparative de boutiques locales vérifiées.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                type="text"
                required
                placeholder="Entreprise / Organisation *"
                value={companyOrName}
                onChange={(e) => setCompanyOrName(e.target.value)}
                className="rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs text-[#0A2540]"
              />
              <input
                type="text"
                required
                placeholder="Contact (Email / Tél) *"
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                className="rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs text-[#0A2540]"
              />
            </div>

            <div className="space-y-2">
              <label className="block text-[11px] font-semibold text-slate-600">
                Produit catalogue concerné (optionnel)
              </label>
              <select
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#0A2540]"
              >
                <option value="">Demande multi-références / sur cahier des charges</option>
                {snapshot.products.slice(0, 60).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({formatAriary(p.price)})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">Quantité totale *</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={quantity}
                  onChange={(e) => setQuantity(Math.max(1, Number(e.target.value)))}
                  className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs font-semibold tabular-nums"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">Budget indicatif (Ar)</label>
                <input
                  type="number"
                  min={0}
                  placeholder="Ex: 15000000"
                  value={targetBudget}
                  onChange={(e) => setTargetBudget(e.target.value)}
                  className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">Délai (jours)</label>
                <input
                  type="number"
                  min={1}
                  value={desiredLeadTimeDays}
                  onChange={(e) => setDesiredLeadTimeDays(Math.max(1, Number(e.target.value)))}
                  className="w-full rounded-xl border border-[#E2E8F0] px-2.5 py-2 text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">Lieu livraison</label>
                <select
                  value={deliveryLocation}
                  onChange={(e) => setDeliveryLocation(e.target.value)}
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-2.5 py-2 text-xs"
                >
                  <option value="Antananarivo">Antananarivo</option>
                  <option value="Fianarantsoa">Fianarantsoa</option>
                  <option value="Autre région Madagascar">Autre région</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">Fréquence</label>
                <select
                  value={frequency}
                  onChange={(e) => setFrequency(e.target.value as OrderFrequency)}
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-2.5 py-2 text-xs"
                >
                  <option value="ponctuelle">Ponctuelle</option>
                  <option value="mensuelle">Mensuelle</option>
                  <option value="trimestrielle">Trimestrielle</option>
                </select>
              </div>
            </div>

            <textarea
              rows={3}
              required
              placeholder="Spécifications techniques attendues (configurations, garantie, facturation NIF/STAT, modalités de livraison)..."
              value={specifications}
              onChange={(e) => setSpecifications(e.target.value)}
              className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs text-[#0A2540]"
            />

            <div className="flex items-center gap-2 rounded-xl border border-dashed border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs">
              <FileText className="h-4 w-4 text-[#6D28D9]" />
              <input
                type="text"
                placeholder="Nom du cahier des charges / pièce jointe (ex: devis-equipement.pdf)"
                value={attachmentName}
                onChange={(e) => setAttachmentName(e.target.value)}
                className="flex-1 bg-transparent text-xs focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={!isOnline}
              className="tb-active-btn w-full rounded-xl px-4 py-2.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50"
            >
              {!isOnline ? 'Envoi désactivé (hors-ligne)' : 'Envoyer la demande de devis (RFQ)'}
            </button>
          </form>
        </div>

        {/* Active RFQs, Competing Offers & Thread */}
        <div className="lg:col-span-7 space-y-5">
          <div className="tb-dash-card p-5">
            <h2 className="font-display text-base font-bold text-[#0A2540]">
              Demandes actives &amp; Comparateur d’offres ({rfqs.length})
            </h2>
            {loading ? (
              <p className="mt-3 text-xs text-slate-500">Chargement des devis...</p>
            ) : (
              <div className="mt-3 flex flex-wrap gap-2">
                {rfqs.map((rfq) => (
                  <button
                    key={rfq.id}
                    type="button"
                    onClick={() => setSelectedRfqId(rfq.id)}
                    className={`rounded-xl border px-3 py-2 text-left text-xs transition-all ${
                      activeRfq?.id === rfq.id
                        ? 'border-[#2563EB] bg-[#EFF6FF] font-semibold text-[#0A2540]'
                        : 'border-[#E2E8F0] bg-white text-slate-600 hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <span className="font-mono font-bold text-[#2563EB]">{rfq.rfqNumber}</span> · {rfq.companyOrName}
                    <span className="ml-2 text-[11px] text-slate-500">({rfq.quantity} u.)</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {activeRfq && (
            <div className="tb-dash-card p-6 space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E8F0] pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-bold text-[#2563EB]">{activeRfq.rfqNumber}</span>
                    <span className="rounded-lg bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-bold text-[#0A2540]">
                      {activeRfq.status === 'converted'
                        ? `Convertie → ${activeRfq.convertedOrderNumber}`
                        : `${activeRfq.offers.length} offre(s) comparée(s)`}
                    </span>
                    <span className="rounded-lg bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                      Fréquence : {activeRfq.frequency}
                    </span>
                  </div>
                  <h3 className="mt-1.5 font-display text-lg font-bold text-[#0A2540]">
                    {activeRfq.productName || activeRfq.categoryName} · {activeRfq.quantity} unités
                  </h3>
                  <p className="mt-1 text-xs text-slate-600">{activeRfq.specifications}</p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    Livraison : {activeRfq.deliveryLocation} · Délai souhaité : {activeRfq.desiredLeadTimeDays} j.
                    {activeRfq.attachmentName ? ` · Pièce : ${activeRfq.attachmentName}` : ''}
                  </p>
                </div>
                {activeRfq.targetBudget && (
                  <div className="rounded-xl bg-[#F8FAFC] px-3.5 py-2 text-right text-xs">
                    <p className="text-[11px] text-slate-500">Budget cible</p>
                    <p className="font-bold tabular-nums text-[#0A2540]">{formatAriary(activeRfq.targetBudget)}</p>
                  </div>
                )}
              </div>

              {/* Competing Supplier Offers Comparison Table */}
              <div>
                <h4 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
                  Comparaison des propositions boutiques ({activeRfq.offers.length})
                </h4>
                <div className="space-y-3">
                  {activeRfq.offers.map((offer) => {
                    const lineTotal = offer.unitPrice * activeRfq.quantity + offer.shippingFee;
                    const isAccepted = offer.status === 'accepted';
                    return (
                      <div
                        key={offer.id}
                        className={`rounded-2xl border p-4 text-xs transition-all ${
                          isAccepted
                            ? 'border-[#16A34A] bg-emerald-50/40'
                            : 'border-[#E2E8F0] bg-white'
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <p className="flex items-center gap-1.5 font-display text-sm font-bold text-[#0A2540]">
                              <CheckCircle2 className="h-4 w-4 text-[#16A34A]" />
                              {offer.storeName}
                            </p>
                            <p className="mt-1 text-slate-600">{offer.note}</p>
                          </div>
                          <div className="text-right">
                            <p className="text-base font-bold tabular-nums text-[#2563EB]">
                              {formatAriary(offer.unitPrice)} / u.
                            </p>
                            <p className="text-[11px] font-semibold text-[#0A2540] tabular-nums">
                              Total estimé : {formatAriary(lineTotal)}
                            </p>
                          </div>
                        </div>

                        <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[#E2E8F0] pt-3 text-[11px] text-slate-600 sm:grid-cols-4">
                          <span>MOQ : {offer.moq} u.</span>
                          <span>Délai : {offer.leadTimeDays} jour(s)</span>
                          <span>Port : {offer.shippingFee === 0 ? 'Offert' : formatAriary(offer.shippingFee)}</span>
                          <span>Validité : {offer.validUntil}</span>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                          <span>
                            <strong>Garantie :</strong> {offer.warranty} · <strong>Règlement :</strong>{' '}
                            {offer.paymentTerms}
                          </span>
                          {activeRfq.status !== 'converted' ? (
                            <button
                              type="button"
                              disabled={convertingOfferId === offer.id || !isOnline}
                              onClick={() => handleConvertQuote(activeRfq, offer.id)}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-[#16A34A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#15803D] disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              <PackageCheck className="h-3.5 w-3.5" />
                              {!isOnline
                                ? 'Conversion bloquée (hors-ligne)'
                                : convertingOfferId === offer.id
                                  ? 'Conversion...'
                                  : 'Convertir en commande B2B'}
                            </button>
                          ) : isAccepted ? (
                            <span className="font-bold text-[#16A34A]">
                              Offre retenue · Commande {activeRfq.convertedOrderNumber}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Direct Buyer-Seller Negotiation Thread */}
              <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3">
                <h4 className="flex items-center gap-2 text-xs font-bold text-[#0A2540]">
                  <MessageSquare className="h-4 w-4 text-[#6D28D9]" />
                  Fil de négociation acheteur / vendeur ({activeRfq.messages.length})
                </h4>
                <div className="max-h-52 space-y-2 overflow-y-auto">
                  {activeRfq.messages.map((m) => (
                    <div
                      key={m.id}
                      className={`rounded-xl p-3 text-xs ${
                        m.senderRole === 'buyer'
                          ? 'ml-6 bg-[#EFF6FF] text-[#0A2540]'
                          : 'mr-6 border border-[#E2E8F0] bg-white text-[#0A2540]'
                      }`}
                    >
                      <div className="flex justify-between text-[11px] font-semibold">
                        <span className={m.senderRole === 'buyer' ? 'text-[#2563EB]' : 'text-[#6D28D9]'}>
                          {m.senderName}
                        </span>
                        <span className="text-slate-400">
                          {new Date(m.createdAt).toLocaleDateString('fr-FR')}
                        </span>
                      </div>
                      <p className="mt-1">{m.body}</p>
                    </div>
                  ))}
                </div>
                <form onSubmit={handleSendMessage} className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Négocier le prix lot, la garantie ou l'échéance de livraison..."
                    value={replyBody}
                    onChange={(e) => setReplyBody(e.target.value)}
                    className="flex-1 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 rounded-xl bg-[#6D28D9] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5B21B6]"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Envoyer
                  </button>
                </form>
              </div>
            </div>
          )}
        </div>
      </div>
      </div>
    </div>
  );
};
