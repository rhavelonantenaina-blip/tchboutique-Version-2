import React, { useCallback, useEffect, useState } from 'react';
import { Truck, RefreshCw, MapPin, Clock } from 'lucide-react';
import { apiRequest } from '../lib/api';

interface DeliveryRow {
  id: string;
  orderId: string;
  livreurName: string;
  status: string;
  lat?: number;
  lng?: number;
  etaMinutes?: number;
  distanceKm?: number | null;
}

const STATUS_LABEL: Record<string, string> = {
  PENDING: 'En attente',
  PICKED_UP: 'Récupérée',
  IN_TRANSIT: 'En route',
  DELIVERED: 'Livrée',
};

export function DeliveryTrackingView() {
  const [rows, setRows] = useState<DeliveryRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<{ deliveries: DeliveryRow[] }>('/client/deliveries');
      const enriched = await Promise.all(
        res.deliveries.map(async (d) => {
          try {
            const t = await apiRequest<{ distanceKm: number | null }>(`/client/deliveries/${d.orderId}`);
            return { ...d, distanceKm: t.distanceKm };
          } catch {
            return d;
          }
        }),
      );
      setRows(enriched);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de chargement.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 5000);
    return () => window.clearInterval(timer);
  }, [load]);

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Truck className="h-5 w-5 text-[#2563EB]" />
          <h1 className="font-display text-xl font-bold text-[#0A2540] dark:text-white">Suivi de livraison</h1>
        </div>
        <button type="button" onClick={() => void load()} className="rounded-lg border border-slate-200 p-1.5 text-slate-500 dark:border-slate-700" aria-label="Actualiser"><RefreshCw className="h-4 w-4" /></button>
      </div>

      {error && <div className="mb-3 rounded-xl bg-red-50 px-4 py-2 text-xs font-medium text-red-700">{error}</div>}
      {loading ? (
        <div className="h-40 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
      ) : rows.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-400 dark:border-slate-800 dark:bg-slate-900">
          Aucune livraison en cours.
        </div>
      ) : (
        <div className="space-y-4">
          {rows.map((d) => (
            <div key={d.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 p-4 dark:border-slate-800">
                <div>
                  <p className="text-sm font-semibold text-[#0A2540] dark:text-slate-100">Commande {d.orderId}</p>
                  <p className="text-[11px] text-slate-500">Livreur : {d.livreurName} · <span className="font-semibold text-[#2563EB]">{STATUS_LABEL[d.status] ?? d.status}</span></p>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-slate-500">
                  {d.distanceKm != null && <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{d.distanceKm} km</span>}
                  {d.etaMinutes != null && <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" />~{d.etaMinutes} min</span>}
                </div>
              </div>
              {d.lat != null && d.lng != null ? (
                <iframe
                  title={`Carte livraison ${d.orderId}`}
                  className="h-56 w-full border-0"
                  loading="lazy"
                  src={`https://www.openstreetmap.org/export/embed.html?bbox=${d.lng - 0.02},${d.lat - 0.02},${d.lng + 0.02},${d.lat + 0.02}&layer=mapnik&marker=${d.lat},${d.lng}`}
                />
              ) : (
                <div className="p-4 text-[11px] text-slate-400">Position du livreur en attente de mise à jour…</div>
              )}
            </div>
          ))}
        </div>
      )}
      <p className="mt-3 text-[10px] text-slate-400">Suivi actualisé toutes les 5 s · Carte OpenStreetMap (OpenMapFree).</p>
    </div>
  );
}