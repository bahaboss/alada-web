import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { FloatingNavbar } from '../components/landing/FloatingNavbar';
import { LandingFooter } from '../components/landing/LandingFooter';
import { ensureGsapPlugins, ScrollTrigger } from '../lib/motion';

const TICKER_ITEMS = [
  'Tiz kömek: 03 · ALADA 1-basyşly SOS',
  '5 Welaýat + Aşgabat we Arkadag 24/7 işjeň',
  'Alada Watch Awto-SOS we maşgala hossarlygy',
  '24/7 Dermanhanalar we Nobatçy lukmanlar hyzmatda',
] as const;

export function PublicLayout() {
  const { pathname } = useLocation();
  const [tickerPaused, setTickerPaused] = useState(false);

  // Reset scroll position and refresh GSAP ScrollTrigger safely on every public route change
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    ensureGsapPlugins();
    const id = window.requestAnimationFrame(() => {
      ScrollTrigger.refresh();
    });
    return () => window.cancelAnimationFrame(id);
  }, [pathname]);

  return (
    <div className="flex min-h-dvh flex-col bg-transparent pb-12 text-ink-primary">
      <FloatingNavbar />

      <main className="flex-1">
        <Outlet />
      </main>

      <LandingFooter />

      <aside
        aria-label="Janly tiz kömek maglumat zolagy"
        className="alada-ticker-bar fixed inset-x-0 bottom-0 z-30 border-t border-rose-500/35 bg-[#070d1d]/92 backdrop-blur-xl"
      >
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-2">
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-rose-600 px-3 py-1 font-display text-[10px] font-extrabold tracking-wider text-white uppercase shadow-sm">
            <span className="size-1.5 rounded-full bg-white" />
            GÖNI ÝAÝLYM
          </span>
          <div className="relative flex-1 overflow-hidden">
            <div
              className="animate-alada-ticker flex items-center gap-8 text-xs font-medium text-slate-200"
              style={tickerPaused ? { animationPlayState: 'paused' } : undefined}
            >
              {[...TICKER_ITEMS, ...TICKER_ITEMS].map((item, idx) => (
                <span key={idx} className="inline-flex items-center gap-2 whitespace-nowrap">
                  <span className="size-1.5 rounded-full bg-sky-400" />
                  {item}
                </span>
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setTickerPaused((p) => !p)}
            aria-pressed={tickerPaused}
            aria-label={tickerPaused ? 'Zolagy dowam etdir' : 'Zolagy duruz'}
            className="shrink-0 rounded-full border border-white/15 bg-white/6 px-3 py-1 text-[11px] font-bold text-slate-200 transition hover:border-sky-400/50 hover:text-white"
          >
            {tickerPaused ? 'Dowam et' : 'Duruz'}
          </button>
        </div>
      </aside>
    </div>
  );
}
