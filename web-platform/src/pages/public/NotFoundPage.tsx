import { Link } from 'react-router-dom';
import { AladaLogoIcon } from '../../components/icons/AladaIcons';

export function NotFoundPage() {
  return (
    <div className="mx-auto flex min-h-[70dvh] max-w-xl flex-col items-center justify-center px-4 pt-24 pb-16 text-center">
      <AladaLogoIcon size={64} />
      <p className="mt-4 font-display text-xs font-bold tracking-[0.22em] text-rose-400 uppercase">
        404 · Sahypa tapylmady
      </p>
      <h1 className="mt-2 font-display text-3xl font-extrabold text-ink-primary sm:text-4xl">
        Gözleýän sahypaňyz tapylmady
      </h1>
      <p className="mt-3 text-sm text-ink-secondary">
        Salgy nädogry bolup biler ýa-da sahypa başga ýere geçirilen bolup biler.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link
          to="/"
          className="rounded-full bg-gradient-emergency px-6 py-2.5 text-xs font-bold text-white shadow-[var(--shadow-sos)]"
        >
          Baş sahypa dolan
        </Link>
        <Link
          to="/welayatlar"
          className="rounded-full border border-white/15 bg-white/[0.05] px-5 py-2.5 text-xs font-bold text-ink-primary"
        >
          5 Welaýat tory
        </Link>
      </div>
    </div>
  );
}
