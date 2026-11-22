import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Building2,
  Check,
  CheckCircle2,
  Columns2,
  Flag,
  Heart,
  HelpCircle,
  MessageCircle,
  PlayCircle,
  RotateCcw,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Star,
  Store as StoreIcon,
  Truck,
  X,
  Zap,
} from 'lucide-react';
import {
  calculateVolumeUnitPrice,
  categorySupportsSizes,
  formatAriary,
  getEffectiveVariantPrice,
  getVariantAvailableStock,
  searchCatalog,
  validateClothingShoeVariantSelection,
} from '../../../shared/rules.ts';
import type {
  CatalogSnapshot,
  Product,
  ProductQuestion,
  ProductReview,
  ProductVariant,
  PublicClientAccount,
  Store,
} from '../../../shared/types.ts';
import { apiRequest } from '../lib/api.ts';
import { useStoreTheme } from '../hooks/useStoreTheme.ts';
import { ProductReviewsSection } from './ProductReviewsSection.tsx';
import { StoreManagerChatWidget } from './StoreManagerChatWidget.tsx';
import { YouMayAlsoLikeSection } from './YouMayAlsoLikeSection.tsx';

interface ProductDetailViewProps {
  snapshot: CatalogSnapshot;
  productId: string;
  favoriteProductIds: string[];
  compareProductIds?: string[];
  clientAccount: PublicClientAccount | null;
  onToggleFavorite: (productId: string) => void;
  onToggleCompare?: (productId: string) => void;
  onOpenCompare?: () => void;
  onBack: () => void;
  onOpenStore: (slug: string) => void;
  onOpenProduct: (id: string) => void;
  onOpenAccount: () => void;
  onOpenB2B?: (productId: string) => void;
  onAddToCart: (product: Product, variant: ProductVariant, store: Store, qty: number, openDrawer?: boolean) => void;
}

export const ProductDetailView: React.FC<ProductDetailViewProps> = ({
  snapshot,
  productId,
  favoriteProductIds,
  compareProductIds = [],
  clientAccount,
  onToggleFavorite,
  onToggleCompare,
  onOpenCompare,
  onBack,
  onOpenStore,
  onOpenProduct,
  onOpenAccount,
  onOpenB2B,
  onAddToCart,
}) => {
  const product = snapshot.products.find((p) => p.id === productId);
  const store = product ? snapshot.stores.find((s) => s.id === product.storeId) : undefined;
  const category = product ? snapshot.categories.find((c) => c.id === product.categoryId) : undefined;
  const variants = useMemo(
    () => snapshot.variants.filter((v) => v.productId === productId && v.status === 'active'),
    [snapshot.variants, productId],
  );
  const stockByVariant = useMemo(
    () => new Map(snapshot.stock.map((s) => [s.variantId, s])),
    [snapshot.stock],
  );

  const requiresSizeColor = useMemo(
    () => (product ? categorySupportsSizes(product.categoryId, snapshot.categories) : false),
    [product, snapshot.categories],
  );

  const uniqueColors = useMemo(
    () => Array.from(new Set(variants.map((v) => v.color).filter(Boolean))),
    [variants],
  );
  const uniqueSizes = useMemo(
    () => Array.from(new Set(variants.map((v) => v.size).filter((s): s is string => Boolean(s)))),
    [variants],
  );

  const [selectedVariantId, setSelectedVariantId] = useState<string>(variants[0]?.id ?? '');
  const [selectedColor, setSelectedColor] = useState<string>('');
  const [selectedSize, setSelectedSize] = useState<string>('');
  const [selectedImageIdx, setSelectedImageIdx] = useState<number>(0);
  const [previewMode, setPreviewMode] = useState<'image' | 'video'>('image');
  const [qty, setQty] = useState<number>(1);
  const [addedNotice, setAddedNotice] = useState(false);
  const [shareNotice, setShareNotice] = useState(false);
  const [shareToast, setShareToast] = useState<{ visible: boolean; ok: boolean; url: string }>({
    visible: false,
    ok: true,
    url: '',
  });
  const shareTimerRef = useRef<number | null>(null);
  const [alertSaved, setAlertSaved] = useState(false);

  const [selectedOfferStoreId, setSelectedOfferStoreId] = useState<string>('');
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('Information produit incomplète');
  const [reportDetails, setReportDetails] = useState('');
  const [reportStatus, setReportStatus] = useState<string | null>(null);

  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [questions, setQuestions] = useState<ProductQuestion[]>([]);
  const [hasPurchasedProduct, setHasPurchasedProduct] = useState(false);
  const [alreadyReviewedProduct, setAlreadyReviewedProduct] = useState(false);
  const [activeInfoTab, setActiveInfoTab] = useState<'specs' | 'qa'>('specs');

  // Q&A form & store manager floating chat
  const [qaAuthor, setQaAuthor] = useState(clientAccount?.name || '');
  const [qaText, setQaText] = useState('');
  const [qaStatus, setQaStatus] = useState<string | null>(null);
  const [chatOpen, setChatOpen] = useState(false);

  useEffect(() => {
    setSelectedVariantId(variants[0]?.id ?? '');
    setSelectedColor('');
    setSelectedSize('');
    setSelectedImageIdx(0);
    setPreviewMode('image');
    setQty(1);
    setQaStatus(null);
    setReportOpen(false);
    setReportStatus(null);
    setAlertSaved(false);
    setChatOpen(false);
    setSelectedOfferStoreId(product?.storeId ?? '');
    void apiRequest<{
      reviews: ProductReview[];
      questions: ProductQuestion[];
      hasPurchased?: boolean;
      alreadyReviewed?: boolean;
    }>(`/public/products/${encodeURIComponent(productId)}/community`)
      .then((res) => {
        setReviews(res.reviews);
        setQuestions(res.questions);
        setHasPurchasedProduct(Boolean(res.hasPurchased));
        setAlreadyReviewedProduct(Boolean(res.alreadyReviewed));
      })
      .catch(() => undefined);
  }, [productId, variants, product?.storeId]);

  useEffect(() => {
    if (!clientAccount) {
      setHasPurchasedProduct(false);
      setAlreadyReviewedProduct(false);
      return;
    }
    void apiRequest<{ hasPurchased: boolean; alreadyReviewed: boolean }>(
      `/client/products/${encodeURIComponent(productId)}/review-eligibility`,
    )
      .then((res) => {
        setHasPurchasedProduct(res.hasPurchased);
        setAlreadyReviewedProduct(res.alreadyReviewed);
      })
      .catch(() => undefined);
  }, [clientAccount, productId]);

  useEffect(() => {
    if (requiresSizeColor && selectedColor && selectedSize) {
      const matched = variants.find((v) => v.color === selectedColor && v.size === selectedSize);
      if (matched) setSelectedVariantId(matched.id);
    }
  }, [requiresSizeColor, selectedColor, selectedSize, variants]);

  useEffect(() => {
    if (clientAccount?.name && !qaAuthor) {
      setQaAuthor(clientAccount.name);
    }
  }, [clientAccount, qaAuthor]);

  const productOffers = useMemo(
    () => (snapshot.offers ?? []).filter((o) => o.productId === productId),
    [snapshot.offers, productId],
  );

  const complementaryProducts = useMemo(() => {
    if (!product?.complementaryProductIds?.length) return [];
    const all = searchCatalog(snapshot, { pageSize: 150 }).items;
    return all.filter((i) => product.complementaryProductIds!.includes(i.product.id));
  }, [snapshot, product]);

  const similarProducts = useMemo(() => {
    if (!product || !category) return [];
    const res = searchCatalog(snapshot, {
      categorySlug: category.slug,
      pageSize: 6,
      hideOutOfStock: snapshot.settings.hideOutOfStock,
    });
    const list = res.items.filter((i) => i.product.id !== product.id).slice(0, 4);
    if (list.length >= 2) return list;
    const storeRes = searchCatalog(snapshot, {
      storeSlug: store?.slug,
      pageSize: 5,
    });
    return storeRes.items.filter((i) => i.product.id !== product.id).slice(0, 4);
  }, [snapshot, product, category, store]);

  const activeVariant = variants.find((v) => v.id === selectedVariantId) ?? variants[0];
  const activeOffer = productOffers.find((o) => o.storeId === selectedOfferStoreId) ?? productOffers[0];
  const displayStore =
    snapshot.stores.find((s) => s.id === (activeOffer?.storeId || store?.id)) ?? store;
  const displayStoreTheme = useStoreTheme({
    store: displayStore ?? null,
    categories: snapshot.categories,
    category: category ?? null,
  });

  if (!product || !store || !category || !displayStore || variants.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-6 py-16 text-center">
        <h2 className="font-display text-xl font-bold text-[#0A2540]">Produit introuvable ou indisponible</h2>
        <button
          type="button"
          onClick={onBack}
          className="tb-active-btn mt-4 rounded-xl px-5 py-2.5 text-sm font-semibold"
        >
          Retour au catalogue
        </button>
      </div>
    );
  }

  const available = getVariantAvailableStock(activeVariant, product, stockByVariant);
  const isDigital = product.type === 'digital' || product.type === 'service';
  const baseEffectivePrice = getEffectiveVariantPrice(activeVariant);
  const effectivePrice =
    activeOffer && activeOffer.storeId !== store.id
      ? activeOffer.promoPrice ?? activeOffer.price
      : baseEffectivePrice;
  const hasPromo = effectivePrice < activeVariant.price;
  const discountPct = hasPromo
    ? Math.round(((activeVariant.price - effectivePrice) / activeVariant.price) * 100)
    : product.discountPercent ?? 0;

  const variantCheck = validateClothingShoeVariantSelection(
    product.categoryId,
    snapshot.categories,
    selectedColor,
    selectedSize,
  );

  const volumeCalc = calculateVolumeUnitPrice(effectivePrice, qty, product.volumeTiers);

  const isFav = favoriteProductIds.includes(product.id);
  const galleryImages = product.images.length ? product.images : [store.image];
  const ratingValue = product.rating ?? 4.6;
  const reviewTotal = Math.max(reviews.length, product.reviewCount ?? reviews.length);

  useEffect(() => {
    return () => {
      if (shareTimerRef.current !== null) {
        window.clearTimeout(shareTimerRef.current);
      }
    };
  }, []);

  async function handleCopyShareLink() {
    const shareUrl = window.location.href;
    let copied = false;

    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(shareUrl);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied) {
      try {
        const tempInput = document.createElement('textarea');
        tempInput.value = shareUrl;
        tempInput.setAttribute('readonly', '');
        tempInput.style.position = 'fixed';
        tempInput.style.opacity = '0';
        document.body.appendChild(tempInput);
        tempInput.select();
        copied = document.execCommand('copy');
        document.body.removeChild(tempInput);
      } catch {
        copied = false;
      }
    }

    if (shareTimerRef.current !== null) {
      window.clearTimeout(shareTimerRef.current);
    }

    setShareNotice(copied);
    setShareToast({ visible: true, ok: copied, url: shareUrl });

    shareTimerRef.current = window.setTimeout(() => {
      setShareNotice(false);
      setShareToast((prev) => ({ ...prev, visible: false }));
    }, 3200);
  }

  async function handleSubmitReport(e: React.FormEvent) {
    e.preventDefault();
    setReportStatus(null);
    try {
      await apiRequest('/public/reports', {
        method: 'POST',
        body: JSON.stringify({
          targetType: 'product',
          targetId: product!.id,
          reason: reportReason,
          details: reportDetails,
          reporterContact: clientAccount?.email || clientAccount?.phone,
        }),
      });
      setReportDetails('');
      setReportStatus('Signalement enregistré et transmis à la modération TechBoutique.');
    } catch (err) {
      setReportStatus(err instanceof Error ? err.message : 'Erreur lors du signalement.');
    }
  }

  async function handleSubmitQuestion(e: React.FormEvent) {
    e.preventDefault();
    setQaStatus(null);
    try {
      const res = await apiRequest<{ question: ProductQuestion }>(`/public/products/${product!.id}/questions`, {
        method: 'POST',
        body: JSON.stringify({
          authorName: qaAuthor,
          question: qaText,
        }),
      });
      setQuestions((prev) => [res.question, ...prev]);
      setQaText('');
      setQaStatus('Question transmise à la boutique vendeuse.');
    } catch (err) {
      setQaStatus(err instanceof Error ? err.message : 'Impossible d’envoyer la question.');
    }
  }

  return (
    <div style={displayStoreTheme.cssVars} className="mx-auto max-w-[1280px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="store-themed-text inline-flex items-center gap-1.5 text-sm font-semibold hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Retour au catalogue
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAlertSaved((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-all ${
              alertSaved
                ? 'border-[#16A34A]/40 bg-emerald-50 text-[#16A34A]'
                : 'border-[#E2E8F0] bg-white text-[#0A2540] hover:bg-[#EFF6FF]'
            }`}
          >
            <Bell className="h-3.5 w-3.5" />
            {alertSaved ? 'Alerte prix/stock active' : 'Alerte prix & stock'}
          </button>
          <button
            type="button"
            onClick={() => onToggleFavorite(product.id)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all duration-[180ms] ${
              isFav
                ? 'border-[#DC2626]/30 bg-red-50 text-[#DC2626]'
                : 'border-[#E2E8F0] bg-white text-[#0A2540] hover:bg-[#EFF6FF]'
            }`}
          >
            <Heart className={`h-3.5 w-3.5 ${isFav ? 'fill-[#DC2626]' : ''}`} />
            {isFav ? 'Dans vos favoris' : 'Favori'}
          </button>
          {onToggleCompare && (
            <button
              type="button"
              onClick={() => onToggleCompare(product.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all duration-[180ms] ${
                compareProductIds.includes(product.id)
                  ? 'border-[#2563EB]/40 bg-[#EFF6FF] text-[#2563EB] dark:border-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                  : 'border-[#E2E8F0] bg-white text-[#0A2540] hover:bg-[#EFF6FF] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Columns2 className="h-3.5 w-3.5" />
              {compareProductIds.includes(product.id) ? 'Dans le comparateur' : 'Comparer'}
            </button>
          )}
          {onOpenCompare && compareProductIds.length > 0 && (
            <button
              type="button"
              onClick={onOpenCompare}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-3 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
            >
              Voir comparateur ({compareProductIds.length}/3)
            </button>
          )}
          <button
            type="button"
            data-testid="share-product-button"
            onClick={handleCopyShareLink}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all duration-[180ms] ${
              shareNotice
                ? 'border-[#16A34A]/40 bg-emerald-50 text-[#16A34A] dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'border-[#E2E8F0] bg-white text-[#0A2540] hover:bg-[#EFF6FF] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {shareNotice ? <Check className="h-3.5 w-3.5 text-[#16A34A] dark:text-emerald-400" /> : <Share2 className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#60A5FA]" />}
            {shareNotice ? 'Lien copié' : 'Partager'}
          </button>
          <button
            type="button"
            onClick={() => setReportOpen((v) => !v)}
            className="inline-flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-slate-500 hover:text-[#DC2626]"
          >
            <Flag className="h-3.5 w-3.5" />
            Signaler
          </button>
        </div>
      </div>

      {reportOpen && (
        <form onSubmit={handleSubmitReport} className="mb-6 tb-card border-[#F97316]/30 bg-orange-50/40 p-4 space-y-3 text-xs">
          <p className="font-bold text-[#0A2540]">Signaler une anomalie sur cette fiche produit</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-2"
            >
              <option value="Information produit incomplète">Information produit incomplète</option>
              <option value="Prix ou stock erroné">Prix ou stock erroné</option>
              <option value="Contrefaçon ou description trompeuse">Description trompeuse</option>
            </select>
            <input
              type="text"
              placeholder="Précisions complémentaires (optionnel)"
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 sm:col-span-2"
            />
          </div>
          {reportStatus && <p className="font-semibold text-[#16A34A]">{reportStatus}</p>}
          <div className="flex gap-2">
            <button type="submit" className="rounded-xl bg-[#0A2540] px-4 py-1.5 font-semibold text-white">
              Envoyer le signalement
            </button>
            <button
              type="button"
              onClick={() => setReportOpen(false)}
              className="rounded-xl border border-[#E2E8F0] bg-white px-4 py-1.5 font-semibold"
            >
              Fermer
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left: Image Gallery & Interactive Video/Preview */}
        <div className="space-y-4 lg:col-span-7">
          <div className="tb-card overflow-hidden">
            {previewMode === 'video' ? (
              <div className="relative flex aspect-[4/3] w-full flex-col items-center justify-center bg-[#061A2C] p-8 text-center text-white">
                <PlayCircle className="h-14 w-14 text-[#FACC15]" />
                <p className="mt-4 font-display text-lg font-bold">
                  {product.videoPreviewLabel || `Aperçu démonstration · ${product.name}`}
                </p>
                <p className="mt-2 max-w-md text-sm text-[#DBEAFE]">
                  {isDigital
                    ? 'Aperçu des chapitres, supports PDF et séquences vidéo disponibles immédiatement après achat.'
                    : `Contrôle qualité ${displayStore.name} · Finitions et accessoires inclus vérifiés avant expédition.`}
                </p>
                <button
                  type="button"
                  onClick={() => setPreviewMode('image')}
                  className="mt-5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
                >
                  Revenir aux photos
                </button>
              </div>
            ) : (
              <div className="relative aspect-[4/3] w-full bg-[#F1F5F9]">
                <img
                  src={galleryImages[selectedImageIdx] || store.image}
                  alt={product.name}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                {hasPromo && discountPct > 0 && (
                  <span className="store-themed-bar absolute top-4 left-4 rounded-xl px-3 py-1 text-xs font-bold text-white shadow">
                    -{discountPct}% Promo
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {galleryImages.map((img, idx) => (
              <button
                key={`${img}-${idx}`}
                type="button"
                onClick={() => {
                  setSelectedImageIdx(idx);
                  setPreviewMode('image');
                }}
                style={
                  previewMode === 'image' && selectedImageIdx === idx
                    ? {
                        borderColor: 'var(--store-border-strong)',
                        boxShadow: '0 0 0 2px var(--store-ring)',
                      }
                    : undefined
                }
                className={`h-16 w-20 overflow-hidden rounded-xl border transition-all ${
                  previewMode === 'image' && selectedImageIdx === idx
                    ? ''
                    : 'border-[#E2E8F0] opacity-80 hover:opacity-100'
                }`}
              >
                <img src={img} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
              </button>
            ))}
            <button
              type="button"
              onClick={() => setPreviewMode('video')}
              className={`inline-flex h-16 items-center gap-2 rounded-xl border px-4 text-xs font-semibold transition-all ${
                previewMode === 'video'
                  ? 'store-themed-btn border-transparent'
                  : 'border-[#E2E8F0] bg-white text-[#0A2540] hover:bg-[#F8FAFC]'
              }`}
            >
              <PlayCircle className="h-4 w-4 text-[#FACC15]" />
              Aperçu vidéo / démo
            </button>
          </div>

          {/* Multi-boutique Offer Comparator */}
          {productOffers.length > 0 && (
            <div className="tb-card store-themed-border p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-bold text-[#0A2540]">
                  Boutiques qui proposent ce produit ({productOffers.length})
                </h2>
                <span className="text-[11px] font-semibold text-[#16A34A]">
                  Comparatif vendeurs vérifiés
                </span>
              </div>
              <div className="space-y-2">
                {productOffers.map((offer) => {
                  const offerPrice = offer.promoPrice ?? offer.price;
                  const isSelected = displayStore.id === offer.storeId;
                  return (
                    <div
                      key={offer.id}
                      className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 text-xs ${
                        isSelected ? 'store-themed-soft' : 'border-[#E2E8F0] bg-white'
                      }`}
                    >
                      <div>
                        <p className="flex items-center gap-1.5 font-bold text-[#0A2540]">
                          {offer.storeName}
                          {offer.verified && (
                            <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#16A34A]">
                              <ShieldCheck className="h-3.5 w-3.5" />
                              Vérifiée
                            </span>
                          )}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {offer.storeCity} · Expédition {offer.dispatchDays} j. · Rép. {offer.responseRate}% ·{' '}
                          {offer.deliveryFee === 0 ? 'Port offert' : `Port ${formatAriary(offer.deliveryFee)}`}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="text-right">
                          <p className="font-bold tabular-nums text-[#0A2540]">{formatAriary(offerPrice)}</p>
                          <p className="text-[11px] text-slate-500">{offer.stock} dispo.</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedOfferStoreId(offer.storeId)}
                          className={`rounded-lg px-3 py-1.5 text-[11px] font-semibold ${
                            isSelected
                              ? 'store-themed-btn'
                              : 'border border-[#E2E8F0] text-[#0A2540] hover:bg-[#F8FAFC]'
                          }`}
                        >
                          {isSelected ? 'Sélectionnée' : 'Choisir'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right: Buy Box */}
        <div className="lg:col-span-5">
          <div className="tb-card store-themed-border sticky top-20 overflow-hidden">
            <div className="store-themed-bar h-1.5 w-full" />
            <div className="p-6">
            <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500">
              <span>
                {product.brand} · {category.name}
              </span>
              <button
                type="button"
                onClick={() => document.getElementById('avis-clients')?.scrollIntoView({ behavior: 'smooth' })}
                className="inline-flex items-center gap-1 font-semibold text-[#0A2540] hover:text-[#2563EB]"
              >
                <Star className="h-3.5 w-3.5 fill-[#FACC15] text-[#FACC15]" />
                {ratingValue.toFixed(1)} ({reviewTotal} avis)
              </button>
            </div>

            <h1 className="mt-2 font-display text-2xl font-bold text-[#0A2540]">{product.name}</h1>
            <p className="mt-1 text-sm text-slate-600">{product.shortDescription || product.description}</p>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => onOpenStore(displayStore.slug)}
                className={`inline-flex items-center gap-1.5 text-xs font-semibold hover:underline ${displayStoreTheme.tagTextClass}`}
              >
                <StoreIcon className="h-3.5 w-3.5" />
                {displayStoreTheme.shortTag} · Vendu par {displayStore.name} ({displayStore.city})
                {displayStore.verified && ' · Vérifiée'}
              </button>
              <button
                type="button"
                onClick={() => setChatOpen(true)}
                data-testid="open-store-chat-inline"
                className="store-themed-text inline-flex items-center gap-1 text-xs font-semibold hover:underline whitespace-nowrap shrink-0"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                Contacter le responsable
              </button>
            </div>

            <div className="mt-4 border-y border-[#E2E8F0] py-4">
              <div className="flex flex-wrap items-baseline gap-3">
                <p className="text-3xl font-bold tabular-nums text-[#0A2540]">
                  {formatAriary(volumeCalc.unitPrice)}
                </p>
                {hasPromo && (
                  <>
                    <span className="text-base text-slate-400 line-through tabular-nums">
                      {formatAriary(activeVariant.price)}
                    </span>
                    <span className="rounded-lg bg-[#6D28D9]/10 px-2 py-0.5 text-xs font-bold text-[#6D28D9]">
                      -{discountPct}%
                    </span>
                  </>
                )}
              </div>
              {volumeCalc.appliedTier && (
                <p className="mt-1 text-xs font-semibold text-[#16A34A]">
                  Tarif volume appliqué (≥ {volumeCalc.appliedTier.minQty} unités)
                </p>
              )}
              <p className="mt-1 text-xs text-slate-500">
                TVA {product.tvaRate}% incluse · Réf. <span className="font-mono">{product.reference}</span>
              </p>
            </div>

            {/* Mandatory Color + Size/Pointure Selection for Fashion & Footwear */}
            {requiresSizeColor ? (
              <div className="mt-4 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#0A2540]">
                    1. Couleur * :{' '}
                    <span className={selectedColor ? 'store-themed-text' : 'text-[#F97316]'}>
                      {selectedColor || 'À sélectionner'}
                    </span>
                  </label>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {uniqueColors.map((col) => (
                      <button
                        key={col}
                        type="button"
                        onClick={() => setSelectedColor(col)}
                        className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all ${
                          selectedColor === col
                            ? 'store-themed-active-pill'
                            : 'border-[#E2E8F0] bg-white text-[#0A2540] hover:bg-[#F8FAFC]'
                        }`}
                      >
                        {col}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#0A2540]">
                    2. Taille / Pointure * :{' '}
                    <span className={selectedSize ? 'store-themed-text' : 'text-[#F97316]'}>
                      {selectedSize || 'À sélectionner'}
                    </span>
                  </label>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {uniqueSizes.map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setSelectedSize(sz)}
                        className={`min-w-[44px] rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all ${
                          selectedSize === sz
                            ? 'store-themed-active-pill'
                            : 'border-[#E2E8F0] bg-white text-[#0A2540] hover:bg-[#F8FAFC]'
                        }`}
                      >
                        {sz}
                      </button>
                    ))}
                  </div>
                </div>

                {!variantCheck.valid && (
                  <p className="rounded-xl border border-[#F97316]/30 bg-orange-50 px-3 py-2 text-[11px] font-semibold text-[#F97316]">
                    {variantCheck.reason}
                  </p>
                )}

                <p className="text-xs text-slate-500">
                  SKU : <span className="font-mono">{activeVariant.sku}</span> · Code-barres :{' '}
                  <span className="font-mono">{activeVariant.barcode}</span>
                </p>
              </div>
            ) : (
              /* Standard non-sized Variants */
              <div className="mt-4 space-y-2.5">
                <label className="block text-xs font-semibold text-[#0A2540]">
                  Variante : <span className="store-themed-text">{activeVariant.name}</span>
                </label>
                <div className="flex flex-wrap gap-2">
                  {variants.map((v) => {
                    const vStock = getVariantAvailableStock(v, product, stockByVariant);
                    const vPrice = getEffectiveVariantPrice(v);
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setSelectedVariantId(v.id)}
                        className={`rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-all duration-[180ms] ${
                          v.id === activeVariant.id
                            ? 'store-themed-active-pill'
                            : 'border-[#E2E8F0] bg-white text-[#0A2540] hover:bg-[#F8FAFC]'
                        }`}
                      >
                        <div>{v.name}</div>
                        <div className="mt-0.5 text-[11px] font-normal text-slate-500 tabular-nums">
                          {formatAriary(vPrice)} · {isDigital ? 'Illimité' : `${vStock} en stock`}
                        </div>
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs text-slate-500">
                  SKU : <span className="font-mono">{activeVariant.sku}</span> · Code-barres :{' '}
                  <span className="font-mono">{activeVariant.barcode}</span>
                </p>
              </div>
            )}

            <div className="mt-4 flex items-center justify-between text-xs">
              <span className="font-medium text-slate-600">Disponibilité variante</span>
              <span
                className={`font-semibold tabular-nums ${
                  isDigital
                    ? 'text-[#6D28D9]'
                    : available <= 0
                      ? 'text-[#DC2626]'
                      : available <= 5
                        ? 'text-[#F97316]'
                        : 'text-[#16A34A]'
                }`}
              >
                {isDigital
                  ? 'Accès numérique immédiat'
                  : available > 0
                    ? `${available} unité(s) en stock`
                    : 'Rupture de stock'}
              </span>
            </div>

            {/* Qty + Add to cart + Buy now */}
            <div className="mt-5 flex items-center gap-2.5">
              <input
                type="number"
                min={1}
                max={isDigital ? 20 : Math.max(1, available)}
                value={qty}
                onChange={(e) => setQty(Math.max(1, Number(e.target.value)))}
                aria-label="Quantité"
                className="w-16 rounded-xl border border-[#E2E8F0] px-2.5 py-2.5 text-center text-sm font-semibold tabular-nums"
              />
              <button
                type="button"
                disabled={(!isDigital && available <= 0) || !variantCheck.valid}
                onClick={() => {
                  onAddToCart(product, activeVariant, displayStore, qty, false);
                  setAddedNotice(true);
                  window.setTimeout(() => setAddedNotice(false), 1800);
                }}
                className="store-themed-btn flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold disabled:opacity-40 sm:text-sm"
              >
                {addedNotice ? <Check className="h-4 w-4" /> : <ShoppingBag className="h-4 w-4" />}
                {addedNotice ? 'Ajouté !' : 'Ajouter au panier'}
              </button>
              <button
                type="button"
                disabled={(!isDigital && available <= 0) || !variantCheck.valid}
                onClick={() => onAddToCart(product, activeVariant, displayStore, qty, true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0A2540] px-4 py-2.5 text-xs font-semibold text-white transition-all hover:bg-[#061A2C] disabled:opacity-40 sm:text-sm"
              >
                <Zap className="h-4 w-4 text-[#FACC15]" />
                Acheter
              </button>
            </div>

            {/* B2B Volume Tiers Box */}
            {product.volumeTiers && product.volumeTiers.length > 0 && (
              <div className="store-themed-soft mt-4 rounded-2xl border p-3.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-bold text-[#0A2540]">
                    <Building2 className="store-themed-text h-3.5 w-3.5" />
                    Tarifs dégressifs B2B (MOQ)
                  </span>
                  {onOpenB2B && (
                    <button
                      type="button"
                      onClick={() => onOpenB2B(product.id)}
                      className="store-themed-text font-semibold hover:underline"
                    >
                      Demander un devis lot →
                    </button>
                  )}
                </div>
                <div className="mt-2 grid grid-cols-3 gap-2 text-[11px]">
                  {product.volumeTiers.map((tier) => (
                    <div key={tier.minQty} className="rounded-lg bg-white px-2 py-1.5 text-center">
                      <p className="text-slate-500">≥ {tier.minQty} u.</p>
                      <p className="font-bold tabular-nums text-[#0A2540]">{formatAriary(tier.unitPrice)}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Guarantees & Delivery/Warranty/Return */}
            <div className="store-themed-soft mt-5 space-y-2.5 rounded-2xl border p-4 text-xs text-slate-600">
              <div className="flex items-start gap-2.5">
                <Truck className="store-themed-text mt-0.5 h-4 w-4 shrink-0" />
                <span>{product.deliveryEstimate || 'Livraison rapide ou retrait en boutique.'}</span>
              </div>
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#16A34A]" />
                <span>{activeOffer?.warranty || product.warranty || 'Garantie boutique TechBoutique.'}</span>
              </div>
              <div className="flex items-start gap-2.5">
                <RotateCcw className="store-themed-text mt-0.5 h-4 w-4 shrink-0" />
                <span>{activeOffer?.returnPolicy || product.returnPolicy || 'Retours acceptés sous 14 jours.'}</span>
              </div>
            </div>
            </div>
          </div>
        </div>
      </div>

      {/* Detailed Description, Specs, Digital Syllabus & Q&A */}
      <section className="tb-card store-themed-border mt-12 p-6 sm:p-8">
        <div className="store-themed-border flex flex-wrap gap-2 border-b pb-4">
          {[
            { id: 'specs', label: 'Description & Caractéristiques' },
            { id: 'qa', label: `Questions / Réponses (${questions.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveInfoTab(tab.id as 'specs' | 'qa')}
              className={`rounded-xl px-4 py-2 text-xs font-semibold transition-all ${
                activeInfoTab === tab.id
                  ? 'store-themed-btn'
                  : 'border border-[#E2E8F0] bg-white text-[#0A2540] hover:bg-[#F8FAFC]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeInfoTab === 'specs' && (
          <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-6">
              <h2 className="font-display text-lg font-bold text-[#0A2540]">Présentation détaillée</h2>
              <p className="text-sm leading-relaxed text-slate-600">{product.description}</p>
              {product.digitalModules && product.digitalModules.length > 0 && (
                <div className="rounded-2xl border border-[#DBEAFE] bg-[#EFF6FF] p-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#2563EB]">
                    Contenus inclus dans votre Bibliothèque Numérique
                  </h3>
                  <ul className="mt-3 space-y-2">
                    {product.digitalModules.map((mod) => (
                      <li key={mod.id} className="flex items-center justify-between text-xs text-[#0A2540]">
                        <span className="font-medium">{mod.title}</span>
                        <span className="text-slate-500">
                          {mod.format.toUpperCase()} · {mod.durationLabel}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="lg:col-span-6">
              <h2 className="font-display text-lg font-bold text-[#0A2540]">Caractéristiques techniques & attributs</h2>
              <dl className="mt-4 divide-y divide-[#E2E8F0] rounded-2xl border border-[#E2E8F0]">
                {(product.specs ?? []).map((sp) => (
                  <div key={sp.label} className="flex justify-between gap-4 px-4 py-3 text-xs">
                    <dt className="font-medium text-slate-500">{sp.label}</dt>
                    <dd className="font-semibold text-[#0A2540]">{sp.value}</dd>
                  </div>
                ))}
                {Object.entries(product.attributes).map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4 px-4 py-3 text-xs">
                    <dt className="capitalize font-medium text-slate-500">{k}</dt>
                    <dd className="font-semibold text-[#0A2540]">{v}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        )}

        {activeInfoTab === 'qa' && (
          <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              {questions.length === 0 ? (
                <p className="text-sm text-slate-500">Aucune question posée pour cet article. Posez votre question ci-contre.</p>
              ) : (
                questions.map((qa) => (
                  <div key={qa.id} className="rounded-2xl border border-[#E2E8F0] p-4">
                    <p className="text-sm font-bold text-[#0A2540]">Q : {qa.question}</p>
                    <p className="mt-1 text-xs text-slate-400">
                      Par {qa.authorName} · {new Date(qa.createdAt).toLocaleDateString('fr-FR')}
                    </p>
                    {qa.answer ? (
                      <div className="store-themed-soft mt-3 rounded-xl border p-3 text-xs text-[#0A2540]">
                        <span className="store-themed-text font-bold">{qa.answeredBy || store.name} :</span> {qa.answer}
                      </div>
                    ) : (
                      <p className="mt-2 text-xs font-medium text-[#F97316]">En attente de réponse du vendeur.</p>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="lg:col-span-5">
              <form onSubmit={handleSubmitQuestion} className="store-themed-border rounded-2xl border bg-[#F8FAFC] p-5 space-y-3">
                <h3 className="flex items-center gap-2 font-display text-sm font-bold text-[#0A2540]">
                  <HelpCircle className="store-themed-text h-4 w-4" />
                  Poser une question à {store.name}
                </h3>
                <input
                  type="text"
                  placeholder="Votre nom"
                  value={qaAuthor}
                  onChange={(e) => setQaAuthor(e.target.value)}
                  required
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs"
                />
                <textarea
                  rows={3}
                  placeholder="Compatibilité, disponibilité, garantie..."
                  value={qaText}
                  onChange={(e) => setQaText(e.target.value)}
                  required
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs"
                />
                {qaStatus && <p className="text-xs font-medium text-[#16A34A]">{qaStatus}</p>}
                <button type="submit" className="store-themed-btn w-full rounded-xl px-4 py-2 text-xs font-semibold">
                  Envoyer la question
                </button>
              </form>
            </div>
          </div>
        )}
      </section>

      {/* Dedicated Client Reviews Component */}
      <ProductReviewsSection
        product={product}
        reviews={reviews}
        clientAccount={clientAccount}
        hasPurchased={hasPurchasedProduct}
        alreadyReviewed={alreadyReviewedProduct}
        onReviewSubmitted={(rev) => {
          setReviews((prev) => [rev, ...prev]);
          setAlreadyReviewedProduct(true);
        }}
        onOpenAccount={onOpenAccount}
      />

      {/* Complementary Cross-Sell Products */}
      {complementaryProducts.length > 0 && (
        <section className="mt-12">
          <h2 className="font-display text-xl font-bold text-[#0A2540]">
            Produits complémentaires fréquemment associés
          </h2>
          <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {complementaryProducts.map((comp) => (
              <div key={comp.product.id} className="tb-card tb-card-hover flex flex-col overflow-hidden">
                <button
                  type="button"
                  onClick={() => onOpenProduct(comp.product.id)}
                  className="aspect-[4/3] w-full overflow-hidden bg-[#F1F5F9]"
                >
                  <img
                    src={comp.product.images[0] || comp.store.image}
                    alt={comp.product.name}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </button>
                <div className="flex flex-1 flex-col p-4">
                  <p className="truncate text-xs text-slate-500">
                    {comp.product.brand} · {comp.store.name}
                  </p>
                  <button
                    type="button"
                    onClick={() => onOpenProduct(comp.product.id)}
                    className="mt-1 text-left font-display text-sm font-bold text-[#0A2540] hover:text-[#2563EB]"
                  >
                    {comp.product.name}
                  </button>
                  <p className="mt-auto pt-3 text-sm font-bold tabular-nums text-[#2563EB]">
                    {formatAriary(comp.minPrice)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Similar Products */}
      {similarProducts.length > 0 && (
        <section className="mt-12">
          <h2 className="font-display text-xl font-bold text-[#0A2540]">Produits similaires recommandés</h2>
          <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {similarProducts.map((sim) => (
              <div key={sim.product.id} className="tb-card tb-card-hover flex flex-col overflow-hidden">
                <button
                  type="button"
                  onClick={() => onOpenProduct(sim.product.id)}
                  className="aspect-[4/3] w-full overflow-hidden bg-[#F1F5F9]"
                >
                  <img
                    src={sim.product.images[0] || sim.store.image}
                    alt={sim.product.name}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </button>
                <div className="flex flex-1 flex-col p-4">
                  <p className="truncate text-xs text-slate-500">
                    {sim.product.brand} · {sim.store.name}
                  </p>
                  <button
                    type="button"
                    onClick={() => onOpenProduct(sim.product.id)}
                    className="mt-1 text-left font-display text-sm font-bold text-[#0A2540] hover:text-[#2563EB]"
                  >
                    {sim.product.name}
                  </button>
                  <p className="mt-auto pt-3 text-sm font-bold tabular-nums text-[#0A2540]">
                    {formatAriary(sim.minPrice)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Section « Vous aimerez aussi » basée sur catégorie et tags */}
      <YouMayAlsoLikeSection
        snapshot={snapshot}
        currentProduct={product}
        currentCategory={category}
        onOpenProduct={onOpenProduct}
        onAddToCart={onAddToCart}
      />

      {/* Toast confirmation for Share action */}
      {shareToast.visible && (
        <div
          data-testid="share-toast"
          role="status"
          aria-live="polite"
          className="fixed right-4 bottom-20 z-50 flex max-w-sm items-start gap-3 rounded-2xl border border-[#16A34A]/30 bg-white px-4 py-3.5 shadow-[0_12px_32px_rgba(6,26,44,0.18)] dark:border-emerald-700/60 dark:bg-slate-900"
        >
          <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#16A34A] dark:bg-emerald-950/70 dark:text-emerald-400">
            <CheckCircle2 className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-[#0A2540] dark:text-slate-100">
              {shareToast.ok
                ? 'Lien copié dans le presse-papiers !'
                : 'Impossible d’accéder automatiquement au presse-papiers'}
            </p>
            <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
              {shareToast.url}
            </p>
          </div>
          <button
            type="button"
            aria-label="Fermer la notification"
            onClick={() => setShareToast((prev) => ({ ...prev, visible: false }))}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-[#0A2540] dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Floating Direct Store Manager Chat Window (Local State Simulation) */}
      <StoreManagerChatWidget
        store={displayStore}
        product={product}
        variant={activeVariant}
        effectivePrice={volumeCalc.unitPrice}
        availableStock={available}
        isDigital={isDigital}
        clientAccount={clientAccount}
        isOpen={chatOpen}
        onToggleOpen={setChatOpen}
      />
    </div>
  );
};
