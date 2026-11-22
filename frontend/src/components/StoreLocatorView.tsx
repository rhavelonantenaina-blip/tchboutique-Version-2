import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  Clock,
  ExternalLink,
  Heart,
  LocateFixed,
  MapPin,
  ShieldCheck,
  Star,
  Store as StoreIcon,
} from 'lucide-react';
import type { CatalogSnapshot, Store } from '../../../shared/types.ts';
import { getStoreTheme, type StoreThemeKind } from '../lib/storeTheme.ts';

const CUSTOM_STYLE_URL = (import.meta.env.VITE_MAPLIBRE_STYLE_URL as string | undefined)?.trim() || '';

const DEFAULT_MAPLIBRE_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    osm: {
      type: 'raster',
      tiles: [
        'https://a.tile.openstreetmap.org/{z}/{x}/{y}.png',
        'https://b.tile.openstreetmap.org/{z}/{x}/{y}.png',
        'https://c.tile.openstreetmap.org/{z}/{x}/{y}.png',
      ],
      tileSize: 256,
      attribution: '© OpenStreetMap contributors',
    },
  },
  layers: [
    {
      id: 'osm-tiles',
      type: 'raster',
      source: 'osm',
      minzoom: 0,
      maxzoom: 19,
    },
  ],
};

const STORE_COORDINATES_BY_ID: Record<string, { lat: number; lng: number }> = {
  'store-modastyle': { lat: -21.4527, lng: 47.0857 },
  'store-urbanshoes': { lat: -18.9086, lng: 47.5218 },
  'store-technova': { lat: -18.8865, lng: 47.5255 },
  'store-infoconnect': { lat: -18.9032, lng: 47.5236 },
  'store-digimedia': { lat: -18.8768, lng: 47.5152 },
  'store-medialearn': { lat: -18.9724, lng: 47.5326 },
};

const MADAGASCAR_CITY_COORDS: { match: string; lat: number; lng: number }[] = [
  { match: 'fianarantsoa', lat: -21.4527, lng: 47.0857 },
  { match: 'toamasina', lat: -18.1492, lng: 49.4023 },
  { match: 'mahajanga', lat: -15.7167, lng: 46.3167 },
  { match: 'antsiranana', lat: -12.2787, lng: 49.2917 },
  { match: 'toliara', lat: -23.35, lng: 43.6667 },
  { match: 'antsirabe', lat: -19.8659, lng: 47.0333 },
  { match: 'antananarivo', lat: -18.898, lng: 47.522 },
];

const UNIVERSE_PIN_COLORS: Record<StoreThemeKind, { bg: string; glow: string }> = {
  tech: { bg: '#2563EB', glow: 'rgba(37, 99, 235, 0.35)' },
  fashion: { bg: '#6D28D9', glow: 'rgba(109, 40, 217, 0.35)' },
  shoes: { bg: '#EA580C', glow: 'rgba(234, 88, 12, 0.35)' },
};

function resolveStoreCoordinates(store: Store, index: number): { lat: number; lng: number } {
  if (typeof store.lat === 'number' && Number.isFinite(store.lat) && typeof store.lng === 'number' && Number.isFinite(store.lng)) {
    return { lat: store.lat, lng: store.lng };
  }
  const known = STORE_COORDINATES_BY_ID[store.id];
  if (known) return known;

  if (store.coordinatesLabel) {
    const match = store.coordinatesLabel.match(/(\d+)°(\d+)[′']([NS])\s+(\d+)°(\d+)[′']([EW])/i);
    if (match) {
      const latDeg = Number(match[1]) + Number(match[2]) / 60;
      const lat = match[3].toUpperCase() === 'S' ? -latDeg : latDeg;
      const lngDeg = Number(match[4]) + Number(match[5]) / 60;
      const lng = match[6].toUpperCase() === 'W' ? -lngDeg : lngDeg;
      return { lat, lng };
    }
  }

  const hay = `${store.city} ${store.address || ''}`.toLowerCase();
  const cityHit = MADAGASCAR_CITY_COORDS.find((entry) => hay.includes(entry.match));
  const base = cityHit ?? { lat: -18.898, lng: 47.522 };
  const offset = (index % 5) * 0.004;
  return { lat: base.lat + offset, lng: base.lng + offset };
}

function createStoreMarkerElement(
  store: Store,
  themeKind: StoreThemeKind,
  isSelected: boolean,
): HTMLButtonElement {
  const palette = UNIVERSE_PIN_COLORS[themeKind];
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.title = store.name;
  btn.setAttribute('aria-label', `Localiser ${store.name}`);
  btn.style.display = 'inline-flex';
  btn.style.alignItems = 'center';
  btn.style.gap = '6px';
  btn.style.padding = isSelected ? '6px 11px' : '5px 9px';
  btn.style.borderRadius = '9999px';
  btn.style.border = isSelected ? '2.5px solid #FACC15' : '2px solid #FFFFFF';
  btn.style.background = isSelected ? '#0A2540' : palette.bg;
  btn.style.color = '#FFFFFF';
  btn.style.fontSize = '11px';
  btn.style.fontWeight = '700';
  btn.style.lineHeight = '1';
  btn.style.whiteSpace = 'nowrap';
  btn.style.cursor = 'pointer';
  btn.style.boxShadow = isSelected
    ? `0 10px 24px rgba(10, 37, 64, 0.45), 0 0 0 4px ${palette.glow}`
    : `0 6px 14px ${palette.glow}`;
  btn.style.transition = 'transform 150ms ease, box-shadow 150ms ease';

  const dot = document.createElement('span');
  dot.style.width = '8px';
  dot.style.height = '8px';
  dot.style.borderRadius = '9999px';
  dot.style.background = isSelected ? '#FACC15' : '#FFFFFF';
  btn.appendChild(dot);

  const label = document.createElement('span');
  label.textContent = store.name.split(' ')[0];
  btn.appendChild(label);

  return btn;
}

function buildDefaultNavigationUrl(store: Store, coords: { lat: number; lng: number }): string {
  const lat = coords.lat.toFixed(6);
  const lng = coords.lng.toFixed(6);
  const label = encodeURIComponent(store.name);
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';

  if (/android/i.test(ua)) {
    return `geo:${lat},${lng}?q=${lat},${lng}(${label})`;
  }
  if (/iphone|ipad|ipod/i.test(ua)) {
    return `https://maps.apple.com/?daddr=${lat},${lng}&q=${label}`;
  }
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}

function createStorePopupDom(
  store: Store,
  coords: { lat: number; lng: number },
  productCount: number,
  universeLabel: string,
  onOpenStore: (slug: string) => void,
): HTMLDivElement {
  const root = document.createElement('div');
  root.style.minWidth = '220px';
  root.style.maxWidth = '270px';
  root.style.color = '#0A2540';
  root.style.fontSize = '12px';

  const tag = document.createElement('p');
  tag.style.margin = '0';
  tag.style.fontSize = '10px';
  tag.style.fontWeight = '700';
  tag.style.textTransform = 'uppercase';
  tag.style.letterSpacing = '0.05em';
  tag.style.color = '#2563EB';
  tag.textContent = universeLabel;
  root.appendChild(tag);

  const title = document.createElement('p');
  title.style.margin = '2px 0 0 0';
  title.style.fontWeight = '800';
  title.style.fontSize = '13px';
  title.textContent = store.name;
  root.appendChild(title);

  const spec = document.createElement('p');
  spec.style.margin = '2px 0 0 0';
  spec.style.fontSize = '11px';
  spec.style.color = '#475569';
  spec.textContent = store.specialty;
  root.appendChild(spec);

  const addr = document.createElement('p');
  addr.style.margin = '6px 0 0 0';
  addr.style.fontSize = '11px';
  addr.style.color = '#334155';
  addr.textContent = store.address || store.city;
  root.appendChild(addr);

  const meta = document.createElement('p');
  meta.style.margin = '4px 0 0 0';
  meta.style.fontSize = '11px';
  meta.style.fontWeight = '600';
  meta.style.color = '#16A34A';
  meta.textContent = `★ ${(store.rating ?? 4.8).toFixed(1)} · ${productCount} produits actifs`;
  root.appendChild(meta);

  const actionsRow = document.createElement('div');
  actionsRow.style.display = 'flex';
  actionsRow.style.gap = '6px';
  actionsRow.style.marginTop = '8px';

  const navUrl = buildDefaultNavigationUrl(store, coords);
  const goLink = document.createElement('a');
  goLink.href = navUrl;
  if (navUrl.startsWith('http')) {
    goLink.target = '_blank';
    goLink.rel = 'noopener noreferrer';
  }
  goLink.setAttribute('role', 'button');
  goLink.setAttribute('aria-label', `Y aller (${store.name})`);
  goLink.textContent = 'Y aller';
  goLink.style.display = 'inline-flex';
  goLink.style.alignItems = 'center';
  goLink.style.justifyContent = 'center';
  goLink.style.padding = '6px 10px';
  goLink.style.borderRadius = '8px';
  goLink.style.background = '#2563EB';
  goLink.style.color = '#FFFFFF';
  goLink.style.fontSize = '11px';
  goLink.style.fontWeight = '700';
  goLink.style.textDecoration = 'none';
  goLink.style.whiteSpace = 'nowrap';
  goLink.style.cursor = 'pointer';
  actionsRow.appendChild(goLink);

  const actionBtn = document.createElement('button');
  actionBtn.type = 'button';
  actionBtn.textContent = 'Voir vitrine →';
  actionBtn.style.flex = '1';
  actionBtn.style.padding = '6px 10px';
  actionBtn.style.borderRadius = '8px';
  actionBtn.style.background = '#0A2540';
  actionBtn.style.color = '#FFFFFF';
  actionBtn.style.fontSize = '11px';
  actionBtn.style.fontWeight = '700';
  actionBtn.style.cursor = 'pointer';
  actionBtn.style.border = 'none';
  actionBtn.addEventListener('click', () => onOpenStore(store.slug));
  actionsRow.appendChild(actionBtn);

  root.appendChild(actionsRow);

  return root;
}

export interface StoreLocatorViewProps {
  snapshot: CatalogSnapshot;
  filteredStores?: Store[];
  favoriteStoreIds: string[];
  onToggleFavoriteStore: (storeId: string) => void;
  onOpenStore: (slug: string) => void;
}

export const StoreLocatorView: React.FC<StoreLocatorViewProps> = ({
  snapshot,
  filteredStores,
  favoriteStoreIds,
  onToggleFavoriteStore,
  onOpenStore,
}) => {
  const storesToDisplay = useMemo(
    () => filteredStores ?? snapshot.stores,
    [filteredStores, snapshot.stores],
  );

  const locatorStores = useMemo(
    () =>
      storesToDisplay.map((store, idx) => ({
        store,
        coords: resolveStoreCoordinates(store, idx),
        theme: getStoreTheme(store),
        productCount: snapshot.products.filter((p) => p.storeId === store.id).length,
      })),
    [storesToDisplay, snapshot.products],
  );

  const [selectedStoreId, setSelectedStoreId] = useState<string | null>(
    locatorStores[0]?.store.id ?? null,
  );
  const [mapInitError, setMapInitError] = useState<string | null>(null);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const mapLoadedRef = useRef(false);
  const markersRef = useRef<
    Map<string, { marker: maplibregl.Marker; popup: maplibregl.Popup }>
  >(new Map());
  const onOpenStoreRef = useRef(onOpenStore);
  onOpenStoreRef.current = onOpenStore;

  useEffect(() => {
    if (locatorStores.length === 0) {
      setSelectedStoreId(null);
      return;
    }
    if (!selectedStoreId || !locatorStores.some((item) => item.store.id === selectedStoreId)) {
      setSelectedStoreId(locatorStores[0].store.id);
    }
  }, [locatorStores, selectedStoreId]);

  const fitAllStores = useCallback(() => {
    const map = mapRef.current;
    if (!map || locatorStores.length === 0) return;

    if (locatorStores.length === 1) {
      const only = locatorStores[0].coords;
      map.flyTo({ center: [only.lng, only.lat], zoom: 13.5, duration: 600 });
      return;
    }

    const bounds = new maplibregl.LngLatBounds();
    for (const item of locatorStores) {
      bounds.extend([item.coords.lng, item.coords.lat]);
    }
    map.fitBounds(bounds, { padding: 56, maxZoom: 14, duration: 700 });
  }, [locatorStores]);

  const focusStoreOnMap = useCallback(
    (storeId: string) => {
      setSelectedStoreId(storeId);
      const entry = locatorStores.find((item) => item.store.id === storeId);
      const map = mapRef.current;
      if (!entry || !map) return;

      for (const [id, handle] of markersRef.current.entries()) {
        if (id === storeId) {
          if (!handle.popup.isOpen()) {
            handle.marker.togglePopup();
          }
        } else if (handle.popup.isOpen()) {
          handle.popup.remove();
        }
      }

      map.flyTo({
        center: [entry.coords.lng, entry.coords.lat],
        zoom: 13.5,
        duration: 650,
      });
    },
    [locatorStores],
  );

  // Initialize MapLibre GL once when container mounts
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    setMapInitError(null);
    let map: maplibregl.Map;
    try {
      const firstCoords = locatorStores[0]?.coords ?? { lat: -18.898, lng: 47.522 };
      map = new maplibregl.Map({
        container: mapContainerRef.current,
        style: CUSTOM_STYLE_URL || DEFAULT_MAPLIBRE_STYLE,
        center: [firstCoords.lng, firstCoords.lat],
        zoom: 6,
        attributionControl: { compact: true },
      });
    } catch (err) {
      setMapInitError(
        err instanceof Error
          ? `Carte MapLibre indisponible : ${err.message}`
          : 'Impossible d’initialiser la carte interactive des boutiques.',
      );
      return;
    }

    mapRef.current = map;
    map.addControl(new maplibregl.NavigationControl({ showCompass: true }), 'top-right');

    map.on('load', () => {
      mapLoadedRef.current = true;
      fitAllStores();
    });

    return () => {
      mapLoadedRef.current = false;
      for (const handle of markersRef.current.values()) {
        handle.popup.remove();
        handle.marker.remove();
      }
      markersRef.current.clear();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Sync custom markers whenever filtered stores or selected store changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    for (const handle of markersRef.current.values()) {
      handle.popup.remove();
      handle.marker.remove();
    }
    markersRef.current.clear();

    for (const item of locatorStores) {
      const isSelected = item.store.id === selectedStoreId;
      const el = createStoreMarkerElement(item.store, item.theme.kind, isSelected);
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        setSelectedStoreId(item.store.id);
        map.flyTo({
          center: [item.coords.lng, item.coords.lat],
          zoom: 13.5,
          duration: 600,
        });
      });

      const popup = new maplibregl.Popup({ offset: 18, closeButton: true }).setDOMContent(
        createStorePopupDom(item.store, item.coords, item.productCount, item.theme.universeLabel, (slug) =>
          onOpenStoreRef.current(slug),
        ),
      );

      const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
        .setLngLat([item.coords.lng, item.coords.lat])
        .setPopup(popup)
        .addTo(map);

      if (isSelected) {
        popup.addTo(map);
      }

      markersRef.current.set(item.store.id, { marker, popup });
    }
  }, [locatorStores, selectedStoreId]);

  // Refit bounds when the set of filtered stores changes
  const storeIdsSignature = locatorStores.map((s) => s.store.id).join(',');
  useEffect(() => {
    if (mapLoadedRef.current) {
      fitAllStores();
    }
  }, [storeIdsSignature, fitAllStores]);

  if (locatorStores.length === 0) {
    return (
      <div className="tb-card flex flex-col items-center justify-center p-12 text-center">
        <StoreIcon className="h-9 w-9 text-slate-300" />
        <p className="mt-3 font-display text-base font-bold text-[#0A2540]">
          Aucune boutique ne correspond à vos filtres
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Modifiez votre recherche, ville ou univers pour afficher les boutiques sur la carte.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Interactive Store List Rail */}
      <div className="space-y-3 lg:col-span-4 lg:max-h-[560px] lg:overflow-y-auto lg:pr-1">
        {locatorStores.map(({ store, coords, theme, productCount }) => {
          const isSelected = store.id === selectedStoreId;
          const isFav = favoriteStoreIds.includes(store.id);

          return (
            <div
              key={store.id}
              onClick={() => focusStoreOnMap(store.id)}
              className={`cursor-pointer rounded-2xl border p-4 transition-all ${
                isSelected
                  ? 'border-[#2563EB] bg-white shadow-[0_10px_28px_rgba(37,99,235,0.12)] ring-1 ring-[#2563EB]/20'
                  : 'border-[#E2E8F0] bg-white hover:border-[#BFDBFE] hover:shadow-sm'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className={`text-[10px] font-bold uppercase tracking-wider ${theme.tagTextClass}`}>
                    {theme.universeLabel}
                  </p>
                  <h2 className="mt-0.5 truncate font-display text-sm font-bold text-[#0A2540]">
                    {store.name}
                  </h2>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <span className="inline-flex items-center gap-0.5 text-xs font-bold text-[#0A2540]">
                    <Star className="h-3.5 w-3.5 fill-[#FACC15] text-[#FACC15]" />
                    {(store.rating ?? 4.8).toFixed(1)}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleFavoriteStore(store.id);
                    }}
                    aria-label={`Suivre ${store.name}`}
                    className="rounded-lg border border-[#E2E8F0] p-1 text-[#0A2540] hover:bg-[#F8FAFC]"
                  >
                    <Heart className={`h-3.5 w-3.5 ${isFav ? 'fill-[#DC2626] text-[#DC2626]' : ''}`} />
                  </button>
                </div>
              </div>

              <p className="mt-1 text-xs font-medium text-slate-600">{store.specialty}</p>

              <div className="mt-2.5 space-y-1 text-[11px] text-slate-500">
                <p className="flex items-center gap-1.5">
                  <MapPin className={`h-3.5 w-3.5 shrink-0 ${theme.tagTextClass}`} />
                  <span className="truncate">{store.address || store.city}</span>
                </p>
                <p className="flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 shrink-0 text-[#16A34A]" />
                  <span className="truncate">{store.openingHours || 'Ouvert 6j/7'}</span>
                </p>
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-[#E2E8F0] pt-2.5 text-[11px]">
                <span className="font-mono text-slate-400">
                  {coords.lat.toFixed(3)}, {coords.lng.toFixed(3)} · {productCount} art.
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenStore(store.slug);
                  }}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-semibold ${theme.buttonClass}`}
                >
                  Visiter
                  <ExternalLink className="h-3 w-3" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Interactive MapLibre GL Canvas */}
      <div className="lg:col-span-8">
        {mapInitError ? (
          <div className="tb-card flex h-[480px] flex-col items-center justify-center p-6 text-center text-xs">
            <MapPin className="h-8 w-8 text-[#2563EB]" />
            <p className="mt-2 font-bold text-[#0A2540]">{mapInitError}</p>
            <p className="mt-1 text-slate-500">
              {locatorStores.length} boutique(s) localisée(s) dans l’annuaire ci-contre.
            </p>
          </div>
        ) : (
          <div className="relative h-[480px] lg:h-[560px] w-full overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#F1F5F9] shadow-sm">
            <div
              ref={mapContainerRef}
              className="h-full w-full"
              aria-label="Carte interactive des boutiques TechBoutique"
            />

            {/* Top-left count & verified badge */}
            <div className="pointer-events-none absolute top-3 left-3 z-10 flex items-center gap-2 rounded-xl bg-white/95 px-3 py-1.5 text-[11px] font-bold text-[#0A2540] shadow-md backdrop-blur">
              <ShieldCheck className="h-3.5 w-3.5 text-[#16A34A]" />
              <span>{locatorStores.length} boutique(s) sur MapLibre GL</span>
            </div>

            {/* Bottom-left universe legend */}
            <div className="pointer-events-none absolute bottom-3 left-3 z-10 flex flex-wrap items-center gap-3 rounded-xl bg-white/95 px-3 py-1.5 text-[10px] font-semibold text-[#0A2540] shadow-md backdrop-blur">
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-[#2563EB]" /> Tech
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-[#6D28D9]" /> Mode
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-[#EA580C]" /> Chaussures
              </span>
            </div>

            {/* Bottom-right fit-all button */}
            <button
              type="button"
              onClick={fitAllStores}
              className="absolute bottom-3 right-3 z-10 inline-flex items-center gap-1.5 rounded-xl bg-white/95 px-3 py-1.5 text-[11px] font-semibold text-[#0A2540] shadow-md backdrop-blur hover:bg-white"
            >
              <LocateFixed className="h-3.5 w-3.5 text-[#2563EB]" />
              Vue globale Madagascar
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
