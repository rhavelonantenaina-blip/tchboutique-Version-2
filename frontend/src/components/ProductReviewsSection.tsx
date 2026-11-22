import React, { useMemo, useState } from 'react';
import { Lock, MessageSquare, ShieldCheck, Star } from 'lucide-react';
import type { Product, ProductReview, PublicClientAccount } from '../../../shared/types.ts';
import { apiRequest } from '../lib/api.ts';

interface ProductReviewsSectionProps {
  product: Product;
  reviews: ProductReview[];
  clientAccount: PublicClientAccount | null;
  hasPurchased: boolean;
  alreadyReviewed: boolean;
  onReviewSubmitted: (review: ProductReview) => void;
  onOpenAccount: () => void;
}

const RATING_LABELS: Record<number, string> = {
  1: 'Décevant',
  2: 'Moyen',
  3: 'Correct',
  4: 'Très bien',
  5: 'Excellent',
};

export const ProductReviewsSection: React.FC<ProductReviewsSectionProps> = ({
  product,
  reviews,
  clientAccount,
  hasPurchased,
  alreadyReviewed,
  onReviewSubmitted,
  onOpenAccount,
}) => {
  const [rating, setRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'recent' | 'highest'>('recent');

  const stats = useMemo(() => {
    const count = reviews.length;
    const avg =
      count > 0
        ? Number((reviews.reduce((sum, r) => sum + r.rating, 0) / count).toFixed(1))
        : Number((product.rating ?? 4.7).toFixed(1));

    const distribution = [5, 4, 3, 2, 1].map((stars) => {
      const n = reviews.filter((r) => r.rating === stars).length;
      const pct = count > 0 ? Math.round((n / count) * 100) : 0;
      return { stars, count: n, pct };
    });

    return { count, avg, distribution };
  }, [reviews, product.rating]);

  const displayedReviews = useMemo(() => {
    const filtered = verifiedOnly ? reviews.filter((r) => r.verifiedPurchase) : reviews;
    return [...filtered].sort((a, b) => {
      if (sortBy === 'highest') {
        if (b.rating !== a.rating) return b.rating - a.rating;
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [reviews, verifiedOnly, sortBy]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ review: ProductReview }>(`/client/products/${product.id}/reviews`, {
        method: 'POST',
        body: JSON.stringify({
          rating,
          title,
          comment,
        }),
      });
      onReviewSubmitted(res.review);
      setTitle('');
      setComment('');
      setRating(5);
      setFeedback({ type: 'success', text: 'Merci ! Votre avis « Achat vérifié » a bien été publié.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Impossible de publier votre avis.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  const activeStarValue = hoverRating ?? rating;

  return (
    <section id="avis-clients" aria-labelledby="product-reviews-heading" className="tb-card store-themed-border mt-10 p-6 sm:p-8">
      <div className="store-themed-border flex flex-wrap items-center justify-between gap-4 border-b pb-5">
        <div>
          <h2 id="product-reviews-heading" className="flex items-center gap-2 font-display text-xl font-bold text-[#0A2540]">
            <Star className="h-5 w-5 fill-[#FACC15] text-[#FACC15]" />
            Avis clients vérifiés
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Retours authentifiés des clients ayant commandé {product.name}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setVerifiedOnly((v) => !v)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              verifiedOnly
                ? 'bg-[#DCFCE7] text-[#16A34A] border border-[#86EFAC]'
                : 'border border-[#E2E8F0] bg-white text-slate-600 hover:border-[#BFDBFE]'
            }`}
          >
            Achats vérifiés uniquement
          </button>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'recent' | 'highest')}
            aria-label="Trier les avis"
            className="rounded-full border border-[#E2E8F0] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0A2540]"
          >
            <option value="recent">Plus récents</option>
            <option value="highest">Meilleures notes</option>
          </select>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left: Rating Summary + Reviews List */}
        <div className="space-y-5 lg:col-span-7">
          {/* Summary Bento Strip */}
          <div className="grid grid-cols-1 gap-4 rounded-2xl border border-[#E2E8F0] bg-[#FAFBFD] p-5 sm:grid-cols-12">
            <div className="flex flex-col justify-center sm:col-span-4 sm:border-r sm:border-[#E2E8F0] sm:pr-4">
              <div className="flex items-baseline gap-1.5">
                <span className="font-display text-3xl font-bold tabular-nums text-[#0A2540]">
                  {stats.avg.toFixed(1)}
                </span>
                <span className="text-xs font-semibold text-slate-400">/ 5</span>
              </div>
              <div className="mt-1.5 flex items-center gap-0.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <Star
                    key={star}
                    className={`h-4 w-4 ${
                      star <= Math.round(stats.avg)
                        ? 'fill-[#FACC15] text-[#FACC15]'
                        : 'text-slate-300'
                    }`}
                  />
                ))}
              </div>
              <p className="mt-1.5 text-xs font-medium text-slate-500">
                {stats.count} avis publié{stats.count > 1 ? 's' : ''}
              </p>
            </div>

            <div className="space-y-1.5 sm:col-span-8 sm:pl-2">
              {stats.distribution.map((row) => (
                <div key={row.stars} className="flex items-center gap-2.5 text-xs">
                  <span className="w-8 shrink-0 font-semibold tabular-nums text-[#0A2540]">{row.stars} ★</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#E2E8F0]">
                    <div
                      className="h-full rounded-full bg-[#FACC15] transition-all"
                      style={{ width: `${row.pct}%` }}
                    />
                  </div>
                  <span className="w-8 shrink-0 text-right tabular-nums text-slate-500">{row.count}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Review Cards */}
          {displayedReviews.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#CBD5E1] bg-[#FAFBFD] p-6 text-center">
              <p className="text-sm font-semibold text-[#0A2540]">
                {verifiedOnly
                  ? 'Aucun avis vérifié trouvé pour ce filtre.'
                  : 'Aucun avis détaillé pour le moment.'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Soyez le premier client acheteur à partager votre retour sur ce produit.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {displayedReviews.map((rev) => (
                <article
                  key={rev.id}
                  className="rounded-2xl border border-[#E2E8F0] bg-white p-4 transition-colors hover:border-[#BFDBFE]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="flex items-center gap-0.5">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <Star
                            key={star}
                            className={`h-3.5 w-3.5 ${
                              star <= rev.rating ? 'fill-[#FACC15] text-[#FACC15]' : 'text-slate-200'
                            }`}
                          />
                        ))}
                      </div>
                      <h3 className="text-sm font-bold text-[#0A2540]">{rev.title}</h3>
                    </div>
                    {rev.verifiedPurchase && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[10px] font-bold text-[#16A34A]">
                        <ShieldCheck className="h-3 w-3" />
                        Achat vérifié
                      </span>
                    )}
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-600">{rev.comment}</p>
                  <p className="mt-2.5 text-[11px] text-slate-400">
                    Par <strong className="text-slate-600">{rev.authorName}</strong> ·{' '}
                    {new Date(rev.createdAt).toLocaleDateString('fr-FR')}
                  </p>
                </article>
              ))}
            </div>
          )}
        </div>

        {/* Right: Authenticated Purchased-Product Review Submission Form */}
        <div className="lg:col-span-5">
          <div className="store-themed-border rounded-2xl border bg-[#FAFBFD] p-5 sm:p-6">
            <h3 className="flex items-center gap-2 font-display text-base font-bold text-[#0A2540]">
              <MessageSquare className="store-themed-text h-4 w-4" />
              Laisser une note &amp; un commentaire
            </h3>

            {!clientAccount ? (
              <div className="mt-4 space-y-3 text-xs text-slate-600">
                <p>
                  Connectez-vous à votre compte client pour noter et commenter les produits que vous avez achetés.
                </p>
                <button
                  type="button"
                  onClick={onOpenAccount}
                  className="store-themed-btn rounded-xl px-4 py-2.5 text-xs font-semibold"
                >
                  Me connecter pour donner mon avis
                </button>
              </div>
            ) : !hasPurchased ? (
              <div className="mt-4 rounded-2xl border border-[#E2E8F0] bg-white p-4 text-xs text-slate-600 space-y-2">
                <div className="flex items-center gap-2 font-bold text-[#0A2540]">
                  <Lock className="h-4 w-4 text-[#F97316]" />
                  Réservé aux acheteurs vérifiés
                </div>
                <p>
                  Connecté en tant que <strong>{clientAccount.name}</strong>. Vous devez avoir commandé et réglé ce produit pour pouvoir publier une note et un commentaire.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="mt-4 space-y-4">
                <div className="flex items-center justify-between rounded-xl bg-[#DCFCE7]/60 px-3 py-2 text-[11px] font-semibold text-[#16A34A]">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Achat vérifié sur votre compte
                  </span>
                  {alreadyReviewed && <span>Nouveau retour</span>}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#0A2540]">
                    Votre note ({activeStarValue}/5 — {RATING_LABELS[activeStarValue]})
                  </label>
                  <div className="mt-2 flex items-center gap-1.5" role="radiogroup" aria-label="Note de 1 à 5 étoiles">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        role="radio"
                        aria-checked={rating === star}
                        aria-label={`${star} étoile${star > 1 ? 's' : ''}`}
                        onMouseEnter={() => setHoverRating(star)}
                        onMouseLeave={() => setHoverRating(null)}
                        onClick={() => setRating(star)}
                        className="rounded-lg p-1 transition-transform hover:scale-110"
                      >
                        <Star
                          className={`h-6 w-6 ${
                            star <= activeStarValue
                              ? 'fill-[#FACC15] text-[#FACC15]'
                              : 'text-slate-300'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label htmlFor="review-title-input" className="block text-xs font-semibold text-[#0A2540]">
                    Titre de votre avis
                  </label>
                  <input
                    id="review-title-input"
                    type="text"
                    placeholder="Ex: Qualité conforme et livraison rapide"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    required
                    className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs text-[#0A2540] outline-none focus:border-[#2563EB]"
                  />
                </div>

                <div>
                  <label htmlFor="review-comment-input" className="block text-xs font-semibold text-[#0A2540]">
                    Commentaire
                  </label>
                  <textarea
                    id="review-comment-input"
                    rows={3}
                    placeholder="Partagez votre expérience avec ce produit..."
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    required
                    className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs text-[#0A2540] outline-none focus:border-[#2563EB]"
                  />
                </div>

                {feedback && (
                  <p
                    className={`rounded-xl px-3 py-2 text-xs font-semibold ${
                      feedback.type === 'success'
                        ? 'bg-emerald-50 text-[#16A34A]'
                        : 'bg-red-50 text-[#DC2626]'
                    }`}
                  >
                    {feedback.text}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="store-themed-btn w-full rounded-xl px-4 py-2.5 text-xs font-semibold disabled:opacity-60"
                >
                  {submitting ? 'Publication...' : 'Publier mon avis'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
