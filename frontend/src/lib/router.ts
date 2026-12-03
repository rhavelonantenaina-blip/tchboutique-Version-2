import { slugify } from '../../../shared/rules.ts';
import type { SeasonalTag, StaffRole } from '../../../shared/types.ts';

const STAFF_PORTAL_PATHS: Record<StaffRole, string> = {
  SUPERADMIN: '/superadmin',
  ADMIN: '/admin',
  MANAGER: '/manager',
  STOCK_KEEPER: '/stock',
  ACCOUNTANT: '/comptabilite',
  SUPPORT: '/support',
  SELLER: '/vendeur',
  CASHIER: '/caissier',
  LIVREUR: '/livreur',
};

const STAFF_PATH_ROLES = Object.fromEntries(
  Object.entries(STAFF_PORTAL_PATHS).map(([role, path]) => [path, role as StaffRole]),
) as Record<string, StaffRole>;

export type AppRoute =
  | { view: 'marketplace' }
  | { view: 'catalog'; promoOnly?: boolean }
  | {
      view: 'search';
      slug: string;
      storeSlug?: string;
      categorySlug?: string;
      city?: string;
      seasonalTag?: SeasonalTag;
      sort?: string;
      promoOnly?: boolean;
      page?: number;
    }
  | { view: 'stores' }
  | { view: 'store'; slug: string }
  | { view: 'product'; id: string }
  | { view: 'b2b'; productId?: string }
  | { view: 'guides' }
  | { view: 'local_city'; citySlug: string }
  | { view: 'favorites' }
  | { view: 'orders' }
  | { view: 'account'; tab?: string }
  | { view: 'suivi' }
  | { view: 'bibliotheque' }
  | { view: 'security' }
  | { view: 'compare' }
  | { view: 'help' }
  | { view: 'pos' }
  | { view: 'pricing' }
  | { view: 'login' }
  | { view: 'staff_portal'; role: StaffRole; section?: string };

export function staffPortalPath(role: StaffRole): string {
  return STAFF_PORTAL_PATHS[role];
}

export function canAccessStaffPortal(userRole: StaffRole, portalRole: StaffRole): boolean {
  return userRole === portalRole;
}

export function parseRoute(pathname: string, search: string): AppRoute {
  const cleanPath = pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(search);

  const seasonalParam = params.get('saison');
  const seasonalTag =
    seasonalParam === 'rentree' ||
    seasonalParam === 'fetes' ||
    seasonalParam === 'soldes' ||
    seasonalParam === 'local'
      ? (seasonalParam as SeasonalTag)
      : undefined;

  if (cleanPath === '/pos') return { view: 'pos' };
  if (cleanPath === '/b2b') return { view: 'b2b', productId: params.get('produit') || undefined };
  if (cleanPath === '/guides') return { view: 'guides' };
  if (cleanPath.startsWith('/acheter-a/')) {
    return { view: 'local_city', citySlug: decodeURIComponent(cleanPath.slice('/acheter-a/'.length)) };
  }
  if (cleanPath === '/compte') return { view: 'account', tab: params.get('tab') || undefined };
  if (cleanPath === '/suivi') return { view: 'suivi' };
  if (cleanPath === '/bibliotheque') return { view: 'bibliotheque' };
  if (cleanPath === '/compte/securite') return { view: 'security' };
  if (cleanPath === '/commandes') return { view: 'orders' };
  if (cleanPath === '/favoris') return { view: 'favorites' };
  if (cleanPath === '/comparateur') return { view: 'compare' };
  if (cleanPath === '/aide') return { view: 'help' };
  if (cleanPath === '/boutiques') return { view: 'stores' };
  if (cleanPath === '/catalogue') return { view: 'catalog' };
  if (cleanPath === '/promotions') return { view: 'catalog', promoOnly: true };
  for (const [basePath, role] of Object.entries(STAFF_PATH_ROLES)) {
    if (cleanPath === basePath || cleanPath.startsWith(`${basePath}/`)) {
      return {
        view: 'staff_portal',
        role,
        section: cleanPath.slice(basePath.length).replace(/^\/+/, '') || 'dashboard',
      };
    }
  }
  if (cleanPath === '/caissier') return { view: 'pos' };
  if (cleanPath === '/tarifs') return { view: 'pricing' };
  if (cleanPath === '/login') return { view: 'login' };
  if (cleanPath.startsWith('/boutique/')) {
    return { view: 'store', slug: decodeURIComponent(cleanPath.slice('/boutique/'.length)) };
  }
  if (cleanPath.startsWith('/produit/')) {
    return { view: 'product', id: decodeURIComponent(cleanPath.slice('/produit/'.length)) };
  }
  if (cleanPath.startsWith('/recherche/')) {
    return {
      view: 'search',
      slug: decodeURIComponent(cleanPath.slice('/recherche/'.length)),
      storeSlug: params.get('boutique') || undefined,
      categorySlug: params.get('categorie') || undefined,
      city: params.get('ville') || undefined,
      seasonalTag,
      sort: params.get('tri') || undefined,
      promoOnly: params.get('promo') === '1',
      page: params.get('page') ? Number(params.get('page')) : 1,
    };
  }
  if (cleanPath === '/recherche') {
    return {
      view: 'search',
      slug: '',
      storeSlug: params.get('boutique') || undefined,
      categorySlug: params.get('categorie') || undefined,
      city: params.get('ville') || undefined,
      seasonalTag,
      sort: params.get('tri') || undefined,
      promoOnly: params.get('promo') === '1',
      page: params.get('page') ? Number(params.get('page')) : 1,
    };
  }
  return { view: 'marketplace' };
}

export function buildSearchUrl(opts: {
  query?: string;
  categorySlug?: string;
  storeSlug?: string;
  city?: string;
  seasonalTag?: SeasonalTag;
  sort?: string;
  promoOnly?: boolean;
  page?: number;
}): string {
  const pathSlug = opts.query?.trim()
    ? slugify(opts.query)
    : opts.categorySlug
      ? opts.categorySlug
      : '';
  const base = pathSlug ? `/recherche/${encodeURIComponent(pathSlug)}` : '/recherche';
  const params = new URLSearchParams();
  if (opts.storeSlug) params.set('boutique', opts.storeSlug);
  if (opts.categorySlug && opts.query?.trim()) params.set('categorie', opts.categorySlug);
  if (opts.city) params.set('ville', opts.city);
  if (opts.seasonalTag) params.set('saison', opts.seasonalTag);
  if (opts.sort && opts.sort !== 'relevance') params.set('tri', opts.sort);
  if (opts.promoOnly) params.set('promo', '1');
  if (opts.page && opts.page > 1) params.set('page', String(opts.page));
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}
