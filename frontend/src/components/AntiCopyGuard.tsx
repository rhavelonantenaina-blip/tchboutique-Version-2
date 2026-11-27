import { useEffect } from 'react';

/**
 * Dissuade la copie/le clic droit/le collage du code et du contenu.
 * ⚠️ Ce n'est PAS une barrière de sécurité : le code client reste inspectable.
 * L'autorité reste le serveur (RBAC, validation). On bloque seulement les
 * gestes de copie hors champs de saisie, avec un rappel non intrusif.
 */
export function AntiCopyGuard() {
  useEffect(() => {
    let warned = false;
    const isEditable = (t: EventTarget | null) =>
      t instanceof HTMLElement && !!t.closest('input, textarea, [contenteditable="true"]');

    const onCopy = (e: Event) => {
      if (isEditable(e.target)) return;
      e.preventDefault();
      if (!warned) {
        warned = true;
        window.dispatchEvent(new CustomEvent('tb-anti-copy'));
      }
    };
    const onContext = (e: Event) => {
      if (isEditable(e.target)) return;
      e.preventDefault();
    };

    document.addEventListener('copy', onCopy);
    document.addEventListener('cut', onCopy);
    document.addEventListener('contextmenu', onContext);
    return () => {
      document.removeEventListener('copy', onCopy);
      document.removeEventListener('cut', onCopy);
      document.removeEventListener('contextmenu', onContext);
    };
  }, []);
  return null;
}