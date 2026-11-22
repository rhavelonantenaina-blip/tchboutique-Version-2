import { useMemo } from 'react';
import type { Category, Product, Store } from '../../../shared/types.ts';
import { getStoreTheme, type StoreThemeConfig, type StoreThemeCssVars } from '../lib/storeTheme.ts';

export type StoreCategoryThemeKey = 'Informatique/Tech' | 'Mode/Vêtements' | 'Chaussures' | (string & {});

export interface StoreThemeVariables extends Record<string, string> {
  'store-accent': string;
  'store-accent-soft': string;
  'store-border': string;
  'store-border-strong': string;
  '--store-accent': string;
  '--store-accent-soft': string;
  '--store-border': string;
  '--store-border-strong': string;
}

export interface UseStoreThemeParams {
  store?: Pick<Store, 'id' | 'slug' | 'specialty' | 'name'> | null;
  categories?: Category[];
  products?: Product[];
  category?: Category | null;
  categoryName?: StoreCategoryThemeKey | null;
}

export interface UseStoreThemeResult extends StoreThemeConfig {
  primaryCategory: Category | null;
  variables: StoreThemeVariables;
  'store-accent': string;
  'store-accent-soft': string;
  'store-border': string;
  'store-border-strong': string;
}

const EXPLICIT_CATEGORY_CSS_VARS: Record<'tech' | 'fashion' | 'shoes', Pick<StoreThemeCssVars, '--store-accent' | '--store-accent-soft' | '--store-border' | '--store-border-strong'>> = {
  tech: {
    '--store-accent': '#2563EB',
    '--store-accent-soft': '#EFF6FF',
    '--store-border': '#BFDBFE',
    '--store-border-strong': '#1D4ED8',
  },
  fashion: {
    '--store-accent': '#6D28D9',
    '--store-accent-soft': '#F5F3FF',
    '--store-border': '#DDD6FE',
    '--store-border-strong': '#7C3AED',
  },
  shoes: {
    '--store-accent': '#EA580C',
    '--store-accent-soft': '#FFF7ED',
    '--store-border': '#FED7AA',
    '--store-border-strong': '#C2410C',
  },
};

function resolveRootCategory(category: Category | null | undefined, categories: Category[]): Category | null {
  if (!category) return null;
  const byId = new Map(categories.map((c) => [c.id, c]));
  let current: Category | undefined = category;
  let guard = 0;
  while (current?.parentId && guard < 10) {
    const parent = byId.get(current.parentId);
    if (!parent) break;
    current = parent;
    guard++;
  }
  return current ?? category;
}

export function resolvePrimaryCategoryForStore(
  store?: Pick<Store, 'id' | 'slug' | 'specialty' | 'name'> | null,
  categories: Category[] = [],
  products: Product[] = [],
  explicitCategory?: Category | null,
): Category | null {
  if (explicitCategory) {
    return resolveRootCategory(explicitCategory, categories);
  }

  if (store && products.length > 0 && categories.length > 0) {
    const byId = new Map(categories.map((c) => [c.id, c]));
    const rootCounts = new Map<string, number>();

    for (const prod of products) {
      if (prod.storeId !== store.id) continue;
      const root = resolveRootCategory(byId.get(prod.categoryId), categories);
      if (root) {
        rootCounts.set(root.id, (rootCounts.get(root.id) ?? 0) + 1);
      }
    }

    let topRootId: string | null = null;
    let maxCount = 0;
    for (const [rootId, count] of rootCounts.entries()) {
      if (count > maxCount) {
        maxCount = count;
        topRootId = rootId;
      }
    }
    if (topRootId) {
      return byId.get(topRootId) ?? null;
    }
  }

  return null;
}

export function getCategoryThemeVariables(categoryInput?: string | Category | null): StoreThemeVariables {
  const synthCategory: Pick<Category, 'slug' | 'name'> | null =
    typeof categoryInput === 'string'
      ? { slug: categoryInput.toLowerCase(), name: categoryInput }
      : categoryInput ?? null;

  const config = getStoreTheme(null, synthCategory);
  const mapped = EXPLICIT_CATEGORY_CSS_VARS[config.kind];

  return {
    'store-accent': mapped['--store-accent'],
    'store-accent-soft': mapped['--store-accent-soft'],
    'store-border': mapped['--store-border'],
    'store-border-strong': mapped['--store-border-strong'],
    '--store-accent': mapped['--store-accent'],
    '--store-accent-soft': mapped['--store-accent-soft'],
    '--store-border': mapped['--store-border'],
    '--store-border-strong': mapped['--store-border-strong'],
  };
}

export function useStoreTheme(
  input: UseStoreThemeParams | StoreCategoryThemeKey | Category | null | undefined = {},
): UseStoreThemeResult {
  const normalized: UseStoreThemeParams =
    typeof input === 'string'
      ? { categoryName: input }
      : input && 'id' in input && 'slug' in input && !('store' in input)
        ? { category: input as Category }
        : ((input as UseStoreThemeParams | null | undefined) ?? {});

  const { store, categories = [], products = [], category = null, categoryName = null } = normalized;

  return useMemo(() => {
    const primaryCategory = resolvePrimaryCategoryForStore(store, categories, products, category);
    const categoryHint: Pick<Category, 'slug' | 'name'> | null =
      primaryCategory ??
      (categoryName ? { slug: categoryName.toLowerCase(), name: categoryName } : null);

    const config = getStoreTheme(store, categoryHint);
    const mapped = EXPLICIT_CATEGORY_CSS_VARS[config.kind];

    const cssVars = {
      ...config.cssVars,
      '--store-accent': config.cssVars['--store-accent'] || mapped['--store-accent'],
      '--store-accent-soft': config.cssVars['--store-accent-soft'] || mapped['--store-accent-soft'],
      '--store-border': config.cssVars['--store-border'] || mapped['--store-border'],
      '--store-border-strong': config.cssVars['--store-border-strong'] || mapped['--store-border-strong'],
    } as StoreThemeConfig['cssVars'];

    const variables: StoreThemeVariables = {
      'store-accent': cssVars['--store-accent'],
      'store-accent-soft': cssVars['--store-accent-soft'],
      'store-border': cssVars['--store-border'],
      'store-border-strong': cssVars['--store-border-strong'],
      '--store-accent': cssVars['--store-accent'],
      '--store-accent-soft': cssVars['--store-accent-soft'],
      '--store-border': cssVars['--store-border'],
      '--store-border-strong': cssVars['--store-border-strong'],
    };

    return {
      ...config,
      cssVars,
      primaryCategory,
      variables,
      'store-accent': variables['store-accent'],
      'store-accent-soft': variables['store-accent-soft'],
      'store-border': variables['store-border'],
      'store-border-strong': variables['store-border-strong'],
    };
  }, [store, categories, products, category, categoryName]);
}
