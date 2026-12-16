import { Link } from 'react-router-dom';
import { PhoneCallIcon } from '../../components/icons/AladaIcons';
import { RegionsNetworkSection } from '../../components/landing/RegionsNetworkSection';

export function RegionsPage() {
  return (
    <div className="pt-20 pb-8">
      <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-6">
        <div className="alada-bento-surface flex flex-col items-center gap-4 p-6 text-center sm:p-7">
          <div className="max-w-2xl">
            <p className="font-display text-xs font-bold tracking-[0.2em] text-rose-400 uppercase">
              Gyssagly Sebitleýin Tor · 24/7
            </p>
            <h1 className="mt-1 font-display text-2xl font-extrabold text-ink-primary sm:text-4xl">
              Türkmenistanyň ähli sebitlerindäki Tiz Kömek we Saglyk Tory
            </h1>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <span className="inline-flex items-center gap-2 rounded-full border border-rose-500/35 bg-rose-500/15 px-4 py-2 text-xs font-bold text-rose-300">
              <PhoneCallIcon size={15} tone="emergency" />
              Gyssagly jaň: 03
            </span>
            <Link
              to="/auth/register"
              className="rounded-full bg-gradient-emergency px-5 py-2 text-xs font-bold text-white shadow-[var(--shadow-sos)]"
            >
              Hasaba dur
            </Link>
          </div>
        </div>
      </div>

      <RegionsNetworkSection />
    </div>
  );
}
