import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AladaLogoIcon,
  AmbulanceBeaconIcon,
  EcgTelemetryIcon,
  HospitalBuildingIcon,
  SmartWatchSyncIcon,
  SosBeaconIcon,
  WardElderlyIcon,
} from '../../components/icons/AladaIcons';
import { HeroStorySection } from '../../components/landing/HeroStorySection';
import { BentoCard } from '../../components/ui/BentoCard';
import { apiClient } from '../../lib/api-client';

const EmergencyParallaxSection = lazy(() =>
  import('../../components/landing/EmergencyParallaxSection').then((m) => ({
    default: m.EmergencyParallaxSection,
  })),
);

const InteractiveSosLabSection = lazy(() =>
  import('../../components/landing/InteractiveSosLabSection').then((m) => ({
    default: m.InteractiveSosLabSection,
  })),
);

interface PublicStatsSummary {
  totalPeopleCaredFor: number;
  registeredElderlyAndWards: number;
  activeBrigades: number;
  totalHospitals: number;
  totalPharmacies24x7: number;
  completedEmergencyResponses: number;
}

const GATEWAY_CARDS = [
  {
    to: '/ulgam',
    eyebrow: 'Arhitektura we Howpsuzlyk',
    title: 'Ulgam nähili işleýär?',
    desc: '20 sekuntlyk Awto-SOS, Akylly Brigada Saýlaýjy, AI Dermanhana we RBAC howpsuzlyk standartlary.',
    icon: SosBeaconIcon,
    tone: 'emergency' as const,
    cta: 'Ulgamy öwren',
  },
  {
    to: '/welayatlar',
    eyebrow: '7 Sebit · Geografiki Karta',
    title: '5 Welaýat, Aşgabat we Arkadag',
    desc: 'Her sebitdäki keselhanalar, 24/7 dermanhanalar we işjeň tiz kömek brigadalary interaktiw kartada.',
    icon: HospitalBuildingIcon,
    tone: 'medical' as const,
    cta: 'Kartany aç',
  },
  {
    to: '/mobil-sagat',
    eyebrow: 'iOS · Android · Wear OS',
    title: 'Alada Mobil we Akylly Sagat',
    desc: 'Gan basyşy sinhronizasiýasy, oflaýn SMS ätiýaçlygy we ýaşulular üçin 6-sanly kodly sagat goragy.',
    icon: SmartWatchSyncIcon,
    tone: 'amber' as const,
    cta: 'Enjamlary gör',
  },
  {
    to: '/statistika',
    eyebrow: 'Hakyky Wagt Analitika',
    title: 'Janly Sanly Statistika',
    desc: '7 sebit boýunça lukmançylyk örtügi, brigada sany we tamamlanan gyssagly kömek görkezijileri.',
    icon: EcgTelemetryIcon,
    tone: 'vital' as const,
    cta: 'Statistikany gör',
  },
] as const;

export function HomePage() {
  const [stats, setStats] = useState<PublicStatsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const loadStats = useCallback(() => {
    setLoading(true);
    setError(false);
    apiClient
      .get<PublicStatsSummary>('/public/stats')
      .then(setStats)
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  return (
    <div>
      <HeroStorySection />

      {/* 4-Stage Multi-Layer Parallax Emergency Process Story */}
      <Suspense
        fallback={
          <div className="py-16 text-center text-xs font-semibold text-ink-secondary">
            Tiz kömek tapgyrlary ýüklenýär...
          </div>
        }
      >
        <EmergencyParallaxSection />
      </Suspense>

      {/* Live Interactive BP / 20s Auto-SOS Simulator + Reactive 3D 7-Region Orbit */}
      <Suspense
        fallback={
          <div className="py-16 text-center text-xs font-semibold text-ink-secondary">
            Interaktiw 3D simulýator ýüklenýär...
          </div>
        }
      >
        <InteractiveSosLabSection />
      </Suspense>

      {/* Compact Live Digital Stats Preview Strip */}
      <section className="border-t border-white/[0.08] py-12 sm:py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mx-auto flex max-w-2xl flex-col items-center gap-3 text-center">
            <div>
              <p className="font-display text-xs font-semibold tracking-[0.2em] text-sky-400 uppercase">
                Janly Görkezijiler
              </p>
              <h2 className="mt-1 font-display text-2xl font-extrabold text-ink-primary sm:text-3xl">
                Şu pursatda ALADA torynda
              </h2>
            </div>
            <Link
              to="/statistika"
              className="rounded-full border border-white/15 bg-white/[0.05] px-4 py-2 text-xs font-bold text-ink-primary transition hover:border-sky-400/50"
            >
              Doly statistika
            </Link>
          </div>

          {loading ? (
            <div
              role="status"
              className="mt-6 rounded-2xl border border-white/10 bg-white/[0.03] px-5 py-6 text-center text-xs font-semibold text-ink-secondary"
            >
              Görkezijiler ýüklenýär...
            </div>
          ) : error || !stats ? (
            <div
              role="alert"
              className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-5 py-4 text-xs text-ink-primary"
            >
              <span>Janly statistika serweri bilen baglanyşyp bolmady.</span>
              <button
                type="button"
                onClick={loadStats}
                className="rounded-full bg-gradient-medical px-4 py-1.5 font-bold text-white"
              >
                Gaýtadan synan
              </button>
            </div>
          ) : (
            <div className="mt-6 grid grid-cols-2 gap-3.5 lg:grid-cols-4">
              <div className="alada-bento-surface flex items-center gap-3.5 p-4">
                <AladaLogoIcon size={28} />
                <div>
                  <p className="tabular-vitals text-2xl font-extrabold text-ink-primary">
                    {stats.totalPeopleCaredFor}
                  </p>
                  <p className="text-[11px] font-medium text-ink-secondary">Alada edýän adamlarymyz</p>
                </div>
              </div>
              <div className="alada-bento-surface flex items-center gap-3.5 p-4">
                <WardElderlyIcon size={24} tone="amber" />
                <div>
                  <p className="tabular-vitals text-2xl font-extrabold text-ink-primary">
                    {stats.registeredElderlyAndWards}
                  </p>
                  <p className="text-[11px] font-medium text-ink-secondary">Gözegçilikdäki ýaşulular</p>
                </div>
              </div>
              <div className="alada-bento-surface flex items-center gap-3.5 p-4">
                <AmbulanceBeaconIcon size={24} tone="medical" />
                <div>
                  <p className="tabular-vitals text-2xl font-extrabold text-ink-primary">
                    {stats.activeBrigades}
                  </p>
                  <p className="text-[11px] font-medium text-ink-secondary">Işjeň tiz kömek brigadasy</p>
                </div>
              </div>
              <div className="alada-bento-surface flex items-center gap-3.5 p-4">
                <EcgTelemetryIcon size={24} tone="vital" />
                <div>
                  <p className="tabular-vitals text-2xl font-extrabold text-ink-primary">
                    {stats.totalHospitals + stats.totalPharmacies24x7}
                  </p>
                  <p className="text-[11px] font-medium text-ink-secondary">
                    Keselhana we 24/7 dermanhana
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 4-Card Bento Gateway to Dedicated Public Pages */}
      <section className="border-t border-white/[0.08] py-14 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <p className="font-display text-xs font-semibold tracking-[0.2em] text-rose-400 uppercase">
              Ekosistema Bölümleri
            </p>
            <h2 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-ink-primary sm:text-4xl">
              ALADA mümkinçiliklerini bölümler boýunça öwreniň
            </h2>
          </div>

          <div className="mt-8 grid gap-5 sm:grid-cols-2">
            {GATEWAY_CARDS.map((card) => {
              const Icon = card.icon;
              return (
                <Link key={card.to} to={card.to} className="block h-full">
                  <BentoCard
                    variant="interactive"
                    padding="lg"
                    eyebrow={card.eyebrow}
                    title={card.title}
                    icon={<Icon size={22} tone={card.tone} />}
                    className="flex h-full flex-col justify-between"
                  >
                    <p className="text-sm leading-relaxed text-ink-secondary">{card.desc}</p>
                    <div className="mt-5">
                      <span className="inline-flex rounded-full border border-sky-400/35 bg-sky-500/12 px-4 py-1.5 text-xs font-bold text-sky-300">
                        {card.cta}
                      </span>
                    </div>
                  </BentoCard>
                </Link>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
