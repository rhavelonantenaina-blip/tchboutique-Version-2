import React from 'react';
import { AlertTriangle, Inbox, Loader2, ShieldOff, WifiOff } from 'lucide-react';
import { ApiError } from '../../lib/api.ts';

export function LoadingSkeleton({ label = 'Chargement…' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-10 text-xs text-slate-400">
      <Loader2 className="h-4 w-4 animate-spin" />
      {label}
    </div>
  );
}

export function EmptyState({ title = 'Aucune donnée', hint }: { title?: string; hint?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-1 py-10 text-center text-slate-400">
      <Inbox className="h-6 w-6" />
      <p className="text-xs font-semibold text-slate-500 dark:text-slate-300">{title}</p>
      {hint && <p className="text-[11px]">{hint}</p>}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const status = error instanceof ApiError ? error.status : 0;
  const message = error instanceof Error ? error.message : 'Erreur inattendue.';
  const isNetwork = status === 0;
  const isForbidden = status === 401 || status === 403;
  const Icon = isNetwork ? WifiOff : isForbidden ? ShieldOff : AlertTriangle;
  const title = isNetwork ? 'Connexion indisponible' : isForbidden ? 'Accès refusé' : 'Une erreur est survenue';
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-8 text-center dark:border-red-900 dark:bg-red-950/40">
      <Icon className="h-6 w-6 text-red-500" />
      <p className="text-xs font-semibold text-red-700 dark:text-red-200">{title}</p>
      <p className="max-w-sm text-[11px] text-red-600/80 dark:text-red-300/80">{message}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="mt-1 rounded-lg bg-white px-3 py-1.5 text-[11px] font-semibold text-red-600 shadow-sm hover:bg-red-100 dark:bg-slate-800 dark:text-red-200">
          Réessayer
        </button>
      )}
    </div>
  );
}

interface BoundaryState {
  hasError: boolean;
  error?: unknown;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, BoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: unknown): BoundaryState {
    return { hasError: true, error };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="mx-auto max-w-lg px-4 py-16">
          <ErrorState error={this.state.error} onRetry={() => this.setState({ hasError: false, error: undefined })} />
        </div>
      );
    }
    return this.props.children;
  }
}