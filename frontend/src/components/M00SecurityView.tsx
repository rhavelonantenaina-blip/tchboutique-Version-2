import React, { useCallback, useEffect, useState } from 'react';
import { Shield, ShieldCheck, Eye, EyeOff, Clock, LogOut, RefreshCw } from 'lucide-react';
import type { PublicStaffUser } from '../../../shared/types.ts';
import { apiRequest } from '../lib/api.ts';

interface ContextItem {
  contextId: string;
  organization: { id: string; name: string };
  boutique?: { id: string; name: string };
  serviceId?: string;
  role: string;
  available: boolean;
  reason?: string;
}

interface SessionItem {
  id: string;
  deviceLabel: string;
  ipAddress: string;
  createdAt: string;
  lastSeenAt: string;
}

interface M00SecurityViewProps {
  onExit?: () => void;
}

const REASON_LABELS: Record<string, string> = {
  BOUTIQUE_SUSPENDED: 'Boutique suspendue',
  MEMBERSHIP_SUSPENDED: 'Affectation suspendue',
  MEMBERSHIP_REVOKED: 'Affectation révoquée',
  MEMBERSHIP_EXPIRED: 'Affectation expirée',
  MEMBERSHIP_NOT_STARTED: 'Affectation non démarrée',
};

export function M00SecurityView({ onExit }: M00SecurityViewProps) {
  const [contexts, setContexts] = useState<ContextItem[]>([]);
  const [activeContext, setActiveContext] = useState<string | null>(null);
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [mfaStatus, setMfaStatus] = useState<string>('NONE');
  const [mfaSecret, setMfaSecret] = useState<string | null>(null);
  const [mfaOtpauth, setMfaOtpauth] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [preferences, setPreferences] = useState<Record<string, unknown>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ctx, sess, mfa, prefs] = await Promise.all([
        apiRequest<{ items: ContextItem[] }>('/me/contexts'),
        apiRequest<{ items: SessionItem[] }>('/me/sessions'),
        apiRequest<{ enabled: boolean; status: string }>('/auth/mfa/status'),
        apiRequest<{ preferences: Record<string, unknown> }>('/me/preferences'),
      ]);
      setContexts(ctx.items);
      setSessions(sess.items);
      setMfaStatus(mfa.status);
      setPreferences(prefs.preferences);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de chargement.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function selectContext(contextId: string) {
    setError(null);
    try {
      const res = await apiRequest<{ context: ContextItem }>('/me/context', {
        method: 'POST',
        body: JSON.stringify({ contextId }),
      });
      setActiveContext(contextId);
      setNotice(`Contexte actif : ${res.context.organization.name}${res.context.boutique ? ` / ${res.context.boutique.name}` : ''}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Contexte refusé.');
    }
  }

  async function revokeSession(id: string) {
    try {
      await apiRequest(`/me/sessions/${id}`, { method: 'DELETE' });
      setSessions((prev) => prev.filter((s) => s.id !== id));
      setNotice('Session révoquée.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Révocation impossible.');
    }
  }

  async function revokeOthers() {
    try {
      const res = await apiRequest<{ revoked: number }>('/me/sessions/revoke-others', { method: 'POST' });
      setNotice(`${res.revoked} autre(s) session(s) révoquée(s).`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Révocation impossible.');
    }
  }

  async function enrollMfa() {
    setError(null);
    setMfaSecret(null);
    setMfaOtpauth(null);
    try {
      const res = await apiRequest<{ secret: string; otpauthUrl: string }>('/auth/mfa/enroll', { method: 'POST' });
      setMfaSecret(res.secret);
      setMfaOtpauth(res.otpauthUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Enrôlement MFA impossible.');
    }
  }

  async function verifyMfa() {
    setError(null);
    try {
      await apiRequest('/auth/mfa/verify', { method: 'POST', body: JSON.stringify({ code: mfaCode }) });
      setMfaStatus('VERIFIED');
      setMfaSecret(null);
      setMfaOtpauth(null);
      setMfaCode('');
      setNotice('MFA activée.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Code MFA invalide.');
    }
  }

  async function disableMfa() {
    try {
      await apiRequest('/auth/mfa/disable', { method: 'POST' });
      setMfaStatus('NONE');
      setMfaSecret(null);
      setMfaOtpauth(null);
      setNotice('MFA désactivée.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Désactivation impossible.');
    }
  }

  async function savePreferences(patch: Record<string, unknown>) {
    try {
      const res = await apiRequest<{ preferences: Record<string, unknown> }>('/me/preferences', {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      setPreferences(res.preferences);
      setNotice('Préférences enregistrées.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Enregistrement impossible.');
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-12">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0A2540] dark:text-white">Sécurité &amp; contexte</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Gérez vos contextes professionnels, vos sessions et votre authentification.
          </p>
        </div>
        {onExit && (
          <button type="button" onClick={onExit} className="rounded-lg px-4 py-2 text-xs font-semibold">
            Retour
          </button>
        )}
      </div>

      {notice && <div className="mb-4 rounded-xl bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200">{notice}</div>}
      {error && <div className="mb-4 rounded-xl bg-red-50 px-4 py-2 text-xs font-semibold text-red-800 dark:bg-red-950/60 dark:text-red-200">{error}</div>}

      {loading ? (
        <div className="h-40 animate-pulse rounded-2xl bg-[#E2E8F0] dark:bg-slate-800" />
      ) : (
        <div className="space-y-6">
          {/* Contextes */}
          <section className="tb-card p-5">
            <h2 className="font-display text-sm font-bold text-[#0A2540] dark:text-white">Contextes autorisés</h2>
            {contexts.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Aucune affectation active. Contactez votre administrateur.</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {contexts.map((c) => (
                  <li key={c.contextId} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-4 py-3 dark:border-slate-700">
                    <div>
                      <p className="text-sm font-semibold text-[#0A2540] dark:text-slate-100">{c.organization.name}{c.boutique ? ` / ${c.boutique.name}` : ''}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Rôle {c.role}
                        {!c.available && c.reason ? ` · ${REASON_LABELS[c.reason] ?? c.reason}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={!c.available}
                      onClick={() => selectContext(c.contextId)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${activeContext === c.contextId ? 'bg-emerald-600 text-white' : c.available ? 'bg-[#2563EB] text-white hover:bg-[#1D4ED8]' : 'cursor-not-allowed bg-slate-200 text-slate-400 dark:bg-slate-800 dark:text-slate-400'}`}
                    >
                      {activeContext === c.contextId ? 'Actif' : c.available ? 'Activer' : 'Indisponible'}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="tb-card p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-bold text-[#0A2540] dark:text-white">Sessions actives</h2>
              {sessions.length > 1 && (
                <button type="button" onClick={revokeOthers} className="rounded-lg bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 dark:bg-red-950/60 dark:text-red-200">
                  Révoquer les autres
                </button>
              )}
            </div>
            {sessions.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Aucune session active.</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {sessions.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-4 py-2.5 dark:border-slate-700">
                    <div>
                      <p className="text-sm font-medium text-[#0A2540] dark:text-slate-100">{s.deviceLabel}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Dernière activité : {new Date(s.lastSeenAt).toLocaleString()}</p>
                    </div>
                    <button type="button" onClick={() => revokeSession(s.id)} className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200">
                      Révoquer
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="tb-card p-5">
            <h2 className="font-display text-sm font-bold text-[#0A2540] dark:text-white">Authentification forte (MFA)</h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Statut : {mfaStatus === 'VERIFIED' ? 'Activée' : mfaStatus === 'PENDING' ? 'En attente de vérification' : 'Désactivée'}
            </p>
            {mfaSecret && (
              <div className="mt-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Scannez ce secret dans votre application d&apos;authentification :</p>
                <code className="mt-1 block break-all text-xs font-semibold text-[#0A2540] dark:text-slate-100">{mfaSecret}</code>
                {mfaOtpauth && <p className="mt-1 break-all text-[10px] text-slate-400">{mfaOtpauth}</p>}
                <div className="mt-2 flex gap-2">
                  <input
                    value={mfaCode}
                    onChange={(e) => setMfaCode(e.target.value)}
                    placeholder="Code à 6 chiffres"
                    className="w-32 rounded-lg border border-slate-300 px-2 py-1 text-xs dark:border-slate-600 dark:bg-slate-900"
                  />
                  <button type="button" onClick={verifyMfa} className="rounded-lg bg-[#2563EB] px-3 py-1 text-xs font-semibold text-white">Vérifier</button>
                </div>
              </div>
            )}
            <div className="mt-3 flex gap-2">
              {mfaStatus === 'VERIFIED' ? (
                <button type="button" onClick={disableMfa} className="rounded-lg bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 dark:bg-red-950/60 dark:text-red-200">Désactiver</button>
              ) : (
                <button type="button" onClick={enrollMfa} className="rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1D4ED8]">Configurer la MFA</button>
              )}
            </div>
          </section>

          <section className="tb-card p-5">
            <h2 className="font-display text-sm font-bold text-[#0A2540] dark:text-white">Préférences</h2>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Langue
                <select
                  value={(preferences.locale as string) ?? 'fr'}
                  onChange={(e) => savePreferences({ locale: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs dark:border-slate-600 dark:bg-slate-900"
                >
                  <option value="fr">Français</option>
                  <option value="mg">Malagasy</option>
                  <option value="en">English</option>
                </select>
              </label>
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Fuseau horaire
                <input
                  value={(preferences.timezone as string) ?? 'Indian/Antananarivo'}
                  onChange={(e) => savePreferences({ timezone: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs dark:border-slate-600 dark:bg-slate-900"
                />
              </label>
            </div>
            <p className="mt-2 text-[11px] text-slate-400">Les préférences d&apos;affichage ne modifient jamais les valeurs financières.</p>
          </section>
        </div>
      )}
    </div>
  );
}