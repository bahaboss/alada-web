import { useState } from 'react';
import { FloatingNavbar } from '../components/landing/FloatingNavbar';
import { HeroStorySection } from '../components/landing/HeroStorySection';
import { LandingFooter } from '../components/landing/LandingFooter';
import { LiveStatsSection } from '../components/landing/LiveStatsSection';
import { MobileWatchShowcaseSection } from '../components/landing/MobileWatchShowcaseSection';
import { RegionsNetworkSection } from '../components/landing/RegionsNetworkSection';

const TICKER_ITEMS = [
  'Tiz kömek: 03 · ALADA 1-basyşly SOS',
  '5 Welaýat + Aşgabat we Arkadag 24/7 işjeň',
  'Alada Watch Awto-SOS we maşgala hossarlygy',
  '24/7 Dermanhanalar we Nobatçy lukmanlar hyzmatda',
] as const;

export function LandingPage() {
  const [tickerPaused, setTickerPaused] = useState(false);

  return (
    <div className="min-h-dvh bg-transparent pb-14 text-ink-primary">
      <FloatingNavbar />
      <main>
        <HeroStorySection />
        <LiveStatsSection />
        <RegionsNetworkSection />
        <MobileWatchShowcaseSection />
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
