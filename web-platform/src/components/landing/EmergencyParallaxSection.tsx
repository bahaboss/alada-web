import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  AmbulanceBeaconIcon,
  CheckVerifiedIcon,
  HospitalBuildingIcon,
  SmartWatchSyncIcon,
  SosBeaconIcon,
} from '../icons/AladaIcons';
import { ensureGsapPlugins, gsap, prefersReducedMotion } from '../../lib/motion';

const PARALLAX_STAGES = [
  {
    time: '00:00 sek',
    badge: '1-nji Tapgyr · Sensor we Duýujylyk',
    title: 'Goşardaky Alada Watch kritiki üýtgeşmäni şol pursatda duýýar',
    desc: 'Ýaşuly hossaryň gan basyşy 155/95 mmHg çäginden geçende ýa-da gyzyl SOS düwmesine 1 gezek basylanda, sagat GPS koordinatyny we soňky ECG görkezijisini taýýarlaýar.',
    image: '/visuals/parallax-watch-alert.jpg',
    imageAlt: 'Goşardaky Alada Watch akylly sagadynda ýürek-puls tolkuny',
    hudTitle: 'Alada Watch Telemetriýa',
    hudMetric: '175 / 105 mmHg · 126 bpm',
    hudSub: 'Kritiki çäk hasaba alyndy',
    linkTo: '/mobil-sagat',
    linkLabel: ' Sagat we Mobil barada',
    icon: SmartWatchSyncIcon,
    tone: 'emergency' as const,
  },
  {
    time: '00:20 sek',
    badge: '2-nji Tapgyr · Ýalňyş Basyş Goragy we Hossar',
    title: '20 sekuntlyk sesli duýduryş we maşgala hossaryna göni habar',
    desc: 'Tötänleýin basylmalaryň öňüni almak üçin 20 sekuntlyk yzyna sanaş açylýar. Jogap bolmasa serwer çagyryşy awtomatik işjeňleşdirýär we perzentleriniň telefonyna duýduryş iberýär.',
    image: '/visuals/alada-watch-mobile-hero.jpg',
    imageAlt: 'Alada Watch we smartfon arasyndaky Awto-SOS sinhronizasiýasy',
    hudTitle: 'Awto-SOS Eskalasiýa',
    hudMetric: '20s -> PENDING · SMS Ätiýaçlyk',
    hudSub: 'Hossar we Dispetçer habardar',
    linkTo: '/ulgam',
    linkLabel: 'Ulgam arhitekturasy',
    icon: SosBeaconIcon,
    tone: 'amber' as const,
  },
  {
    time: '00:45 sek',
    badge: '3-nji Tapgyr · Akylly Brigada we OSRM Ugur',
    title: 'Iň ýakyn ugurdaş tiz kömek brigadasy hakyky köçe marşruty bilen ugradylýar',
    desc: 'Dispetçer Haversine we OSRM algoritmi arkaly näsaga iň ýakyn Kardiologiýa ýa-da Reanimasiýa brigadasyny 1 basyşda ugradýar; maşgala ulagyň ýakynlaşyşyny kartada göni görýär.',
    image: '/visuals/parallax-ambulance-route.jpg',
    imageAlt: 'Gijeki şaýolda gök marşrut çyzygy bilen barýan tiz kömek ulagy',
    hudTitle: 'OSRM Köçe Marşruty',
    hudMetric: 'Brigada ASB-K01 · 2.3 km',
    hudSub: 'Çaklanylýan baryş wagty: ~4 min',
    linkTo: '/welayatlar',
    linkLabel: '7 Sebit kartasyny gör',
    icon: AmbulanceBeaconIcon,
    tone: 'medical' as const,
  },
  {
    time: '04:30 min',
    badge: '4-nji Tapgyr · Keselhana Öňünden Taýýarlygy',
    title: 'Brigada ýetmänkä keselhananyň nobatçy lukmany näsagyň kartasyny alýar',
    desc: 'Kabul ediji keselhananyň lukman panelinde näsagyň gan topary, allergiýalary, dowamly keselleri we ýoldaky telemetriýasy öňünden açylýar, gymmatly minutlar tygşytlanýar.',
    image: '/visuals/parallax-hospital-ready.jpg',
    imageAlt: 'Keselhananyň kabul ediş bölüminde sanly planşet bilen taýýar duran lukmanlar',
    hudTitle: 'Kliniki Taýýarlyk Paketi',
    hudMetric: 'Gan topary: A(II) Rh+ · Taýýar',
    hudSub: 'Allergiýa we anamnez ugradyldy',
    linkTo: '/auth/register',
    linkLabel: 'Lukmançylyk kartaňy aç',
    icon: HospitalBuildingIcon,
    tone: 'vital' as const,
  },
] as const;

export function EmergencyParallaxSection() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const spineProgressRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (prefersReducedMotion()) return;
    ensureGsapPlugins();

    const ctx = gsap.context(() => {
      // Progressive timeline spine fill across the 4 stages
      if (spineProgressRef.current && sectionRef.current) {
        gsap.fromTo(
          spineProgressRef.current,
          { scaleY: 0 },
          {
            scaleY: 1,
            ease: 'none',
            scrollTrigger: {
              trigger: sectionRef.current,
              start: 'top 65%',
              end: 'bottom 75%',
              scrub: 0.6,
            },
          },
        );
      }

      // Multi-layer depth parallax for each stage row
      const rows = gsap.utils.toArray<HTMLElement>('.alada-parallax-row');
      rows.forEach((row) => {
        const bgImg = row.querySelector<HTMLElement>('.alada-parallax-bg');
        const fgHud = row.querySelector<HTMLElement>('.alada-parallax-hud');
        const copyCol = row.querySelector<HTMLElement>('.alada-parallax-copy');

        if (bgImg) {
          gsap.fromTo(
            bgImg,
            { yPercent: -9, scale: 1.12 },
            {
              yPercent: 9,
              scale: 1.12,
              ease: 'none',
              scrollTrigger: {
                trigger: row,
                start: 'top bottom',
                end: 'bottom top',
                scrub: 0.8,
              },
            },
          );
        }

        if (fgHud) {
          gsap.fromTo(
            fgHud,
            { y: 28 },
            {
              y: -28,
              ease: 'none',
              scrollTrigger: {
                trigger: row,
                start: 'top bottom',
                end: 'bottom top',
                scrub: 0.6,
              },
            },
          );
        }

        if (copyCol) {
          gsap.from(copyCol, {
            y: 26,
            opacity: 0,
            duration: 0.7,
            ease: 'power2.out',
            scrollTrigger: {
              trigger: row,
              start: 'top 82%',
              once: true,
            },
          });
        }
      });
    }, sectionRef);

    return () => ctx.revert();
  }, []);

  return (
    <section
      ref={sectionRef}
      aria-label="Tiz kömek prosesiniň tapgyrlary"
      className="border-t border-white/[0.08] py-20 sm:py-28"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mx-auto max-w-3xl text-center">
          <p className="font-display text-xs font-bold tracking-[0.22em] text-sky-400 uppercase">
            00:00 Sekuntdan Keselhana Çenli
          </p>
          <h2 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-ink-primary sm:text-5xl">
            Tiz kömek zynjyry nähili işleýär?
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-ink-secondary sm:text-base">
            Sahypany aşak süýşüriň: duýujy akylly sagatdan başlap, dispetçer marşrutyna we keselhana
            kabul edişine çenli ähli 4 tapgyr sanly ulgamda utgaşýar.
          </p>
        </div>

        <div className="relative mt-16 space-y-20 sm:space-y-28">
          {/* Center Vertical Scroll Progress Spine on Desktop */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-4 bottom-4 left-1/2 hidden w-px -translate-x-1/2 bg-white/10 lg:block"
          >
            <div
              ref={spineProgressRef}
              className="h-full w-full origin-top bg-gradient-to-b from-rose-500 via-sky-400 to-emerald-400"
            />
          </div>

          {PARALLAX_STAGES.map((stage, idx) => {
            const Icon = stage.icon;
            const reversed = idx % 2 === 1;

            return (
              <article
                key={stage.time}
                className="alada-parallax-row relative grid items-center gap-8 lg:grid-cols-12 lg:gap-14"
              >
                {/* Visual Layer Column (0.85x background + 1.18x foreground HUD) */}
                <div
                  className={`relative lg:col-span-6 ${
                    reversed ? 'lg:order-2' : 'lg:order-1'
                  }`}
                >
                  <div className="relative aspect-[16/10] w-full overflow-hidden rounded-3xl border border-white/15 bg-[#050d1e] shadow-[var(--shadow-bento)]">
                    <img
                      src={stage.image}
                      alt={stage.imageAlt}
                      width={1280}
                      height={800}
                      loading="lazy"
                      className="alada-parallax-bg h-full w-full object-cover will-change-transform"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#040a17]/75 via-transparent to-[#040a17]/25" />

                    {/* Top-left Timestamp Pill */}
                    <div className="alada-cinema-dark absolute top-4 left-4 inline-flex items-center gap-2 rounded-full border border-white/20 bg-[#040a17]/80 px-3.5 py-1.5 backdrop-blur-md">
                      <span className="size-2 rounded-full bg-rose-500" />
                      <span className="tabular-vitals font-display text-xs font-extrabold text-white">
                        {stage.time}
                      </span>
                    </div>
                  </div>

                  {/* Foreground Counter-Parallax Telemetry HUD Card */}
                  <div
                    className={`alada-parallax-hud alada-glass relative z-10 -mt-8 mx-4 rounded-2xl p-4 will-change-transform sm:mx-6 ${
                      reversed ? 'lg:mr-auto lg:ml-5 lg:max-w-xs' : 'lg:mr-5 lg:ml-auto lg:max-w-xs'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-ink-secondary">
                        {stage.hudTitle}
                      </span>
                      <CheckVerifiedIcon size={16} tone="vital" />
                    </div>
                    <p className="tabular-vitals mt-1 font-display text-sm font-extrabold text-ink-primary sm:text-base">
                      {stage.hudMetric}
                    </p>
                    <p className="mt-0.5 text-[11px] text-ink-muted">{stage.hudSub}</p>
                  </div>
                </div>

                {/* Narrative Editorial Column */}
                <div
                  className={`alada-parallax-copy space-y-4 lg:col-span-6 ${
                    reversed ? 'lg:order-1 lg:pr-6' : 'lg:order-2 lg:pl-6'
                  }`}
                >
                  <div className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.04] px-3.5 py-1.5">
                    <Icon size={17} tone={stage.tone} />
                    <span className="font-display text-xs font-bold text-ink-secondary">
                      {stage.badge}
                    </span>
                  </div>

                  <h3 className="font-display text-2xl font-extrabold leading-snug text-ink-primary sm:text-3xl">
                    {stage.title}
                  </h3>

                  <p className="text-sm leading-relaxed text-ink-secondary sm:text-base">
                    {stage.desc}
                  </p>

                  <div className="pt-2">
                    <Link
                      to={stage.linkTo}
                      className="inline-flex items-center gap-2 rounded-full border border-sky-400/35 bg-sky-500/12 px-5 py-2.5 text-xs font-bold text-sky-300 transition hover:bg-sky-500/22"
                    >
                      <span>{stage.linkLabel.trim()}</span>
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
