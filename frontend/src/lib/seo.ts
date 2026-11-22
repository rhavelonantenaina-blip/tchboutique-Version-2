import { getEffectiveVariantPrice } from '../../../shared/rules.ts';
import type { CatalogSnapshot } from '../../../shared/types.ts';
import type { AppRoute } from './router.ts';

function setMetaTag(selector: string, attrName: string, attrValue: string, content: string) {
  let el = document.head.querySelector(selector) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function setCanonical(url: string) {
  let link = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', url);
}

function setJsonLd(data: Record<string, unknown> | Record<string, unknown>[]) {
  let script = document.head.querySelector('#tb-jsonld') as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement('script');
    script.id = 'tb-jsonld';
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(data);
}

export function applyRouteSeo(route: AppRoute, snapshot: CatalogSnapshot | null): void {
  if (typeof document === 'undefined') return;
  const origin = window.location.origin;
  const currentUrl = `${origin}${window.location.pathname}`;

  let title = 'TechBoutique — Marketplace Multi-Boutiques Madagascar';
  let description =
    'Achetez en ligne auprès de 6 boutiques locales vérifiées à Madagascar : informatique, réseau, mode, chaussures et formations digitales. Retrait local ou livraison rapide.';
  let jsonLd: Record<string, unknown> | Record<string, unknown>[] = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'TechBoutique Madagascar',
    url: origin,
    potentialAction: {
      '@type': 'SearchAction',
      target: `${origin}/recherche/{search_term_string}`,
      'query-input': 'required name=search_term_string',
    },
  };

  if (route.view === 'product' && snapshot) {
    const product = snapshot.products.find((p) => p.id === route.id);
    const store = product ? snapshot.stores.find((s) => s.id === product.storeId) : undefined;
    const category = product ? snapshot.categories.find((c) => c.id === product.categoryId) : undefined;
    const variants = snapshot.variants.filter((v) => v.productId === route.id && v.status === 'active');

    if (product && store) {
      const prices = variants.map((v) => getEffectiveVariantPrice(v));
      const minPrice = prices.length ? Math.min(...prices) : product.price;
      const inStock =
        product.type !== 'physical' ||
        snapshot.stock.some((st) => st.productId === product.id && st.available > 0);

      title = `${product.name} — ${store.name} | TechBoutique`;
      description = `${product.shortDescription || product.description}`.slice(0, 155);
      jsonLd = [
        {
          '@context': 'https://schema.org',
          '@type': 'Product',
          name: product.name,
          image: product.images[0] || store.image,
          description: product.description,
          sku: product.sku,
          brand: { '@type': 'Brand', name: product.brand },
          offers: {
            '@type': 'Offer',
            priceCurrency: 'MGA',
            price: minPrice,
            availability: inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
            seller: { '@type': 'Organization', name: store.name },
            url: currentUrl,
          },
          aggregateRating: {
            '@type': 'AggregateRating',
            ratingValue: product.rating ?? 4.7,
            reviewCount: Math.max(1, product.reviewCount ?? 4),
          },
        },
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Accueil', item: `${origin}/` },
            {
              '@type': 'ListItem',
              position: 2,
              name: category?.name || 'Catalogue',
              item: `${origin}/catalogue`,
            },
            { '@type': 'ListItem', position: 3, name: product.name, item: currentUrl },
          ],
        },
      ];
    }
  } else if (route.view === 'store' && snapshot) {
    const store = snapshot.stores.find((s) => s.slug === route.slug);
    if (store) {
      title = `${store.name} (${store.city}) — Boutique vérifiée | TechBoutique`;
      description = `${store.description} Retrait Click & Collect et livraison locale à ${store.city}.`;
      jsonLd = {
        '@context': 'https://schema.org',
        '@type': 'Store',
        name: store.name,
        description: store.description,
        address: store.address || store.city,
        telephone: store.phone,
        url: currentUrl,
      };
    }
  } else if (route.view === 'b2b') {
    title = 'Espace Achats Pro B2B & Demandes de Devis (RFQ) | TechBoutique';
    description =
      'Comparez les devis de boutiques locales vérifiées pour vos achats en volume, négociez les conditions et convertissez votre devis en commande B2B.';
  } else if (route.view === 'guides') {
    title = 'Guides d’achat & Conseils Équipement | TechBoutique Madagascar';
    description =
      'Guides pratiques pour choisir un ordinateur portable professionnel, un réseau Wi-Fi d’entreprise, vos baskets urbaines ou vos ressources digitales.';
  } else if (route.view === 'local_city') {
    const cityName =
      route.citySlug === 'fianarantsoa'
        ? 'Fianarantsoa'
        : route.citySlug === 'antananarivo'
          ? 'Antananarivo'
          : route.citySlug;
    title = `Acheter à ${cityName} — Boutiques locales & Click & Collect | TechBoutique`;
    description = `Découvrez les boutiques vérifiées et produits disponibles en stock local à ${cityName} avec livraison rapide et retrait en boutique.`;
    jsonLd = {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: `Boutiques et produits disponibles à ${cityName}`,
      description,
      url: currentUrl,
    };
  } else if (route.view === 'catalog') {
    title = route.promoOnly
      ? 'Promotions & Offres Spéciales | TechBoutique Madagascar'
      : 'Catalogue Multi-Boutiques | TechBoutique Madagascar';
  } else if (route.view === 'stores') {
    title = 'Annuaire des 6 Boutiques Vérifiées | TechBoutique Madagascar';
  } else if (route.view === 'compare') {
    title = 'Comparateur de produits & spécifications techniques | TechBoutique';
    description =
      'Comparez jusqu’à 3 produits côte à côte : prix, disponibilité, garantie et spécifications techniques détaillées.';
  }

  document.title = title;
  setMetaTag('meta[name="description"]', 'name', 'description', description);
  setMetaTag('meta[property="og:title"]', 'property', 'og:title', title);
  setMetaTag('meta[property="og:description"]', 'property', 'og:description', description);
  setMetaTag('meta[property="og:url"]', 'property', 'og:url', currentUrl);
  setMetaTag('meta[name="twitter:title"]', 'name', 'twitter:title', title);
  setMetaTag('meta[name="twitter:description"]', 'name', 'twitter:description', description);
  setCanonical(currentUrl);
  setJsonLd(jsonLd);
}
