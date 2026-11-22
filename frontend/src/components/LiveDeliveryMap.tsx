import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  Bike,
  Car,
  Check,
  Clock,
  LocateFixed,
  MapPin,
  Navigation,
  Pause,
  Phone,
  Play,
  RefreshCw,
} from 'lucide-react';
import type { DeliveryTrackingLocation, Order } from '../../../shared/types.ts';
import { apiRequest } from '../lib/api.ts';
import { configureMapLibreWorker, resolveMapLibreStyle } from '../lib/maplibre.ts';

configureMapLibreWorker();
const MAP_STYLE = resolveMapLibreStyle();

interface TrackingApiResponse {
  ok: boolean;
  orderId: string;
  orderNumber: string;
  status: Order['status'];
  shipped: boolean;
  tracking: DeliveryTrackingLocation | null;
}

interface LiveDeliveryMapProps {
  order: Order;
  isAuthenticated: boolean;
}

function createPinElement(variant: 'origin' | 'courier' | 'destination', title: string): HTMLDivElement {
  const wrapper = document.createElement('div');
  wrapper.title = title;
  wrapper.style.display = 'flex';
  wrapper.style.alignItems = 'center';
  wrapper.style.justifyContent = 'center';
  wrapper.style.cursor = 'pointer';

  if (variant === 'courier') {
    wrapper.style.position = 'relative';
    wrapper.style.width = '36px';
    wrapper.style.height = '36px';

    const halo = document.createElement('span');
    halo.style.position = 'absolute';
    halo.style.inset = '0';
    halo.style.borderRadius = '9999px';
    halo.style.background = 'rgba(249, 115, 22, 0.30)';
    halo.className = 'animate-ping';
    wrapper.appendChild(halo);

    const core = document.createElement('span');
    core.style.position = 'relative';
    core.style.width = '22px';
    core.style.height = '22px';
    core.style.borderRadius = '9999px';
    core.style.background = '#F97316';
    core.style.border = '3px solid #FFFFFF';
    core.style.boxShadow = '0 4px 12px rgba(249, 115, 22, 0.48)';
    wrapper.appendChild(core);
    return wrapper;
  }

  const dot = document.createElement('span');
  dot.style.width = '18px';
  dot.style.height = '18px';
  dot.style.borderRadius = '9999px';
  dot.style.background = variant === 'origin' ? '#14161A' : '#16A34A';
  dot.style.border = '3px solid #FFFFFF';
  dot.style.boxShadow = '0 3px 10px rgba(20, 22, 26, 0.38)';
  wrapper.appendChild(dot);
  return wrapper;
}

function createCourierPopupContent(tracking: DeliveryTrackingLocation): HTMLDivElement {
  const root = document.createElement('div');
  root.style.fontFamily = 'inherit';
  root.style.fontSize = '12px';
  root.style.color = '#14161A';
  root.style.minWidth = '195px';
  root.style.padding = '2px';

  const nameEl = document.createElement('p');
  nameEl.style.fontWeight = '700';
  nameEl.style.color = '#EA580C';
  nameEl.style.margin = '0';
  nameEl.textContent = `${tracking.courierName} (${tracking.deliveryVehicle === 'voiture' ? 'Voiture' : 'Moto'})`;
  root.appendChild(nameEl);

  const addrEl = document.createElement('p');
  addrEl.style.fontWeight = '600';
  addrEl.style.margin = '4px 0 0 0';
  addrEl.textContent = tracking.currentAddressLabel;
  root.appendChild(addrEl);

  const etaEl = document.createElement('p');
  etaEl.style.fontSize = '11px';
  etaEl.style.color = '#475569';
  etaEl.style.margin = '4px 0 0 0';
  etaEl.textContent = `Arrivée estimée : ~${tracking.etaMinutes} min (${tracking.progressPercent}%)`;
  root.appendChild(etaEl);

  const coordsEl = document.createElement('p');
  coordsEl.style.fontSize = '10px';
  coordsEl.style.fontFamily = 'monospace';
  coordsEl.style.color = '#64748B';
  coordsEl.style.margin = '3px 0 0 0';
  coordsEl.textContent = `${tracking.lat.toFixed(5)}, ${tracking.lng.toFixed(5)}`;
  root.appendChild(coordsEl);

  return root;
}

function createSimplePopupContent(title: string, subtitle: string): HTMLDivElement {
  const root = document.createElement('div');
  root.style.fontSize = '11px';
  root.style.color = '#14161A';
  const strong = document.createElement('p');
  strong.style.fontWeight = '700';
  strong.style.margin = '0';
  strong.textContent = title;
  const sub = document.createElement('p');
  sub.style.color = '#475569';
  sub.style.margin = '2px 0 0 0';
  sub.textContent = subtitle;
  root.appendChild(strong);
  root.appendChild(sub);
  return root;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0) return 'TB';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const LiveDeliveryMap: React.FC<LiveDeliveryMapProps> = ({ order, isAuthenticated }) => {
  const isShipped = order.status === 'ready' || (order.status as string) === 'expédiée';
  const [tracking, setTracking] = useState<DeliveryTrackingLocation | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mapInitError, setMapInitError] = useState<string | null>(null);
  const [livePolling, setLivePolling] = useState(true);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const mapLoadedRef = useRef(false);
  const hasFittedRef = useRef(false);
  const trackingRef = useRef<DeliveryTrackingLocation | null>(null);
  const originMarkerRef = useRef<maplibregl.Marker | null>(null);
  const destinationMarkerRef = useRef<maplibregl.Marker | null>(null);
  const courierMarkerRef = useRef<maplibregl.Marker | null>(null);
  const courierPopupRef = useRef<maplibregl.Popup | null>(null);

  trackingRef.current = tracking;

  const fetchTrackingCoordinates = useCallback(async () => {
    if (!isShipped) {
      setTracking(null);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const endpoint = isAuthenticated
        ? `/client/orders/${encodeURIComponent(order.id)}/tracking`
        : `/public/orders/${encodeURIComponent(order.orderNumber)}/tracking`;

      const res = await apiRequest<TrackingApiResponse>(endpoint);
      if (res.shipped && res.tracking) {
        setTracking(res.tracking);
      } else {
        setTracking(null);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Impossible de récupérer la position GPS du livreur.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [order.id, order.orderNumber, isShipped, isAuthenticated]);

  useEffect(() => {
    void fetchTrackingCoordinates();
  }, [fetchTrackingCoordinates]);

  useEffect(() => {
    if (!isShipped || !livePolling) return;
    const timer = window.setInterval(() => {
      void fetchTrackingCoordinates();
    }, 5000);
    return () => window.clearInterval(timer);
  }, [isShipped, livePolling, fetchTrackingCoordinates]);

  const syncTrackingOverlays = useCallback((loc: DeliveryTrackingLocation, fitRoute = false) => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;

    const completedSrc = map.getSource('delivery-completed') as maplibregl.GeoJSONSource | undefined;
    if (completedSrc) {
      completedSrc.setData({
        type: 'Feature',
        properties: {},
        geometry: {
          type: 'LineString',
          coordinates: [
            [loc.origin.lng, loc.origin.lat],
            [loc.lng, loc.lat],
          ],
        },
      });
    }

    const remainingSrc = map.getSource('delivery-remaining') as maplibregl.GeoJSONSource | undefined;
    if (remainingSrc) {
      remainingSrc.setData({
        type: 'Feature',
        properties: {},
        geometry: {
          type: 'LineString',
          coordinates: [
            [loc.lng, loc.lat],
            [loc.destination.lng, loc.destination.lat],
          ],
        },
      });
    }

    originMarkerRef.current?.setLngLat([loc.origin.lng, loc.origin.lat]);
    destinationMarkerRef.current?.setLngLat([loc.destination.lng, loc.destination.lat]);
    courierMarkerRef.current?.setLngLat([loc.lng, loc.lat]);
    courierPopupRef.current?.setDOMContent(createCourierPopupContent(loc));

    if (fitRoute || !hasFittedRef.current) {
      const bounds = new maplibregl.LngLatBounds();
      bounds.extend([loc.origin.lng, loc.origin.lat]);
      bounds.extend([loc.lng, loc.lat]);
      bounds.extend([loc.destination.lng, loc.destination.lat]);
      map.fitBounds(bounds, { padding: 48, maxZoom: 15, duration: 600 });
      hasFittedRef.current = true;
    } else {
      map.easeTo({ center: [loc.lng, loc.lat], duration: 700 });
    }
  }, []);

  // Initialize MapLibre GL map when tracking becomes available
  useEffect(() => {
    if (!isShipped || !tracking || !mapContainerRef.current) return;
    if (mapRef.current) return;

    setMapInitError(null);
    hasFittedRef.current = false;

    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: mapContainerRef.current,
        style: MAP_STYLE,
        center: [tracking.lng, tracking.lat],
        zoom: 14,
        attributionControl: { compact: true },
      });
    } catch (err) {
      setMapInitError(
        err instanceof Error
          ? `Carte WebGL indisponible : ${err.message}`
          : 'Impossible d’initialiser la carte MapLibre.',
      );
      return;
    }

    mapRef.current = map;
    map.addControl(new maplibregl.NavigationControl({ showCompass: true }), 'top-right');

    map.on('load', () => {
      mapLoadedRef.current = true;

      map.addSource('delivery-completed', {
        type: 'geojson',
        data: {
          type: 'Feature',
          properties: {},
          geometry: { type: 'LineString', coordinates: [] },
        },
      });
      map.addSource('delivery-remaining', {
        type: 'geojson',
        data: {
          type: 'Feature',
          properties: {},
          geometry: { type: 'LineString', coordinates: [] },
        },
      });

      map.addLayer({
        id: 'delivery-remaining-line',
        type: 'line',
        source: 'delivery-remaining',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': '#475569',
          'line-width': 3,
          'line-dasharray': [2, 2],
          'line-opacity': 0.8,
        },
      });

      map.addLayer({
        id: 'delivery-completed-line',
        type: 'line',
        source: 'delivery-completed',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': '#F97316',
          'line-width': 4,
          'line-opacity': 0.95,
        },
      });

      const currentLoc = trackingRef.current;
      if (!currentLoc) return;

      const originPopup = new maplibregl.Popup({ offset: 14, closeButton: false }).setDOMContent(
        createSimplePopupContent('Boutique d’expédition', currentLoc.origin.label),
      );
      originMarkerRef.current = new maplibregl.Marker({
        element: createPinElement('origin', currentLoc.origin.label),
      })
        .setLngLat([currentLoc.origin.lng, currentLoc.origin.lat])
        .setPopup(originPopup)
        .addTo(map);

      const destPopup = new maplibregl.Popup({ offset: 14, closeButton: false }).setDOMContent(
        createSimplePopupContent('Destination client', currentLoc.destination.label),
      );
      destinationMarkerRef.current = new maplibregl.Marker({
        element: createPinElement('destination', currentLoc.destination.label),
      })
        .setLngLat([currentLoc.destination.lng, currentLoc.destination.lat])
        .setPopup(destPopup)
        .addTo(map);

      const courierPopup = new maplibregl.Popup({ offset: 20, closeOnClick: false }).setDOMContent(
        createCourierPopupContent(currentLoc),
      );
      courierPopupRef.current = courierPopup;
      courierMarkerRef.current = new maplibregl.Marker({
        element: createPinElement('courier', `${currentLoc.courierName} — ${currentLoc.currentAddressLabel}`),
      })
        .setLngLat([currentLoc.lng, currentLoc.lat])
        .setPopup(courierPopup)
        .addTo(map);

      courierPopup.addTo(map);
      syncTrackingOverlays(currentLoc, true);
    });

    return () => {
      mapLoadedRef.current = false;
      hasFittedRef.current = false;
      originMarkerRef.current?.remove();
      destinationMarkerRef.current?.remove();
      courierMarkerRef.current?.remove();
      originMarkerRef.current = null;
      destinationMarkerRef.current = null;
      courierMarkerRef.current = null;
      courierPopupRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, [isShipped, order.id, tracking !== null, syncTrackingOverlays]);

  useEffect(() => {
    if (tracking) {
      syncTrackingOverlays(tracking, false);
    }
  }, [tracking, syncTrackingOverlays]);

  if (!isShipped) {
    return (
      <div className="rounded-2xl border border-[#E8EDF5] bg-[#FAFBFD] p-5 text-xs dark:border-slate-800 dark:bg-slate-900/90">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#14161A] text-[#F97316] dark:bg-slate-800">
              <Navigation className="h-5 w-5" />
            </span>
            <div>
              <p className="font-display text-sm font-bold text-[#14161A] dark:text-slate-100">
                Suivi GPS en direct — {order.orderNumber}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                La commande est actuellement au stade{' '}
                <strong>{order.status === 'completed' ? 'Livrée' : 'Préparation'}</strong>. La carte MapLibre
                s’active dès que le coursier prend la route (<strong>Expédiée</strong>).
              </p>
            </div>
          </div>
          <span className="text-[11px] font-bold text-[#EA580C] dark:text-orange-400">
            En attente d’expédition
          </span>
        </div>
      </div>
    );
  }

  const effectiveVehicle = tracking?.deliveryVehicle ?? order.deliveryVehicle ?? 'moto';
  const VehicleIcon = effectiveVehicle === 'voiture' ? Car : Bike;
  const phoneHref =
    tracking?.courierPhone && !tracking.courierPhone.includes('•')
      ? `tel:${tracking.courierPhone.replace(/\s+/g, '')}`
      : undefined;

  return (
    <div
      data-testid="live-delivery-split-card"
      className="overflow-hidden rounded-3xl border border-[#E2E8F0] bg-white shadow-[0_14px_34px_rgba(15,23,42,0.10)] dark:border-slate-800 dark:bg-[#16181D]"
    >
      {/* Top Interactive Map Area */}
      {tracking ? (
        mapInitError ? (
          <div className="flex h-[240px] w-full flex-col items-center justify-center bg-[#FAFBFD] px-4 text-center text-xs dark:bg-slate-900">
            <MapPin className="h-7 w-7 text-[#F97316]" />
            <p className="mt-2 font-bold text-[#14161A] dark:text-slate-100">
              Coordonnées GPS actives : {tracking.lat.toFixed(5)}, {tracking.lng.toFixed(5)}
            </p>
            <p className="mt-1 max-w-md text-[11px] text-slate-500 dark:text-slate-400">{mapInitError}</p>
          </div>
        ) : (
          <div className="relative h-[300px] sm:h-[320px] w-full bg-[#F3F6FB] dark:bg-slate-950">
            <div
              ref={mapContainerRef}
              className="h-full w-full"
              aria-label={`Carte MapLibre de suivi pour ${order.orderNumber}`}
            />

            {/* Floating Top-Left Live Vehicle HUD */}
            <div className="pointer-events-none absolute top-3 left-3 z-10 flex items-center gap-2 rounded-2xl bg-[#14161A]/90 px-3 py-1.5 text-[11px] font-semibold text-white shadow-lg backdrop-blur">
              {livePolling && (
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#F97316] opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-[#F97316]" />
                </span>
              )}
              <VehicleIcon className="h-3.5 w-3.5 text-[#F97316]" />
              <span>{effectiveVehicle === 'voiture' ? 'Voiture' : 'Moto Express'}</span>
              <span className="text-white/40">·</span>
              <span className="tabular-nums text-[#FDBA74]">~{tracking.etaMinutes} min</span>
            </div>

            {/* Bottom Map Legend & Controls */}
            <div className="pointer-events-none absolute bottom-3 left-3 z-10 hidden sm:flex items-center gap-3 rounded-xl bg-white/95 px-3 py-1.5 text-[10px] font-semibold text-[#14161A] shadow-md backdrop-blur dark:bg-[#14161A]/90 dark:text-slate-100">
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-[#14161A] dark:bg-slate-300" /> Boutique
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-[#F97316]" /> Livreur (direct)
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-[#16A34A]" /> Destination
              </span>
            </div>

            <div className="absolute bottom-3 right-3 z-10 flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setLivePolling((v) => !v)}
                className="inline-flex items-center gap-1 rounded-xl bg-[#14161A]/90 px-2.5 py-1.5 text-[10px] font-semibold text-white shadow-md backdrop-blur hover:bg-[#14161A]"
              >
                {livePolling ? <Pause className="h-3 w-3 text-[#F97316]" /> : <Play className="h-3 w-3 text-[#F97316]" />}
                {livePolling ? 'Pause' : 'Direct'}
              </button>
              <button
                type="button"
                onClick={() => void fetchTrackingCoordinates()}
                disabled={loading}
                aria-label="Actualiser la position"
                className="inline-flex items-center gap-1 rounded-xl bg-white/95 px-2.5 py-1.5 text-[10px] font-semibold text-[#14161A] shadow-md backdrop-blur hover:bg-white disabled:opacity-60"
              >
                <RefreshCw className={`h-3 w-3 text-[#F97316] ${loading ? 'animate-spin' : ''}`} />
                MAJ
              </button>
              <button
                type="button"
                onClick={() => tracking && syncTrackingOverlays(tracking, true)}
                className="inline-flex items-center gap-1 rounded-xl bg-white/95 px-2.5 py-1.5 text-[10px] font-semibold text-[#14161A] shadow-md backdrop-blur hover:bg-white"
              >
                <LocateFixed className="h-3 w-3 text-[#F97316]" />
                Recentrer
              </button>
            </div>
          </div>
        )
      ) : (
        <div className="h-[280px] w-full animate-pulse bg-[#F3F6FB] dark:bg-slate-800" />
      )}

      {error && (
        <div className="border-b border-red-900/40 bg-red-950/90 px-5 py-2.5 text-xs text-red-200">
          {error}
        </div>
      )}

      {/* Anchored Obsidian Dark Logistics Sheet (#16181D) */}
      <div className="bg-[#16181D] px-5 pt-3 pb-5 text-white space-y-4">
        <div className="mx-auto h-1 w-10 rounded-full bg-white/20" aria-hidden="true" />

        {/* Sheet Header: Tracking ID + Status */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">N° de suivi</p>
            <h4 className="mt-0.5 font-mono text-base font-bold tracking-tight text-white">
              {order.orderNumber}
            </h4>
          </div>
          <div className="text-right">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Statut livraison</p>
            <p className="mt-0.5 flex items-center justify-end gap-1.5 text-xs font-bold text-[#F97316]">
              <Clock className="h-3.5 w-3.5" />
              {tracking ? `En transit · ~${tracking.etaMinutes} min` : 'Synchronisation GPS...'}
            </p>
          </div>
        </div>

        {/* Dotted Dark 4-Milestone Strip */}
        <div className="flex items-center justify-between gap-2 py-1" aria-label="Progression acheminement">
          {['Validée', 'Préparée', 'En transit', 'Livrée'].map((stepLabel, idx) => {
            const done = idx < 2;
            const current = idx === 2;
            return (
              <React.Fragment key={stepLabel}>
                <div className="flex flex-col items-center gap-1">
                  <span
                    className={`flex h-5 w-5 items-center justify-center rounded-full border text-[10px] font-bold ${
                      done
                        ? 'border-white/40 bg-white/15 text-white'
                        : current
                          ? 'border-[#F97316] bg-[#F97316] text-white shadow-[0_0_0_3px_rgba(249,115,22,0.25)]'
                          : 'border-white/20 bg-transparent text-slate-500'
                    }`}
                  >
                    {done ? <Check className="h-3 w-3" /> : idx + 1}
                  </span>
                  <span className={`text-[10px] ${current ? 'font-bold text-[#FDBA74]' : 'text-slate-400'}`}>
                    {stepLabel}
                  </span>
                </div>
                {idx < 3 && (
                  <div
                    className={`mb-4 h-0.5 flex-1 border-b border-dotted ${
                      idx < 2 ? 'border-[#F97316]/70' : 'border-white/20'
                    }`}
                  />
                )}
              </React.Fragment>
            );
          })}
        </div>

        {/* 2-Column Telemetry Grid */}
        {tracking && (
          <div className="grid grid-cols-1 gap-3 border-t border-white/10 pt-3.5 text-xs sm:grid-cols-2">
            <div>
              <p className="text-[10px] uppercase tracking-wider text-slate-400">De (Expédition)</p>
              <p className="mt-0.5 font-semibold text-white">{tracking.origin.label}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider text-slate-400">Vers (Destination)</p>
              <p className="mt-0.5 font-semibold text-white">{tracking.destination.label}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider text-slate-400">Position actuelle</p>
              <p className="mt-0.5 font-semibold text-slate-200">{tracking.currentAddressLabel}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider text-slate-400">Progression &amp; GPS</p>
              <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[#FDBA74]">
                {tracking.progressPercent}% · {tracking.lat.toFixed(5)}, {tracking.lng.toFixed(5)}
              </p>
            </div>
          </div>
        )}

        {/* Courier Action Footer Bar */}
        {tracking && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#1E2128] px-3.5 py-2.5">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F97316] font-display text-xs font-bold text-white">
                {getInitials(tracking.courierName)}
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-white">{tracking.courierName}</p>
                <p className="mt-0.5 flex items-center gap-1.5 truncate text-[11px] text-slate-400">
                  <VehicleIcon className="h-3.5 w-3.5 shrink-0 text-[#F97316]" />
                  <span className="truncate">{tracking.vehicleLabel}</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {phoneHref ? (
                <a
                  href={phoneHref}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#F97316] px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#EA580C]"
                >
                  <Phone className="h-3.5 w-3.5" />
                  Appeler ({tracking.courierPhone})
                </a>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-xs font-mono text-slate-200">
                  <Phone className="h-3.5 w-3.5 text-[#F97316]" />
                  {tracking.courierPhone}
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
