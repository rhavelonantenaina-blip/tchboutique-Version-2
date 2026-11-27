import React from 'react';
import { ArrowRight, Banknote, Crown, ShieldCheck, Layers } from 'lucide-react';
import { formatAriary } from '../../../shared/rules.ts';
import {
  getSubscriptionPlanCatalog,
  SUBSCRIPTION_PLAN_CATALOG,
  type SubscriptionPlan,
} from '../../../shared/types.ts';

export function PricingView() {
  const plans = SUBSCRIPTION_PLAN_CATALOG;

  const planFeatures: Record<SubscriptionPlan, string[]> = {
    trial: [
      '1 utilisateur',
      '30 produits max',
      '50 ventes cumulées',
      'Vitrine boutique',
      'Stock simple',
      '30 jours gratuits',
    ],
    essentiel: [
      '2 utilisateurs',
      '500 produits max',
      'Ventes sans quota',
      'Vitrine boutique',
      'Caisse POS',
      'Stock & factures',
      'Gestion clients',
    ],
    professionnel: [
      '5 utilisateurs',
      '5 000 produits max',
      'Ventes sans quota',
      'Achats fournisseurs',
      'Crédits & paiements partiels',
      'Retours & livraisons',
      'Rapports avancés',
    ],
    entreprise: [
      '15 utilisateurs',
      'Catalogue illimité',
      'Ventes sans quota',
      'Multi-dépôts',
      'Rôles avancés',
      'Audit complet',
      'Support prioritaire',
    ],
  };

  const planIcons: Record<SubscriptionPlan, React.ElementType> = {
    trial: ShieldCheck,
    essentiel: Banknote,
    professionnel: Layers,
    entreprise: Crown,
  };

  return (
    <div className="min-h-screen bg-[#0A2540] text-slate-100">
      {/* Hero */}
      <div className="px-4 py-12 sm:px-6 lg:px-12 lg:py-20">
        <div className="max-w-4xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 rounded-full bg-[#5B21B6]/20 px-3 py-1 text-xs font-bold text-[#CDB6FD] mb-6">
            <Layers className="h-3 w-3" />
            Plans boutiques TechBoutique
          </div>
          <h1 className="font-display text-4xl font-bold tracking-tight mb-6 sm:text-6xl">
            Choisissez le plan{' '}
            <span className="text-[#CDB6FD]">fait pour votre boutique</span>
          </h1>
          <p className="text-lg text-slate-300 mb-10 sm:text-xl">
            Abonnement SaaS clair et prévisible. Compte acheteur toujours gratuit.
            Aucun engagement : essai, changement d’offre et suspension à tout moment.
          </p>
        </div>
      </div>

      {/* Plans grid */}
      <div className="px-4 py-12 sm:px-6 lg:px-12">
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {plans.map((plan) => {
              const cat = getSubscriptionPlanCatalog(plan.plan);
              if (!cat) return null;
              const Icon = planIcons[plan.plan];
              const isPopular = plan.plan === 'professionnel';
              const isTrial = plan.plan === 'trial';
              return (
                <div
                  key={plan.plan}
                  className={`rounded-2xl p-6 border transition-all hover:scale-[1.02] ${
                    isPopular
                      ? 'border-[#5B21B6] bg-[#0A2540]/40 shadow-[0_0_30px_rgba(91,33,182,0.15)]'
                      : 'border-slate-700 bg-[#0A2540]/20'
                  }`}
                >
                  <div className="flex items-center gap-2 mb-4">
                    <Icon className="h-5 w-5" />
                    <span className="font-display font-bold text-sm uppercase tracking-wider">
                      {cat.label}
                    </span>
                  </div>

                  {isPopular && (
                    <div className="mx-2 mb-4 inline-flex items-center rounded-full bg-[#CDB6FD] px-2 py-0.5 text-[9px] font-bold text-[#0A2540]">
                      Populaire
                    </div>
                  )}

                  <div className="mb-6">
                    <span className="font-display text-3xl font-bold">{formatAriary(cat.monthlyFee)}</span>
                    <span className="text-xs text-slate-400"> /mois</span>
                    {cat.annualFee > 0 && (
                      <div className="text-xs text-slate-500 mt-1">
                        {formatAriary(cat.annualFee)} /an
                        <span className="text-[10px] ml-1 opacity-60">(2 mois offerts)</span>
                      </div>
                    )}
                  </div>

                  <ul className="space-y-2 mb-6 text-sm text-slate-300">
                    {planFeatures[plan.plan].map((feature, idx) => (
                      <li key={idx} className="flex items-center gap-2">
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          className="h-3.5 w-3.5 text-[#16A34A]"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth="2"
                            d="M5 13l4 4L19 7"
                          />
                        </svg>
                        {feature}
                      </li>
                    ))}
                  </ul>

                  <button
                    className={`w-full py-3 rounded-xl font-bold text-sm transition-all ${
                      isTrial
                        ? 'bg-[#F59E0B] text-[#0A2540] hover:bg-[#D97706]'
                        : 'bg-[#5B21B6] text-white hover:bg-[#4C1D95]'
                    }`}
                  >
                    {isTrial ? 'Commencer l’essai gratuit' : 'Choisir ce plan'}
                    <ArrowRight className="ml-2 h-3.5 w-3.5" />
                  </button>

                  {isTrial && (
                    <p className="mt-3 text-[10px] text-slate-400 text-center">
                      30 jours offerts — Aucun paiement requis
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* FAQ */}
      <div className="px-4 py-12 sm:px-6 lg:px-12 bg-[#0A2540]/30">
        <div className="max-w-4xl mx-auto">
          <h2 className="font-display text-2xl font-bold mb-8 text-center">Questions fréquentes</h2>
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-700 p-4">
              <h3 className="font-bold text-sm mb-2">Les clients acheteurs paient-ils un abonnement ?</h3>
              <p className="text-sm text-slate-300">
                Non. Le compte acheteur est global et gratuit. Aucun abonnement ni commission Techzone sur les achats.
              </p>
            </div>
            <div className="rounded-xl border border-slate-700 p-4">
              <h3 className="font-bold text-sm mb-2">Puis-je changer de plan plus tard ?</h3>
              <p className="text-sm text-slate-300">
                Oui. La montée en gamme est activée après confirmation du paiement. La baisse de gamme s’applique au
                renouvellement, sous réserve de traitement des ressources dépassant les quotas.
              </p>
            </div>
            <div className="rounded-xl border border-slate-700 p-4">
              <h3 className="font-bold text-sm mb-2">Que se passe-t-il à la fin de l’essai ?</h3>
              <p className="text-sm text-slate-300">
                L’essai dure 30 jours. Après expiration, choisissez un plan payant pour continuer. Vos données restent
                conservées avec accès en lecture et export.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
