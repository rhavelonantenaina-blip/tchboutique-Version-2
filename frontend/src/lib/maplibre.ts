import * as maplibregl from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';

/**
 * OpenFreeMap Liberty vector style (free, no API key, self-hostable).
 * Docs: https://openfreemap.org/ — used for all MapLibre maps in the app.
 */
export const OPENFREEMAP_LIBERTY_STYLE = 'https://tiles.openfreemap.org/styles/liberty';

let workerConfigured = false;

/**
 * Configure the MapLibre GL JS web worker once, using Vite's worker URL import.
 * Must run before any Map instance is created. Safe to call repeatedly.
 */
export function configureMapLibreWorker(): void {
  if (workerConfigured) return;
  try {
    maplibregl.setWorkerUrl(workerUrl);
    workerConfigured = true;
  } catch {
    // In SSR/non-Vite contexts the worker URL import may be unavailable;
    // MapLibre falls back to its bundled worker.
    workerConfigured = true;
  }
}

/**
 * Resolve the map style: explicit VITE_MAPLIBRE_STYLE_URL override wins,
 * otherwise default to OpenFreeMap Liberty vector tiles.
 */
export function resolveMapLibreStyle(): string {
  configureMapLibreWorker();
  const override = (import.meta.env.VITE_MAPLIBRE_STYLE_URL as string | undefined)?.trim();
  return override || OPENFREEMAP_LIBERTY_STYLE;
}