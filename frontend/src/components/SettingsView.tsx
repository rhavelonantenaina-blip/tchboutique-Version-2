import React, { useState } from 'react';
import { Settings as SettingsIcon, Info, LogOut, Building2 } from 'lucide-react';
import type { PublicStaffUser } from '../../../shared/types.ts';

interface SettingsViewProps {
  staffUser: PublicStaffUser;
  onLogout: () => void;
}

export function SettingsView({ staffUser, onLogout }: SettingsViewProps) {
  const [tab, setTab] = useState<'about' | 'info'>('about');
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <SettingsIcon className="h-5 w-5 text-[#2563EB]" />
        <h2 className="font-display text-lg font-bold text-[#0A2540] dark:text-white">Paramètres</h2>
      </div>

      <div className="flex gap-1.5">
        {([{ id: 'about', label: 'À propos', icon: Info }, { id: 'info', label: 'Informations', icon: Building2 }] as const).map((t) => {
          const Icon = t.icon;
          return (
            <button key={t.id} type="button" onClick={() => setTab(t.id)} className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-semibold ${tab === t.id ? 'bg-[#0A2540] text-white' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>
              <Icon className="h-3.5 w-3.5" />{t.label}
            </button>
          );
        })}
      </div>

      {tab === 'about' ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
          <p className="font-display text-sm font-bold text-[#0A2540] dark:text-white">TechBoutique — Techzone Cloud</p>
          <p className="mt-1">Plateforme SaaS multiboutique, multientreprise et multiservice. Version 1.0.</p>
          <p className="mt-2">Modules : M00 Socle, M01 Boutiques, M02 Conformité, M03 Abonnements & Bibliothèque, M04 Cycle de vie, M05 Personnel, M06 Rôles & Permissions.</p>
          <p className="mt-2 text-slate-400">Développé par Techzone IT Solution — Fianarantsoa, Madagascar.</p>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 text-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex justify-between border-b border-slate-100 py-1.5 dark:border-slate-800"><span className="text-slate-500">Compte</span><span className="font-semibold text-[#0A2540] dark:text-slate-100">{staffUser.name}</span></div>
          <div className="flex justify-between border-b border-slate-100 py-1.5 dark:border-slate-800"><span className="text-slate-500">Email</span><span>{staffUser.email}</span></div>
          <div className="flex justify-between border-b border-slate-100 py-1.5 dark:border-slate-800"><span className="text-slate-500">Rôle</span><span>{staffUser.role}</span></div>
          <div className="flex justify-between py-1.5"><span className="text-slate-500">Boutiques</span><span>{staffUser.storeIds.length}</span></div>
        </div>
      )}

      <div className="rounded-2xl border border-red-200 bg-red-50 p-5 dark:border-red-900 dark:bg-red-950/40">
        <p className="text-xs font-semibold text-red-700 dark:text-red-200">Session</p>
        <p className="mt-1 text-[11px] text-red-600/80 dark:text-red-300/80">Déconnectez-vous pour terminer la session en cours.</p>
        <button type="button" onClick={onLogout} className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700">
          <LogOut className="h-4 w-4" />Se déconnecter
        </button>
      </div>
    </div>
  );
}