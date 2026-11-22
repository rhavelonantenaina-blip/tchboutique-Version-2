import React, { useState } from 'react';
import { FileText, MapPin, PackageCheck, Search } from 'lucide-react';
import { formatAriary } from '../../../shared/rules.ts';
import type { Order } from '../../../shared/types.ts';
import { apiRequest } from '../lib/api.ts';

interface AccountViewProps {
  recentOrders: Order[];
}

export const AccountView: React.FC<AccountViewProps> = ({ recentOrders }) => {
  const [lookupNumber, setLookupNumber] = useState('');
  const [lookedUpOrder, setLookedUpOrder] = useState<Order | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);

  async function handleLookup(e: React.FormEvent) {
    e.preventDefault();
    if (!lookupNumber.trim()) return;
    setLookupError(null);
    try {
      const res = await apiRequest<{ order: Order }>(
        `/public/orders/lookup/${encodeURIComponent(lookupNumber.trim().toUpperCase())}`,
      );
      setLookedUpOrder(res.order);
    } catch (err) {
      setLookedUpOrder(null);
      setLookupError(err instanceof Error ? err.message : 'Commande introuvable.');
    }
  }

  const displayedOrders = lookedUpOrder
    ? [lookedUpOrder, ...recentOrders.filter((o) => o.id !== lookedUpOrder.id)]
    : recentOrders;

  return (
    <div className="tb-dash-canvas min-h-[calc(100vh-65px)] px-3 py-8 sm:px-6">
      <div className="tb-dash-shell mx-auto max-w-5xl p-5 sm:p-8">
        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#0A2540]">Espace Client TechBoutique</h1>
            <p className="mt-1 text-sm text-slate-600">
              Suivi de commandes multi-boutiques, justificatifs de paiement et adresses de livraison.
            </p>
          </div>

          <form onSubmit={handleLookup} className="flex gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-2.5 left-3.5 h-4 w-4 text-[#3B6AF7]" />
              <input
                type="text"
                value={lookupNumber}
                onChange={(e) => setLookupNumber(e.target.value)}
                placeholder="N° commande (ex: CMD-1001)"
                className="w-56 rounded-full border border-[#E2E8F0] bg-white py-2 pr-3 pl-10 text-xs font-mono uppercase text-[#0A2540] focus:border-[#3B6AF7] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="tb-dash-pill-active px-5 py-2 text-xs font-semibold"
            >
              Suivre
            </button>
          </form>
        </div>

        {lookupError && (
          <div className="mb-6 rounded-2xl border border-[#F97316]/40 bg-orange-50 px-4 py-3 text-sm font-medium text-[#F97316]">
            {lookupError}
          </div>
        )}

        {displayedOrders.length === 0 ? (
          <div className="tb-dash-card px-6 py-14 text-center">
            <div className="mx-auto inline-flex rounded-full bg-[#EFF6FF] p-4">
              <PackageCheck className="h-9 w-9 text-[#3B6AF7]" />
            </div>
            <h2 className="mt-4 font-display text-lg font-bold text-[#0A2540]">Aucune commande récente</h2>
            <p className="mt-1 text-sm text-slate-600">
              Passez une commande depuis la marketplace ou recherchez un numéro de commande existant.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {displayedOrders.map((order) => (
              <div key={order.id} className="tb-dash-card p-6">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E8EDF5] pb-4">
                  <div>
                    <p className="font-mono text-base font-bold text-[#0A2540]">{order.orderNumber}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {new Date(order.createdAt).toLocaleString('fr-FR')} <span aria-hidden="true">·</span>{' '}
                      {order.customerName}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="rounded-full bg-[#EFF6FF] px-3 py-1 text-xs font-semibold text-[#3B6AF7]">
                      Statut : {order.status}
                    </span>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        order.paymentStatus === 'paid'
                          ? 'bg-emerald-50 text-[#16A34A]'
                          : order.paymentStatus === 'refunded'
                            ? 'bg-red-50 text-[#DC2626]'
                            : 'bg-orange-50 text-[#F97316]'
                      }`}
                    >
                      Paiement : {order.paymentStatus === 'paid' ? 'Confirmé' : order.paymentStatus}
                    </span>
                    <span className="font-display text-lg font-bold tabular-nums text-[#0A2540]">
                      {formatAriary(order.totalAmount)}
                    </span>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="rounded-2xl bg-[#F8FAFC] p-4">
                    <h3 className="flex items-center gap-1.5 text-xs font-bold text-[#0A2540]">
                      <FileText className="h-3.5 w-3.5 text-[#3B6AF7]" />
                      Articles commandés ({order.items.length})
                    </h3>
                    <ul className="mt-2 space-y-1.5 text-xs text-slate-600">
                      {order.items.map((item) => (
                        <li key={item.id} className="flex justify-between">
                          <span>
                            {item.quantity} × {item.productName} ({item.variantName})
                          </span>
                          <span className="font-semibold tabular-nums text-[#0A2540]">{formatAriary(item.subtotal)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-2xl bg-[#EFF6FF]/60 p-4">
                    <h3 className="flex items-center gap-1.5 text-xs font-bold text-[#0A2540]">
                      <MapPin className="h-3.5 w-3.5 text-[#6D28D9]" />
                      Attribution vendeurs &amp; remise
                    </h3>
                    <div className="mt-2 space-y-1.5 text-xs text-slate-600">
                      {order.storeAllocations.map((a) => (
                        <div key={a.storeId} className="flex justify-between">
                          <span>{a.storeName}</span>
                          <span className="tabular-nums font-semibold text-[#0A2540]">{formatAriary(a.subtotal)}</span>
                        </div>
                      ))}
                      <p className="pt-1 text-slate-500">Adresse : {order.deliveryAddress}</p>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
