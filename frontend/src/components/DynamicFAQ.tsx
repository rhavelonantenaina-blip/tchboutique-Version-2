import React, { useMemo, useState } from 'react';
import { ChevronDown, HelpCircle, Search, X } from 'lucide-react';
const faqJson = [
  {
    "id": "faq-1",
    "category": "Commandes & Livraison",
    "question": "Comment fonctionne le panier multi-boutiques ?",
    "answer": "Vous pouvez commander des articles provenant de nos 6 boutiques dans un seul panier. Chaque enseigne prépare son colis ou met votre retrait Click & Collect à disposition selon sa ville (Antananarivo, Fianarantsoa, etc.).",
    "tags": ["panier", "multi-boutiques", "commande", "click and collect"]
  },
  {
    "id": "faq-2",
    "category": "Commandes & Livraison",
    "question": "Quels sont les délais de livraison et options de retrait ?",
    "answer": "La livraison express à Antananarivo et Fianarantsoa est assurée sous 24 à 48h ouvrées. Le retrait Click & Collect en boutique est disponible dès 2h après validation de votre paiement.",
    "tags": ["livraison", "délai", "retrait", "express"]
  },
  {
    "id": "faq-3",
    "category": "Commandes & Livraison",
    "question": "Comment suivre l’avancement et la position de ma livraison ?",
    "answer": "Depuis votre Espace Client > Mes commandes, vous pouvez consulter la progression détaillée (Commande passée, Préparation, Expédiée, Livrée) ainsi que la carte de suivi en temps réel dès que le colis est expédié.",
    "tags": ["suivi", "carte", "expédiée", "progression", "livreur"]
  },
  {
    "id": "faq-4",
    "category": "Paiements & Factures",
    "question": "Quels modes de paiement sont acceptés sur TechBoutique ?",
    "answer": "Nous acceptons Mobile Money (MVola, Orange Money, Airtel Money), Carte Bancaire Visa/Mastercard, le paiement à la livraison sur les zones éligibles ainsi que le règlement au guichet lors du retrait en boutique.",
    "tags": ["paiement", "mvola", "orange money", "carte", "espèces"]
  },
  {
    "id": "faq-5",
    "category": "Paiements & Factures",
    "question": "Comment télécharger ma facture PDF ?",
    "answer": "Rendez-vous dans votre Espace Client > Mes commandes & retours puis cliquez sur le bouton Facture PDF à côté de la commande concernée.",
    "tags": ["facture", "pdf", "reçu", "téléchargement"]
  },
  {
    "id": "faq-6",
    "category": "Bibliothèque Numérique",
    "question": "Quand mes ebooks, licences et formations sont-ils disponibles ?",
    "answer": "Dès la confirmation du paiement, vos supports PDF, fichiers audio et modules vidéo apparaissent instantanément dans votre Bibliothèque numérique et sont consultables à tout moment.",
    "tags": ["ebook", "numérique", "formation", "licence", "pdf"]
  },
  {
    "id": "faq-7",
    "category": "Retours & SAV",
    "question": "Quel est le délai de retour et comment ouvrir un dossier SAV ?",
    "answer": "Vous disposez de 14 jours après réception pour initier un retour ou un échange depuis votre Espace Client > Mes commandes & retours, ou via le formulaire SAV de ce Centre d'aide.",
    "tags": ["retour", "remboursement", "sav", "14 jours", "échange"]
  },
  {
    "id": "faq-8",
    "category": "Retours & SAV",
    "question": "Quelle garantie s'applique sur le matériel informatique et réseau ?",
    "answer": "Tous les ordinateurs, composants et équipements réseau vendus par TechNova et InfoConnect bénéficient d'une garantie vendeur de 12 mois minimum avec diagnostic SAV local.",
    "tags": ["garantie", "informatique", "réseau", "matériel", "sav"]
  },
  {
    "id": "faq-9",
    "category": "Compte & Devis B2B",
    "question": "Comment demander un devis entreprise (RFQ) ou des tarifs par volume ?",
    "answer": "Accédez au Portail Pro / B2B pour bénéficier des paliers de prix par quantité (MOQ), ou soumettez votre liste de références via le formulaire Demander un devis ci-dessous.",
    "tags": ["b2b", "devis", "rfq", "moq", "entreprise", "volume"]
  },
  {
    "id": "faq-10",
    "category": "Compte & Devis B2B",
    "question": "Comment sauvegarder mes produits favoris pour plus tard ?",
    "answer": "Cliquez sur le cœur d’un article ou sur le bouton Favori d’une fiche produit, puis gérez votre sélection dans l’onglet Wishlist de votre Espace Client avec ajout direct au panier.",
    "tags": ["wishlist", "favoris", "panier", "compte"]
  }
];
import { normalizeSearchText } from '../../../shared/rules.ts';
import type { FaqItem } from '../../../shared/types.ts';

interface LocalFaqEntry extends FaqItem {
  tags?: string[];
}

interface DynamicFAQProps {
  title?: string;
  subtitle?: string;
}

const LOCAL_FAQ_ITEMS = faqJson as LocalFaqEntry[];

export const DynamicFAQ: React.FC<DynamicFAQProps> = ({
  title = 'Questions fréquentes',
  subtitle,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('Toutes');
  const [expandedIds, setExpandedIds] = useState<string[]>(() =>
    LOCAL_FAQ_ITEMS.length > 0 ? [LOCAL_FAQ_ITEMS[0].id] : [],
  );

  const categories = useMemo(() => {
    const unique = Array.from(new Set(LOCAL_FAQ_ITEMS.map((item) => item.category)));
    return ['Toutes', ...unique];
  }, []);

  const filteredItems = useMemo(() => {
    const normalized = normalizeSearchText(searchQuery);
    return LOCAL_FAQ_ITEMS.filter((item) => {
      if (selectedCategory !== 'Toutes' && item.category !== selectedCategory) {
        return false;
      }
      if (!normalized) return true;
      const haystack = normalizeSearchText(
        `${item.category} ${item.question} ${item.answer} ${(item.tags ?? []).join(' ')}`,
      );
      return haystack.includes(normalized);
    });
  }, [searchQuery, selectedCategory]);

  const allVisibleExpanded =
    filteredItems.length > 0 && filteredItems.every((item) => expandedIds.includes(item.id));

  function toggleItem(id: string) {
    setExpandedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function handleToggleAll() {
    if (filteredItems.length === 0) return;
    if (allVisibleExpanded) {
      setExpandedIds([]);
    } else {
      setExpandedIds(filteredItems.map((item) => item.id));
    }
  }

  function handleResetFilters() {
    setSearchQuery('');
    setSelectedCategory('Toutes');
  }

  return (
    <section aria-labelledby="dynamic-faq-heading" className="space-y-4" data-testid="dynamic-faq">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2
            id="dynamic-faq-heading"
            className="flex items-center gap-2 font-display text-xl font-bold text-[#0A2540] dark:text-slate-100"
          >
            <HelpCircle className="h-5 w-5 text-[#2563EB] dark:text-[#60A5FA]" />
            {title}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {subtitle ||
              `${filteredItems.length} question${filteredItems.length > 1 ? 's' : ''} sur ${LOCAL_FAQ_ITEMS.length} · Base locale JSON`}
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative w-full sm:w-80">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              data-testid="dynamic-faq-search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filtrer les questions (livraison, MVola, SAV...)"
              aria-label="Filtrer les questions fréquentes"
              className="w-full rounded-xl border border-[#E2E8F0] bg-white py-2.5 pl-10 pr-9 text-xs text-[#0A2540] outline-none transition-all focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-400"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Effacer la recherche FAQ"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-[#0A2540] dark:hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {filteredItems.length > 0 && (
            <button
              type="button"
              onClick={handleToggleAll}
              className="rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-xs font-semibold text-[#0A2540] whitespace-nowrap transition-colors hover:border-[#2563EB] hover:text-[#2563EB] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-[#60A5FA] dark:hover:text-[#60A5FA]"
            >
              {allVisibleExpanded ? 'Tout replier' : 'Tout déplier'}
            </button>
          )}
        </div>
      </div>

      {/* Category Filter Tabs */}
      {categories.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {categories.map((cat) => {
            const active = selectedCategory === cat;
            const count =
              cat === 'Toutes'
                ? LOCAL_FAQ_ITEMS.length
                : LOCAL_FAQ_ITEMS.filter((item) => item.category === cat).length;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-all ${
                  active
                    ? 'bg-[#2563EB] text-white shadow-[0_4px_12px_rgba(37,99,235,0.22)]'
                    : 'border border-[#E2E8F0] bg-white text-slate-600 hover:border-[#BFDBFE] hover:text-[#2563EB] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:text-[#60A5FA]'
                }`}
              >
                {cat} ({count})
              </button>
            );
          })}
        </div>
      )}

      {/* FAQ Items Grid */}
      {filteredItems.length === 0 ? (
        <div className="tb-card p-6 text-center dark:border-slate-800 dark:bg-slate-900">
          <p className="text-sm font-semibold text-[#0A2540] dark:text-slate-100">
            Aucune question ne correspond à « {searchQuery} ».
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Essayez un autre mot-clé ou réinitialisez les filtres ci-dessous.
          </p>
          <button
            type="button"
            onClick={handleResetFilters}
            className="mt-3 rounded-xl bg-[#EFF6FF] px-4 py-2 text-xs font-semibold text-[#2563EB] hover:bg-[#DBEAFE] dark:bg-slate-800 dark:text-[#60A5FA] dark:hover:bg-slate-700"
          >
            Réinitialiser les filtres FAQ
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredItems.map((item) => {
            const isOpen = expandedIds.includes(item.id);
            return (
              <div
                key={item.id}
                className={`tb-card overflow-hidden transition-all dark:border-slate-800 dark:bg-slate-900 ${
                  isOpen
                    ? 'border-[#BFDBFE] shadow-[0_6px_20px_rgba(37,99,235,0.08)] dark:border-[#3B82F6]/50'
                    : ''
                }`}
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => toggleItem(item.id)}
                  className="flex w-full items-start justify-between gap-3 p-5 text-left"
                >
                  <div>
                    <span className="inline-block rounded-md bg-[#F5F3FF] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#6D28D9] dark:bg-violet-950/60 dark:text-violet-300">
                      {item.category}
                    </span>
                    <h3 className="mt-2 font-display text-sm font-bold text-[#0A2540] dark:text-slate-100">
                      {item.question}
                    </h3>
                  </div>
                  <ChevronDown
                    className={`mt-1 h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200 ${
                      isOpen ? 'rotate-180 text-[#2563EB] dark:text-[#60A5FA]' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="border-t border-[#F1F5F9] bg-[#FAFBFD] px-5 py-3.5 dark:border-slate-800 dark:bg-slate-950/60">
                    <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {item.answer}
                    </p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
