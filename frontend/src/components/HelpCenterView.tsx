import React, { useState } from 'react';
import { FileSpreadsheet, LifeBuoy, Send } from 'lucide-react';
import type { CatalogSnapshot, PublicClientAccount } from '../../../shared/types.ts';
import { apiRequest } from '../lib/api.ts';
import { DynamicFAQ } from './DynamicFAQ.tsx';

interface HelpCenterViewProps {
  snapshot: CatalogSnapshot;
  clientAccount: PublicClientAccount | null;
}

export const HelpCenterView: React.FC<HelpCenterViewProps> = ({ snapshot, clientAccount }) => {

  // Support / SAV ticket form
  const [name, setName] = useState(clientAccount?.name || '');
  const [contact, setContact] = useState(clientAccount?.email || clientAccount?.phone || '');
  const [storeId, setStoreId] = useState('');
  const [category, setCategory] = useState<'sav' | 'delivery' | 'billing' | 'seller_contact'>('sav');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [ticketNotice, setTicketNotice] = useState<string | null>(null);

  // Quote request form
  const [qCompany, setQCompany] = useState(clientAccount?.name || '');
  const [qContact, setQContact] = useState(clientAccount?.email || clientAccount?.phone || '');
  const [qItems, setQItems] = useState('');
  const [qNotes, setQNotes] = useState('');
  const [qNotice, setQNotice] = useState<string | null>(null);

  async function handleTicketSubmit(e: React.FormEvent) {
    e.preventDefault();
    setTicketNotice(null);
    try {
      await apiRequest('/public/support', {
        method: 'POST',
        body: JSON.stringify({
          storeId: storeId || undefined,
          category,
          customerName: name,
          customerContact: contact,
          subject,
          message,
        }),
      });
      setTicketNotice('Ticket SAV enregistré ! Notre équipe et la boutique concernée vous répondront rapidement.');
      setSubject('');
      setMessage('');
    } catch (err) {
      setTicketNotice(err instanceof Error ? err.message : 'Erreur d’envoi.');
    }
  }

  async function handleQuoteSubmit(e: React.FormEvent) {
    e.preventDefault();
    setQNotice(null);
    try {
      await apiRequest('/public/quotes', {
        method: 'POST',
        body: JSON.stringify({
          storeId: storeId || undefined,
          companyOrName: qCompany,
          contact: qContact,
          itemsSummary: qItems,
          notes: qNotes,
        }),
      });
      setQNotice('Demande de devis transmise ! Retrouvez son statut dans votre Espace Client.');
      setQItems('');
      setQNotes('');
    } catch (err) {
      setQNotice(err instanceof Error ? err.message : 'Erreur lors de la demande.');
    }
  }

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-10 sm:px-6 lg:px-8 space-y-10">
      <div className="rounded-2xl bg-[#061A2C] p-8 text-white dark:border dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FACC15]">
              <LifeBuoy className="h-4 w-4" />
              Centre d’aide &amp; Service Après-Vente TechBoutique
            </span>
            <h1 className="mt-2 font-display text-2xl font-bold sm:text-3xl">Comment pouvons-nous vous aider ?</h1>
            <p className="mt-1 text-sm text-[#DBEAFE]">
              Consultez notre FAQ dynamique, ouvrez un ticket SAV ou demandez un devis personnalisé multi-boutiques.
            </p>
          </div>
        </div>
      </div>

      {/* Dynamic FAQ extracted from src/data/faq.json */}
      <DynamicFAQ />

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        {/* SAV / Support Ticket */}
        <form onSubmit={handleTicketSubmit} className="tb-card p-6 space-y-3 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="flex items-center gap-2 font-display text-lg font-bold text-[#0A2540] dark:text-slate-100">
            <Send className="h-4 w-4 text-[#2563EB] dark:text-[#60A5FA]" />
            Ouvrir un ticket SAV / Contacter le support
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="text"
              placeholder="Votre nom complet"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs"
            />
            <input
              type="text"
              placeholder="Email ou téléphone"
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              required
              className="rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as 'sav' | 'delivery' | 'billing' | 'seller_contact')}
              className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs"
            >
              <option value="sav">Service Après-Vente / Garantie</option>
              <option value="delivery">Suivi de livraison</option>
              <option value="billing">Paiement & Facturation</option>
              <option value="seller_contact">Question à une boutique</option>
            </select>
            <select
              value={storeId}
              onChange={(e) => setStoreId(e.target.value)}
              className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs"
            >
              <option value="">Support central TechBoutique</option>
              {snapshot.stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <input
            type="text"
            placeholder="Objet (ex: N° CMD-1000 — Demande SAV)"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            required
            className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs"
          />
          <textarea
            rows={4}
            placeholder="Décrivez votre demande..."
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            required
            className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs"
          />
          {ticketNotice && <p className="text-xs font-semibold text-[#16A34A]">{ticketNotice}</p>}
          <button type="submit" className="tb-active-btn rounded-xl px-5 py-2.5 text-xs font-semibold">
            Envoyer le ticket SAV
          </button>
        </form>

        {/* Demande de Devis */}
        <form onSubmit={handleQuoteSubmit} className="tb-card p-6 space-y-3">
          <h2 className="flex items-center gap-2 font-display text-lg font-bold text-[#0A2540]">
            <FileSpreadsheet className="h-4 w-4 text-[#6D28D9]" />
            Demander un devis (Entreprises & Particuliers)
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="text"
              placeholder="Nom ou Raison sociale"
              value={qCompany}
              onChange={(e) => setQCompany(e.target.value)}
              required
              className="rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs"
            />
            <input
              type="text"
              placeholder="Email ou téléphone"
              value={qContact}
              onChange={(e) => setQContact(e.target.value)}
              required
              className="rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs"
            />
          </div>
          <textarea
            rows={3}
            placeholder="Articles souhaités, références SKU et quantités (ex: 5 × ProBook 14, 2 × Switch PoE+)..."
            value={qItems}
            onChange={(e) => setQItems(e.target.value)}
            required
            className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs"
          />
          <textarea
            rows={2}
            placeholder="Précisions (délai souhaité, livraison en province, formation sur site...)"
            value={qNotes}
            onChange={(e) => setQNotes(e.target.value)}
            className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs"
          />
          {qNotice && <p className="text-xs font-semibold text-[#16A34A]">{qNotice}</p>}
          <button type="submit" className="rounded-xl bg-[#6D28D9] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#5B21B6]">
            Soumettre la demande de devis
          </button>
        </form>
      </div>
    </div>
  );
};
