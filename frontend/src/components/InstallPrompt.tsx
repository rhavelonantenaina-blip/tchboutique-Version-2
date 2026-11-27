import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function InstallPrompt() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIos, setShowIos] = useState(false);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
    const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone;
    if (isIos && !standalone) setShowIos(true);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  async function install() {
    if (!deferred) return;
    await deferred.prompt();
    await deferred.userChoice;
    setDeferred(null);
  }

  if (!deferred && !showIos) return null;

  return (
    <div className="fixed bottom-4 right-4 z-40 max-w-xs rounded-2xl border border-slate-200 bg-white p-3 shadow-xl dark:border-slate-700 dark:bg-slate-900">
      {deferred ? (
        <>
          <p className="text-[11px] font-semibold text-[#0A2540] dark:text-slate-100">Installer TechBoutique</p>
          <p className="mt-0.5 text-[10px] text-slate-500">Ajoutez l'application à votre écran d'accueil.</p>
          <button type="button" onClick={() => void install()} className="mt-2 inline-flex items-center gap-1 rounded-lg bg-[#2563EB] px-3 py-1.5 text-[11px] font-semibold text-white">
            <Download className="h-3.5 w-3.5" />Installer
          </button>
        </>
      ) : (
        <>
          <p className="text-[11px] font-semibold text-[#0A2540] dark:text-slate-100">Installer sur iPhone</p>
          <p className="mt-0.5 text-[10px] text-slate-500">Safari → Partager → « Sur l'écran d'accueil ».</p>
          <button type="button" onClick={() => setShowIos(false)} className="mt-2 text-[10px] text-slate-400 underline">Masquer</button>
        </>
      )}
    </div>
  );
}