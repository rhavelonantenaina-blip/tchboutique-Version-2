import React, { useState } from 'react';
import { Lock } from 'lucide-react';
import type { PublicStaffUser } from '../../../shared/types.ts';
import { apiRequest, setAuthToken } from '../lib/api.ts';

interface StaffLoginGateProps {
  title: string;
  subtitle: string;
  onAuthenticated: (user: PublicStaffUser) => void;
}

export const StaffLoginGate: React.FC<StaffLoginGateProps> = ({ title, subtitle, onAuthenticated }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleStandardLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ user: PublicStaffUser; token: string }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Échec de connexion.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="tb-dash-canvas min-h-[calc(100vh-65px)] px-4 py-14">
      <div className="mx-auto max-w-md">
        <div className="tb-dash-card overflow-hidden">
          <div className="bg-gradient-to-br from-[#2563EB] via-[#3B6AF7] to-[#4F7DF9] px-7 py-6 text-white">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#3B6AF7] shadow-sm">
                <Lock className="h-4 w-4" />
              </span>
              <h1 className="font-display text-xl font-bold">{title}</h1>
            </div>
            <p className="mt-2 text-xs text-[#DBEAFE]">{subtitle}</p>
          </div>

          <div className="p-7">
            {error && (
              <div className="mb-4 rounded-2xl border border-[#EF4444]/40 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-[#DC2626] dark:bg-red-950/60 dark:text-red-200">
                {error}
              </div>
            )}

            <form onSubmit={handleStandardLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#0A2540] dark:text-slate-200">
                  Email professionnel
                </label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nom@techboutique.mg"
                  className="mt-1.5 w-full rounded-2xl border border-[#E2E8F0] bg-[#FAFBFD] px-3.5 py-2.5 text-sm text-[#0A2540] focus:border-[#3B6AF7] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:bg-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0A2540] dark:text-slate-200">
                  Mot de passe
                </label>
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="mt-1.5 w-full rounded-2xl border border-[#E2E8F0] bg-[#FAFBFD] px-3.5 py-2.5 text-sm text-[#0A2540] focus:border-[#3B6AF7] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:bg-slate-900"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="tb-dash-pill-active w-full py-2.5 text-sm font-semibold disabled:opacity-50"
              >
                {loading ? 'Authentification...' : 'Se connecter'}
              </button>
            </form>
            <p className="mt-5 text-center text-[11px] text-slate-500 dark:text-slate-400">
              Accès protégé par session HttpOnly, jeton CSRF et limitation de tentatives.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
