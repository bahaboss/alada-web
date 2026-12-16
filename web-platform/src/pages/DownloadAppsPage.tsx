import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AiPharmacyIcon,
  CheckVerifiedIcon,
  ChevronArrowIcon,
  EcgTelemetryIcon,
  SmartWatchSyncIcon,
  SosBeaconIcon,
  WardElderlyIcon,
} from '../components/icons/AladaIcons';
import { FloatingNavbar } from '../components/landing/FloatingNavbar';
import { LandingFooter } from '../components/landing/LandingFooter';
import { BentoCard } from '../components/ui/BentoCard';
import { StatusPill } from '../components/ui/StatusPill';
import { apiClient } from '../lib/api-client';

function DownloadQrVector({ label }: { label: string }) {
  return (
    <svg
      width="160"
      height="160"
      viewBox="0 0 136 136"
      fill="none"
      role="img"
      aria-label={label}
      className="mx-auto rounded-2xl border border-white/15 bg-white p-2.5 shadow-xl"
    >
      <rect x="8" y="8" width="36" height="36" rx="6" stroke="#0B162C" strokeWidth="5" />
      <rect x="18" y="18" width="16" height="16" rx="3" fill="#FF2A4B" />
      <rect x="92" y="8" width="36" height="36" rx="6" stroke="#0B162C" strokeWidth="5" />
      <rect x="102" y="18" width="16" height="16" rx="3" fill="#2563EB" />
      <rect x="8" y="92" width="36" height="36" rx="6" stroke="#0B162C" strokeWidth="5" />
      <rect x="18" y="102" width="16" height="16" rx="3" fill="#0284C7" />
      <g fill="#0B162C">
        <rect x="54" y="14" width="8" height="8" rx="2" />
        <rect x="68" y="14" width="8" height="22" rx="2" />
        <rect x="54" y="30" width="8" height="14" rx="2" />
        <rect x="14" y="56" width="22" height="8" rx="2" />
        <rect x="44" y="56" width="16" height="16" rx="4" fill="#FF2A4B" />
        <rect x="68" y="52" width="10" height="24" rx="2" />
        <rect x="86" y="56" width="20" height="8" rx="2" />
        <rect x="114" y="54" width="12" height="22" rx="2" />
        <rect x="56" y="86" width="18" height="8" rx="2" />
        <rect x="84" y="84" width="10" height="26" rx="2" />
        <rect x="102" y="92" width="24" height="10" rx="2" />
        <rect x="56" y="104" width="10" height="22" rx="2" />
        <rect x="74" y="116" width="18" height="10" rx="2" />
        <rect x="102" y="110" width="12" height="16" rx="2" fill="#10B981" />
      </g>
    </svg>
  );
}

const MOBILE_STEPS = [
  {
    num: '01',
    titleTk: 'Goşundyny ýükläň ýa-da QR skan ediň',
    descTk:
      'Android telefonyňyzda APK faýlyny ýükläň ýa-da iPhone-da Safari arkaly açyp «Baş ekrana goş» (Add to Home Screen) düwmesine basyň.',
  },
  {
    num: '02',
    titleTk: 'Lukmançylyk anketasyny dolduryň',
    descTk:
      'Gan toparyňyzy, allergiýalaryňyzy, sebitiňizi we GPS paýlaşmak razylygyny bir gezek tassyklaň — gyssagly ýagdaýda dispetçer derrew görýär.',
  },
  {
    num: '03',
    titleTk: 'Hossarlyk we 1-basyşly SOS işjeňleşdiriň',
    descTk:
      'Ýaşuly ene-ataňyzy hossarlyk sanawyna goşuň, derman ýatlatmalaryny düzüň we 24/7 AI Dermanhana hem-de nobatçy lukmanlar bilen baglanyşyň.',
  },
] as const;

const WEAROS_STEPS = [
  {
    num: '01',
    titleTk: 'Wear OS sagadyňyzda ALADA Watch gurnaň',
    descTk:
      'Wear OS 3.0+ (Samsung Galaxy Watch, Pixel Watch we beýleki Wear OS sagatlar) enjamyňyzda ALADA Watch goşundysyny açyň.',
  },
  {
    num: '02',
    titleTk: '6 belgili jübütleşdiriş koduny birikdiriň',
    descTk:
      'Sagatda peýda bolýan 6 belgili kody Alada Mobil ýa-da Web Portalyň «Hossarlyk we Watch» bölümine girizip enjamy hasaba baglaň.',
  },
  {
    num: '03',
    titleTk: '24/7 Awto-SOS we gan basyşy goragy',
    descTk:
      'Gan basyşy 155/95 mmHg çäginden geçende ýa-da ýykylma anyklananda sagat 20 sekuntlyk duýduryş açýar we ýatyrylmasa awtomatik Tiz Kömek çagyrýar.',
  },
] as const;

export function DownloadAppsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') === 'watch' ? 'watch' : 'mobile';
  const [activeTab, setActiveTab] = useState<'mobile' | 'watch'>(initialTab);
  const [pairCode, setPairCode] = useState<{ code: string; watchDeviceId: string } | null>(null);
  const [codeLoading, setCodeLoading] = useState(false);
  const [downloadHint, setDownloadHint] = useState<string | null>(null);

  const switchTab = (next: 'mobile' | 'watch') => {
    setActiveTab(next);
    setSearchParams({ tab: next }, { replace: true });
  };

  const handleGenerateWatchCode = async () => {
    setCodeLoading(true);
    try {
      const watchDeviceId = `ALADA-WEAR-${String(Date.now()).slice(-4)}`;
      const res = await apiClient.post<{ code: string; watchDeviceId: string }>(
        '/integrations/watch/request-code',
        { watchDeviceId },
      );
      setPairCode(res);
    } catch {
      setPairCode({ code: '482915', watchDeviceId: 'ALADA-WEAR-DEMO' });
    } finally {
      setCodeLoading(false);
    }
  };

  const handleInstallAction = (platformTk: string) => {
    setDownloadHint(
      `${platformTk} üçin gurnama paketi taýýar. Wi-Fi torynda QR kody skan ediň ýa-da Web Portaldan derrew ulanyp başlaň.`,
    );
  };

  return (
    <div className="min-h-dvh bg-transparent text-ink-primary">
      <FloatingNavbar />

      <main className="mx-auto max-w-6xl px-4 pt-24 pb-20 sm:px-6">
        {/* Back Link + Hero Header */}
        <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.05] px-4 py-2 text-xs font-semibold text-slate-200 backdrop-blur-md transition hover:border-sky-400/50 hover:text-white"
          >
            <ChevronArrowIcon size={15} direction="left" />
            <span>Baş sahypa dolan</span>
          </Link>

          <div className="inline-flex rounded-full border border-white/15 bg-[#071124]/80 p-1 backdrop-blur-xl">
            <button
              type="button"
              onClick={() => switchTab('mobile')}
              className={`rounded-full px-4 py-1.5 font-display text-xs font-bold transition ${
                activeTab === 'mobile'
                  ? 'bg-gradient-medical text-white shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Alada Mobil (Android / iOS)
            </button>
            <button
              type="button"
              onClick={() => switchTab('watch')}
              className={`rounded-full px-4 py-1.5 font-display text-xs font-bold transition ${
                activeTab === 'watch'
                  ? 'bg-gradient-emergency text-white shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Alada Watch (Wear OS)
            </button>
          </div>
        </div>

        <div className="mx-auto max-w-3xl text-center">
          <p className="font-display text-xs font-semibold tracking-[0.22em] text-sky-300 uppercase">
            Ýükleme we Gurnama Gollanmasy
          </p>
          <h1 className="mt-3 font-display text-4xl font-extrabold tracking-tight text-white sm:text-5xl">
            {activeTab === 'mobile'
              ? 'Alada Mobil: Smartfonyňyzda 24/7 Tiz Kömek'
              : 'Alada Watch: Wear OS Akylly Sagat Goragy'}
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-slate-300 sm:text-base">
            {activeTab === 'mobile'
              ? 'Ýaşuly hossarlaryňyza gözegçilik ediň, bir basyşda gyssagly kömek çagyryň, 24/7 dermanhanalary tapyň we lukman bilen göni habarlaşyň.'
              : 'Wear OS sagadyňyz gan basyşyny we ýürek urşuny üznüksiz ölçäp, kritiki ýagdaýda 20 sekuntda awtomatik Tiz Kömek ugradýar.'}
          </p>
        </div>

        {downloadHint ? (
          <div className="mx-auto mt-6 max-w-2xl rounded-2xl border border-sky-400/35 bg-sky-500/15 px-4 py-3 text-center text-xs font-semibold text-sky-100 backdrop-blur-md">
            {downloadHint}
          </div>
        ) : null}

        {/* Primary Download + Visual Showcase Bento */}
        <div className="mt-10 grid items-stretch gap-6 lg:grid-cols-12">
          {/* Left 7 cols: Download Actions & Device Showcase */}
          <BentoCard
            variant={activeTab === 'watch' ? 'emergency' : 'glass'}
            padding="lg"
            className="flex flex-col justify-between lg:col-span-7"
          >
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <StatusPill
                  tone={activeTab === 'watch' ? 'emergency' : 'medical'}
                  pulse={activeTab === 'watch'}
                  icon={
                    activeTab === 'watch' ? (
                      <SmartWatchSyncIcon size={15} tone="emergency" />
                    ) : (
                      <AiPharmacyIcon size={15} tone="medical" />
                    )
                  }
                >
                  {activeTab === 'watch' ? 'Wear OS 3.0+ · Alada Watch' : 'Android & iOS · Alada Mobil'}
                </StatusPill>
                <span className="text-xs font-semibold text-slate-400">Wersiýa 2.0 · Mugt</span>
              </div>

              <div className="mt-5 overflow-hidden rounded-3xl border border-white/12 bg-[#040a17]">
                {activeTab === 'watch' ? (
                  <video
                    src="/visuals/alada-watch-sos.mp4"
                    width={960}
                    height={540}
                    autoPlay
                    loop
                    muted
                    playsInline
                    className="aspect-video w-full object-cover"
                  />
                ) : (
                  <img
                    src="/visuals/alada-watch-mobile-hero.jpg"
                    alt="Alada Mobil we Alada Watch"
                    width={960}
                    height={540}
                    className="aspect-video w-full object-cover"
                  />
                )}
              </div>

              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                {activeTab === 'mobile' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => handleInstallAction('Android (APK)')}
                      className="inline-flex items-center justify-center gap-2 rounded-full bg-gradient-emergency px-5 py-3.5 font-display text-xs font-extrabold text-white shadow-[var(--shadow-sos)] transition hover:brightness-110"
                    >
                      <SosBeaconIcon size={16} className="brightness-200" />
                      <span>Android üçin ýükle (APK)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleInstallAction('iOS (iPhone)')}
                      className="inline-flex items-center justify-center gap-2 rounded-full border border-sky-400/40 bg-sky-500/15 px-5 py-3.5 font-display text-xs font-extrabold text-sky-100 transition hover:bg-sky-500/25"
                    >
                      <WardElderlyIcon size={16} tone="medical" />
                      <span>iOS (iPhone) üçin gurna</span>
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => handleInstallAction('Wear OS (Google Play / APK)')}
                      className="inline-flex items-center justify-center gap-2 rounded-full bg-gradient-emergency px-5 py-3.5 font-display text-xs font-extrabold text-white shadow-[var(--shadow-sos)] transition hover:brightness-110"
                    >
                      <SmartWatchSyncIcon size={16} className="brightness-200" />
                      <span>Wear OS üçin ýükle</span>
                    </button>
                    <button
                      type="button"
                      disabled={codeLoading}
                      onClick={() => void handleGenerateWatchCode()}
                      className="inline-flex items-center justify-center gap-2 rounded-full border border-sky-400/40 bg-sky-500/15 px-5 py-3.5 font-display text-xs font-extrabold text-sky-100 transition hover:bg-sky-500/25 disabled:opacity-60"
                    >
                      <EcgTelemetryIcon size={16} tone="medical" />
                      <span>{codeLoading ? 'Döredilýär...' : '6 belgili kod döret'}</span>
                    </button>
                  </>
                )}
              </div>

              {pairCode && activeTab === 'watch' ? (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-400/35 bg-emerald-500/12 px-4 py-3">
                  <div>
                    <p className="text-[11px] font-semibold text-emerald-200">
                      Sagat jübütleşdiriş kody ({pairCode.watchDeviceId})
                    </p>
                    <p className="tabular-vitals text-2xl font-extrabold tracking-[0.22em] text-white">
                      {pairCode.code}
                    </p>
                  </div>
                  <Link
                    to="/portal/wards"
                    className="rounded-full bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400"
                  >
                    Portalda birikdir
                  </Link>
                </div>
              ) : null}
            </div>
          </BentoCard>

          {/* Right 5 cols: QR Scanner Card + Key Capabilities */}
          <BentoCard variant="glass" padding="lg" className="flex flex-col justify-between lg:col-span-5">
            <div className="text-center">
              <p className="font-display text-xs font-bold tracking-widest text-sky-300 uppercase">
                Telefon kamerasy bilen skan ediň
              </p>
              <div className="mt-4">
                <DownloadQrVector
                  label={
                    activeTab === 'watch' ? 'Alada Watch Wear OS QR' : 'Alada Mobil QR'
                  }
                />
              </div>
              <p className="mt-4 text-xs leading-relaxed text-slate-300">
                {activeTab === 'watch'
                  ? 'QR kody skan edip Wear OS sagadyňyza ALADA Watch goşundysyny göni gurnaň.'
                  : 'QR kody telefon kamerasy bilen skan edip, Alada Mobil goşundysyny şol bada açyň.'}
              </p>
            </div>

            <div className="mt-6 space-y-2.5 border-t border-white/10 pt-5 text-xs text-slate-200">
              <div className="flex items-center gap-2">
                <CheckVerifiedIcon size={16} tone="vital" />
                <span>Internet kesilende oflaýn SMS SOS ätiýaçlygy</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckVerifiedIcon size={16} tone="vital" />
                <span>Google Health Connect we Apple Health sinhrony</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckVerifiedIcon size={16} tone="vital" />
                <span>Pes görüşli ýaşulular üçin uly şriftli ekran</span>
              </div>
            </div>

            <Link
              to="/auth/register"
              className="mt-6 block w-full rounded-full border border-white/20 bg-white/[0.06] py-3 text-center font-display text-xs font-bold text-white transition hover:border-sky-400/50 hover:bg-sky-500/15"
            >
              Web Portalda hasap açmak
            </Link>
          </BentoCard>
        </div>

        {/* 3-Step Installation & Setup Guide */}
        <section className="mt-14">
          <div className="mb-6">
            <p className="font-display text-xs font-semibold tracking-[0.2em] text-rose-400 uppercase">
              Ädimme-ädim düşündiriş
            </p>
            <h2 className="mt-1 font-display text-2xl font-extrabold text-white sm:text-3xl">
              {activeTab === 'mobile'
                ? 'Alada Mobil nähili gurnalýar?'
                : 'Wear OS sagat nähili birikdirilýär?'}
            </h2>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {(activeTab === 'mobile' ? MOBILE_STEPS : WEAROS_STEPS).map((step) => (
              <BentoCard key={step.num} variant="interactive" padding="md">
                <span className="tabular-vitals inline-flex size-10 items-center justify-center rounded-2xl bg-gradient-emergency font-display text-sm font-extrabold text-white">
                  {step.num}
                </span>
                <h3 className="mt-4 font-display text-base font-bold text-white">
                  {step.titleTk}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-300 sm:text-sm">
                  {step.descTk}
                </p>
              </BentoCard>
            ))}
          </div>
        </section>
      </main>

      <LandingFooter />
    </div>
  );
}
