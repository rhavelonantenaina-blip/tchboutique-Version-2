import {createRoot} from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import App from './App.tsx';
import './index.css';
import './responsive.css';

(window as Window & { gm_authFailure?: () => void }).gm_authFailure = () => {
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
};

const origConsoleError = console.error;
console.error = (...args: unknown[]) => {
  origConsoleError.apply(console, args);
  const msg = args.map((a) => String(a)).join(' ');
  if (msg.includes('OverQuotaMapError') || msg.includes('QuotaExceededError')) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
};

try {
  const savedTheme = localStorage.getItem('tb_theme_v1');
  if (savedTheme === 'dark') {
    document.documentElement.classList.add('dark');
    document.documentElement.style.colorScheme = 'dark';
  }
} catch {
  // ignore storage errors
}

createRoot(document.getElementById('root')!).render(<App />);

if (import.meta.env.PROD && !Capacitor.isNativePlatform() && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void (async () => {
      // `/sw.js` belonged to an older release and can pin an obsolete Vite
      // bundle after deployment. Remove it before keeping the current worker.
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(
        registrations
          .filter((registration) => registration.active?.scriptURL.endsWith('/sw.js'))
          .map((registration) => registration.unregister()),
      );
      await navigator.serviceWorker.register('/service-worker.js');
    })().catch(() => {
      // The online storefront remains available if offline installation fails.
    });
  });
}

