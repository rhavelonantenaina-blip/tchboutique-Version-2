import type { CSSProperties } from 'react';
import type { Category, Store } from '../../../shared/types.ts';

export type StoreThemeKind = 'tech' | 'fashion' | 'shoes';

export interface StoreThemeCssVars extends Record<string, string> {
  '--store-accent': string;
  '--store-accent-dark': string;
  '--store-accent-soft': string;
  '--store-border': string;
  '--store-border-strong': string;
  '--store-ring': string;
  '--store-surface': string;
  '--store-hero-from': string;
  '--store-hero-to': string;
  '--store-ink': string;
}

export interface StoreThemeConfig {
  kind: StoreThemeKind;
  universeLabel: string;
  shortTag: string;
  accentHex: string;
  secondaryHex: string;
  borderHex: string;
  softHex: string;
  barClass: string;
  tagTextClass: string;
  buttonClass: string;
  outlineButtonClass: string;
  heroGradientClass: string;
  surfaceTintClass: string;
  cssVars: CSSProperties & StoreThemeCssVars;
}

const TECH_THEME: StoreThemeConfig = {
  kind: 'tech',
  universeLabel: 'Univers Tech & Numérique',
  shortTag: 'Tech & IT',
  accentHex: '#2563EB',
  secondaryHex: '#0A2540',
  borderHex: '#BFDBFE',
  softHex: '#EFF6FF',
  barClass: 'bg-[#2563EB]',
  tagTextClass: 'text-[#2563EB]',
  buttonClass: 'bg-[#2563EB] text-white hover:bg-[#0A2540]',
  outlineButtonClass: 'border border-[#BFDBFE] text-[#2563EB] hover:bg-[#EFF6FF]',
  heroGradientClass: 'bg-gradient-to-br from-[#061A2C] via-[#0A2540] to-[#2563EB]',
  surfaceTintClass: 'bg-[#EEF2F7]',
  cssVars: {
    '--store-accent': '#2563EB',
    '--store-accent-dark': '#0A2540',
    '--store-accent-soft': '#EFF6FF',
    '--store-border': '#BFDBFE',
    '--store-border-strong': '#2563EB',
    '--store-ring': 'rgba(37, 99, 235, 0.22)',
    '--store-surface': '#EEF2F7',
    '--store-hero-from': '#061A2C',
    '--store-hero-to': '#2563EB',
    '--store-ink': '#0A2540',
  },
};

const FASHION_THEME: StoreThemeConfig = {
  kind: 'fashion',
  universeLabel: 'Mode, Pantalons & Casquettes',
  shortTag: 'Mode & Textile',
  accentHex: '#6D28D9',
  secondaryHex: '#4C1D95',
  borderHex: '#DDD6FE',
  softHex: '#F5F3FF',
  barClass: 'bg-[#6D28D9]',
  tagTextClass: 'text-[#6D28D9]',
  buttonClass: 'bg-[#6D28D9] text-white hover:bg-[#5B21B6]',
  outlineButtonClass: 'border border-[#DDD6FE] text-[#6D28D9] hover:bg-[#F5F3FF]',
  heroGradientClass: 'bg-gradient-to-br from-[#3B0764] via-[#6D28D9] to-[#8B5CF6]',
  surfaceTintClass: 'bg-[#F5F3FF]',
  cssVars: {
    '--store-accent': '#6D28D9',
    '--store-accent-dark': '#4C1D95',
    '--store-accent-soft': '#F5F3FF',
    '--store-border': '#DDD6FE',
    '--store-border-strong': '#7C3AED',
    '--store-ring': 'rgba(109, 40, 217, 0.2)',
    '--store-surface': '#FAF8FF',
    '--store-hero-from': '#3B0764',
    '--store-hero-to': '#8B5CF6',
    '--store-ink': '#1E1B4B',
  },
};

const SHOES_THEME: StoreThemeConfig = {
  kind: 'shoes',
  universeLabel: 'Chaussures & Baskets',
  shortTag: 'Sport & Sneakers',
  accentHex: '#EA580C',
  secondaryHex: '#0F172A',
  borderHex: '#FED7AA',
  softHex: '#FFF7ED',
  barClass: 'bg-[#EA580C]',
  tagTextClass: 'text-[#EA580C]',
  buttonClass: 'bg-[#EA580C] text-white hover:bg-[#C2410C]',
  outlineButtonClass: 'border border-[#FED7AA] text-[#EA580C] hover:bg-[#FFF7ED]',
  heroGradientClass: 'bg-[#0F172A]',
  surfaceTintClass: 'bg-[#FFF7ED]',
  cssVars: {
    '--store-accent': '#EA580C',
    '--store-accent-dark': '#C2410C',
    '--store-accent-soft': '#FFF7ED',
    '--store-border': '#FED7AA',
    '--store-border-strong': '#EA580C',
    '--store-ring': 'rgba(234, 88, 12, 0.22)',
    '--store-surface': '#F8FAFC',
    '--store-hero-from': '#0F172A',
    '--store-hero-to': '#EA580C',
    '--store-ink': '#0F172A',
  },
};

export function getStoreTheme(
  store?: Pick<Store, 'id' | 'slug' | 'specialty' | 'name'> | null,
  primaryCategory?: Pick<Category, 'slug' | 'name'> | null,
): StoreThemeConfig {
  if (primaryCategory) {
    const catDesc = `${primaryCategory.slug} ${primaryCategory.name}`.toLowerCase();
    if (/chaussure|basket|sneaker|sandale|bottine|derb|mocassin/.test(catDesc)) {
      return SHOES_THEME;
    }
    if (/vetement|vêtement|mode|pantalon|casquette|sac|maroquinerie|robe|chemise|blazer/.test(catDesc)) {
      return FASHION_THEME;
    }
    if (/informatique|tech|electronique|électronique|reseau|réseau|securite|sécurité|numerique|numérique|formation|ordinateur|routeur/.test(catDesc)) {
      return TECH_THEME;
    }
  }

  if (!store) return TECH_THEME;

  if (store.id === 'store-urbanshoes' || store.slug.includes('shoes')) {
    return SHOES_THEME;
  }
  if (store.id === 'store-modastyle' || store.slug.includes('modastyle')) {
    return FASHION_THEME;
  }
  if (
    store.id === 'store-technova' ||
    store.id === 'store-infoconnect' ||
    store.id === 'store-digimedia' ||
    store.id === 'store-medialearn'
  ) {
    return TECH_THEME;
  }

  const descriptor = `${store.specialty} ${store.name} ${store.slug}`.toLowerCase();
  if (/chaussure|basket|sneaker|soulier|bottine/.test(descriptor)) {
    return SHOES_THEME;
  }
  if (/vetement|vêtement|mode|pantalon|casquette|textile|robe|chemise/.test(descriptor)) {
    return FASHION_THEME;
  }
  return TECH_THEME;
}
