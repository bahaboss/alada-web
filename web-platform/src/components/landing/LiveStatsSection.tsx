import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AladaLogoIcon,
  AmbulanceBeaconIcon,
  EcgTelemetryIcon,
  WardElderlyIcon,
} from '../icons/AladaIcons';
import { BentoCard } from '../ui/BentoCard';
import { apiClient } from '../../lib/api-client';
import { animateDigitalCounter, ensureGsapPlugins, ScrollTrigger } from '../../lib/motion';

interface PublicStatsResponse {
  totalPeopleCaredFor: number;
  registeredCitizens: number;
  registeredElderlyAndWards: number;
  activeBrigades: number;
  totalBrigades: number;
  totalHospitals: number;
  totalPharmacies24x7: number;
  completedEmergencyResponses: number;
}

export function LiveStatsSection() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const counterRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const [stats, setStats] = useState<PublicStatsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const fetchStats = useCallback(() => {
    setLoading(true);
    setError(false);
    apiClient
      .get<PublicStatsResponse>('/public/stats')
      .then((data) => {
        setStats(data);
      })
      .catch(() => {
        setError(true);
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  const kpiItems = stats
    ? [
        {
          labelTk: 'Alada edýän adamlarymyz',
          subTk: `${stats.totalHospitals} keselhana we ${stats.totalPharmacies24x7} gije-gündiz dermanhana bilen bagly`,
          value: stats.totalPeopleCaredFor,
          icon: <AladaLogoIcon size={22} tone="emergency" />,
        },
        {
          labelTk: 'Gözegçilikdäki garry-ýaşulular',
          subTk: 'Alada Watch we maşgala hossarlyk goragy astynda',
          value: stats.registeredElderlyAndWards,
          icon: <WardElderlyIcon size={22} tone="amber" />,
        },
        {
          labelTk: 'Işjeň tiz kömek brigadalary',
          subTk: `${stats.totalBrigades} brigadadan häzir nobatçylykda duranlar`,
          value: stats.activeBrigades,
          icon: <AmbulanceBeaconIcon size={22} tone="medical" />,
        },
        {
          labelTk: 'Tamamlanan gyssagly kömekler',
          subTk: 'Ulgam arkaly hasaba alnan we tamamlanan SOS çagyryşlary',
          value: stats.completedEmergencyResponses,
          icon: <EcgTelemetryIcon size={22} tone="vital" />,
        },
      ]
    : [];

  useEffect(() => {
    if (!stats) return;
    ensureGsapPlugins();
    const section = sectionRef.current;
    if (!section) return;

    const trigger = ScrollTrigger.create({
      trigger: section,
      start: 'top 80%',
      once: true,
      onEnter: () => {
        kpiItems.forEach((item, index) => {
          const el = counterRefs.current[index];
          if (el) {
            animateDigitalCounter({
              element: el,
              to: item.value,
              duration: 1.2,
              suffix: '',
            });
          }
        });
      },
    });

    return () => {
      trigger.kill();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stats]);

  return (
    <section id="statistika" ref={sectionRef} className="border-t border-white/[0.08] py-16 sm:py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <p className="font-display text-xs font-semibold tracking-[0.2em] text-rose-400 uppercase">
            Janly Statistika
          </p>
          <h2 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
            Sanlar bilen ölçelýän tizlik
          </h2>
          <p className="mt-2 text-sm text-slate-400 sm:text-base">
            Ýurt boýunça tiz kömek ulgamynyň şu pursatdaky hakyky görkezijileri.
          </p>
        </div>

        {loading ? (
          <div
            role="status"
            className="mt-10 rounded-3xl border border-white/10 bg-white/[0.03] px-6 py-10 text-center text-sm text-ink-secondary"
          >
            Statistika maglumatlary serwerden ýüklenýär...
          </div>
        ) : error || !stats ? (
          <div
            role="alert"
            className="mt-10 flex flex-col items-center justify-center gap-3 rounded-3xl border border-rose-500/30 bg-rose-500/10 px-6 py-8 text-center"
          >
            <p className="text-sm font-semibold text-ink-primary">
              Statistika serweri bilen baglanyşyp bolmady.
            </p>
            <button
              type="button"
              onClick={fetchStats}
              className="rounded-full bg-gradient-medical px-5 py-2 text-xs font-bold text-white"
            >
              Gaýtadan synan
            </button>
          </div>
        ) : (
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {kpiItems.map((item, idx) => (
              <BentoCard key={item.labelTk} variant="interactive" padding="md">
                <div className="flex items-center justify-between">
                  <span className="inline-flex size-11 items-center justify-center rounded-2xl border border-slate-900/8 bg-canvas">
                    {item.icon}
                  </span>
                  <span className="rounded-full bg-slate-900/5 px-2.5 py-1 text-[10px] font-bold text-ink-muted uppercase">
                    Janly
                  </span>
                </div>

                <p className="tabular-vitals mt-5 text-4xl font-extrabold tracking-tight text-ink-primary sm:text-5xl">
                  <span
                    ref={(el) => {
                      counterRefs.current[idx] = el;
                    }}
                  >
                    {item.value}
                  </span>
                </p>

                <h3 className="mt-2 font-display text-sm font-bold text-ink-primary sm:text-base">
                  {item.labelTk}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-ink-secondary">{item.subTk}</p>
              </BentoCard>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
