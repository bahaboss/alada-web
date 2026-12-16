import { Link } from 'react-router-dom';
import {
  AiPharmacyIcon,
  AmbulanceBeaconIcon,
  CheckVerifiedIcon,
  EcgTelemetryIcon,
  SmartWatchSyncIcon,
  SosBeaconIcon,
  WardElderlyIcon,
} from '../icons/AladaIcons';
import { BentoCard } from '../ui/BentoCard';
import { StatusPill } from '../ui/StatusPill';

export function MobileWatchShowcaseSection() {
  return (
    <section id="mobil-sagat" className="py-16 sm:py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div className="max-w-2xl">
            <p className="font-display text-xs font-semibold tracking-[0.2em] text-sky-400 uppercase">
              Mobil we Akylly Sagat
            </p>
            <h2 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
              Alada elmydama ýanyňyzda
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-400 sm:text-base">
              Ýaşuly ene-atalaryň goşaryndaky akylly sagat bilen maşgalanyň telefonyny birleşdirýän
              tiz kömek goragy.
            </p>
          </div>
        </div>

        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          <BentoCard
            variant="default"
            padding="lg"
            className="relative flex flex-col justify-between overflow-hidden"
          >
            <div>
              <div className="flex items-center justify-between gap-3">
                <StatusPill tone="medical" icon={<AiPharmacyIcon size={15} tone="medical" />}>
                  Alada Mobil
                </StatusPill>
                <span className="tabular-vitals text-xs font-semibold text-slate-400">
                  iOS · Android
                </span>
              </div>

              <h3 className="mt-4 font-display text-2xl font-extrabold text-ink-primary">
                Maşgala hossarlygy, derman ýatlatmasy we 24/7 AI ilkinji kömek
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                Hossarlyk edýän ýaşulularyňyzyň gan basyşyny we GPS ýerleşişini (açyk razylyk bilen)
                görüň, lukman kabul edişligine ýazylyň we iň ýakyn 24/7 dermanhanany tapyň.
              </p>
            </div>

            <div className="relative mt-6 overflow-hidden rounded-3xl border border-sky-400/20 bg-[#061124] p-2.5">
              <img
                src="/visuals/alada-watch-mobile-hero.jpg"
                alt="Alada Mobil we Alada Watch ekosistemasynyň ECG sinhron görnüşi"
                width={960}
                height={540}
                loading="lazy"
                className="aspect-video w-full rounded-2xl object-cover object-center"
              />

              <div className="alada-glass absolute top-5 left-5 rounded-2xl px-3.5 py-2.5">
                <div className="flex items-center gap-2">
                  <WardElderlyIcon size={18} tone="amber" />
                  <span className="text-[11px] font-bold text-ink-primary">
                    Nusga görkeziji (Hossarlyk)
                  </span>
                </div>
                <p className="tabular-vitals mt-1 text-sm font-extrabold text-alada-emerald-dark">
                  126/82 mmHg · 98% SpO₂
                </p>
              </div>

              <div className="alada-glass absolute right-5 bottom-5 rounded-2xl px-3.5 py-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-alada-blue-dark">
                  <AmbulanceBeaconIcon size={16} tone="medical" />
                  <span>GPS Razylyk işjeň · Aşgabat</span>
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2 text-xs font-semibold text-ink-secondary">
                <span className="inline-flex items-center gap-1">
                  <CheckVerifiedIcon size={15} tone="vital" /> Gan donory tory
                </span>
                <span className="inline-flex items-center gap-1">
                  <CheckVerifiedIcon size={15} tone="vital" /> Lukman bilen çat
                </span>
              </div>

              <Link
                to="/download?tab=mobile"
                className="rounded-full bg-gradient-medical px-5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:brightness-110"
              >
                QR we Mobil ýükle
              </Link>
            </div>
          </BentoCard>

          <BentoCard
            variant="emergency"
            padding="lg"
            className="relative flex flex-col justify-between overflow-hidden"
          >
            <div>
              <div className="flex items-center justify-between gap-3">
                <StatusPill
                  tone="emergency"
                  icon={<SmartWatchSyncIcon size={15} tone="emergency" />}
                >
                  Alada Watch
                </StatusPill>
                <span className="tabular-vitals text-xs font-semibold text-rose-300">
                  24/7 Awto-SOS
                </span>
              </div>

              <h3 className="mt-4 font-display text-2xl font-extrabold text-ink-primary">
                1 basyşly SOS we gan basyşy boýunça awtomatik çagyryş
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                Sistoliki basyş bellenen çäkden (155 mmHg) geçende ýa-da ýürek urşy 140+ bolanda,
                sagat 10 sekuntlyk sesli/titreýän duýduryş açýar we jogap bolmasa Dispetçere SOS
                iberýär.
              </p>
            </div>

            <div className="relative mt-6 overflow-hidden rounded-3xl border border-rose-500/25 bg-[#060d1c] p-2.5">
              <video
                src="/visuals/alada-watch-sos.mp4"
                width={960}
                height={540}
                autoPlay
                loop
                muted
                playsInline
                className="aspect-video w-full rounded-2xl object-cover object-center opacity-95"
              />

              <div className="alada-glass absolute top-5 right-5 rounded-2xl px-3.5 py-2.5">
                <div className="flex items-center gap-2">
                  <EcgTelemetryIcon size={18} tone="emergency" />
                  <span className="text-[11px] font-bold text-ink-primary">Awto-SOS çägi</span>
                </div>
                <p className="tabular-vitals mt-1 text-sm font-extrabold text-alada-red">
                  155 / 95 mmHg
                </p>
              </div>

              <div className="alada-glass absolute bottom-5 left-5 rounded-2xl px-3.5 py-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-ink-primary">
                  <SosBeaconIcon size={16} />
                  <span className="tabular-vitals">10s ýatyryş mümkinçiligi</span>
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2 text-xs font-semibold text-ink-secondary">
                <span className="inline-flex items-center gap-1">
                  <CheckVerifiedIcon size={15} tone="vital" /> Uly şriftli tegelek ekran
                </span>
                <span className="inline-flex items-center gap-1">
                  <CheckVerifiedIcon size={15} tone="vital" /> Derman wagt titreýşi
                </span>
              </div>

              <Link
                to="/download?tab=watch"
                className="rounded-full bg-gradient-emergency px-5 py-2.5 text-xs font-bold text-white shadow-[var(--shadow-sos)] transition hover:brightness-110"
              >
                Wear OS ýükle we gurna
              </Link>
            </div>
          </BentoCard>
        </div>
      </div>
    </section>
  );
}
