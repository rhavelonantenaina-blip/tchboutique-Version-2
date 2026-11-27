import React from 'react';

/**
 * Arrière-plan animé global (orbes lumineux + vagues SVG soyeuses).
 * Rendu une seule fois à la racine de l'application, derrière tout le contenu.
 */
export function AnimatedBackground() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&family=Space+Grotesk:wght@400;500;600;700&display=swap');
        @keyframes tbWaveFloat { 0%,100% { transform: translate3d(0,0,0) scale(1); } 50% { transform: translate3d(-2%,1.8%,0) scale(1.03); } }
        @keyframes tbWaveFloatReverse { 0%,100% { transform: translate3d(0,0,0) scale(1.02); } 50% { transform: translate3d(2.5%,-1.5%,0) scale(0.99); } }
        @keyframes tbOrbDrift { 0%,100% { transform: translate(0,0) scale(1); } 33% { transform: translate(24px,-18px) scale(1.06); } 66% { transform: translate(-16px,22px) scale(0.96); } }
        @keyframes tbTwinkle { 0%,100% { transform: scale(1) rotate(0deg); opacity: 1; } 50% { transform: scale(1.35) rotate(18deg); opacity: 0.7; } }
        @keyframes tbBubbleFadeUp { 0% { opacity: 0; transform: translateY(14px) scale(0.96); } 100% { opacity: var(--target-opacity,1); transform: translateY(0) scale(1); } }
        @keyframes tbBubbleLevitate { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-5px); } }
        .tb-bg-wave-slow { animation: tbWaveFloat 14s ease-in-out infinite; }
        .tb-bg-wave-reverse { animation: tbWaveFloatReverse 18s ease-in-out infinite; }
        .tb-bg-orb-1 { animation: tbOrbDrift 16s ease-in-out infinite; }
        .tb-bg-orb-2 { animation: tbOrbDrift 20s ease-in-out infinite reverse; }
        .tb-twinkle { transform-origin: center; animation: tbTwinkle 3.2s ease-in-out infinite; }
        .tb-chat-bubble { opacity: 0; animation: tbBubbleFadeUp 0.75s cubic-bezier(0.22,1,0.36,1) forwards, tbBubbleLevitate 5.5s ease-in-out infinite; }
        .tb-glass-card { background: rgba(255,255,255,0.92); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px); box-shadow: 0 24px 60px -12px rgba(29,99,255,0.14), 0 4px 20px rgba(15,23,42,0.04); }
        @keyframes tbRevealUp { from { opacity: 0; transform: translateY(32px); } to { opacity: 1; transform: translateY(0); } }
        .tb-reveal { opacity: 0; }
        .tb-reveal.is-visible { animation: tbRevealUp 0.7s cubic-bezier(0.22,1,0.36,1) forwards; }
        @media (prefers-reduced-motion: reduce) {
          .tb-bg-wave-slow,.tb-bg-wave-reverse,.tb-bg-orb-1,.tb-bg-orb-2,.tb-twinkle,.tb-chat-bubble { animation: none !important; }
          .tb-chat-bubble { opacity: 1; }
          .tb-reveal { opacity: 1 !important; animation: none !important; }
        }
      `}</style>

      <div
        className="absolute inset-0"
        style={{ background: 'radial-gradient(circle at 15% 20%, #FFFFFF 0%, #E6F0FF 48%, #ECE8FF 100%)' }}
      />

      <div className="tb-bg-orb-1 absolute -top-24 right-[12%] h-[380px] w-[380px] rounded-full opacity-60 blur-3xl" style={{ background: 'radial-gradient(circle, rgba(96,165,250,0.45) 0%, rgba(230,240,255,0) 70%)' }} />
      <div className="tb-bg-orb-2 absolute top-[35%] -left-20 h-[420px] w-[420px] rounded-full opacity-55 blur-3xl" style={{ background: 'radial-gradient(circle, rgba(167,139,250,0.4) 0%, rgba(236,232,255,0) 70%)' }} />
      <div className="tb-bg-orb-1 absolute -bottom-28 right-[5%] h-[460px] w-[460px] rounded-full opacity-65 blur-3xl" style={{ background: 'radial-gradient(circle, rgba(56,189,248,0.4) 0%, rgba(230,240,255,0) 72%)' }} />

      <svg className="tb-bg-wave-slow absolute inset-0 h-[112%] w-[112%] -left-[6%] -top-[6%]" viewBox="0 0 1440 900" preserveAspectRatio="none">
        <defs>
          <linearGradient id="tbBgSilkWave" x1="0%" y1="30%" x2="100%" y2="85%">
            <stop offset="0%" stopColor="#93C5FD" stopOpacity="0.18" />
            <stop offset="35%" stopColor="#6366F1" stopOpacity="0.48" />
            <stop offset="68%" stopColor="#2563EB" stopOpacity="0.62" />
            <stop offset="100%" stopColor="#7C3AED" stopOpacity="0.35" />
          </linearGradient>
          <linearGradient id="tbBgHighlightWave" x1="10%" y1="40%" x2="95%" y2="80%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
            <stop offset="45%" stopColor="#FFFFFF" stopOpacity="0.55" />
            <stop offset="75%" stopColor="#93C5FD" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#C4B5FD" stopOpacity="0.15" />
          </linearGradient>
          <filter id="tbBgSilkBlur" x="-10%" y="-10%" width="120%" height="120%">
            <feGaussianBlur stdDeviation="18" />
          </filter>
        </defs>
        <path d="M -120,620 C 160,640 340,420 640,475 C 940,530 1120,760 1560,710 L 1560,960 L -120,960 Z" fill="url(#tbBgSilkWave)" filter="url(#tbBgSilkBlur)" />
        <path d="M -100,635 C 190,650 365,415 660,470 C 955,525 1140,745 1540,695 L 1540,750 C 1130,800 935,585 650,530 C 355,475 180,695 -100,680 Z" fill="url(#tbBgHighlightWave)" />
      </svg>

      <svg className="tb-bg-wave-reverse absolute inset-0 h-[110%] w-[110%] -left-[5%] -top-[5%] opacity-70" viewBox="0 0 1440 900" preserveAspectRatio="none">
        <defs>
          <linearGradient id="tbBgSecondaryWave" x1="0%" y1="50%" x2="100%" y2="90%">
            <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.12" />
            <stop offset="50%" stopColor="#8B5CF6" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#1D63FF" stopOpacity="0.45" />
          </linearGradient>
        </defs>
        <path d="M -80,720 C 260,750 480,530 810,595 C 1100,652 1260,820 1520,790 L 1520,940 L -80,940 Z" fill="url(#tbBgSecondaryWave)" />
      </svg>
    </div>
  );
}