import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AiPharmacyIcon,
  AmbulanceBeaconIcon,
  CheckVerifiedIcon,
  ConsultationChatIcon,
  EcgTelemetryIcon,
  MedicationPillIcon,
  SmartWatchSyncIcon,
  SosBeaconIcon,
  WardElderlyIcon,
} from '../../components/icons/AladaIcons';
import { BentoCard } from '../../components/ui/BentoCard';
import { StatusPill } from '../../components/ui/StatusPill';

const WATCH_OLED_CARDS = [
  {
    code: 'SOS',
    title: 'GPS + 1-Basyşly SOS',
    value: '37.96°N · 58.33°E',
    note: 'Ýokary kontrastly gyzyl SOS düwmesi',
    tone: 'border-rose-500/45 text-rose-300',
  },
  {
    code: '20s',
    title: 'Dawleniýa Awto-SOS',
    value: '155 / 95 mmHg',
    note: '20 sekuntlyk sesli we titreýän duýduryş',
    tone: 'border-amber-400/45 text-amber-300',
  },
  {
    code: 'ETA',
    title: 'Brigada Ýolda',
    value: 'B-01 · OSRM',
    note: 'Ugradylan brigadanyň göni ýakynlaşyşy',
    tone: 'border-sky-400/45 text-sky-300',
  },
  {
    code: '6-SAN',
    title: '6-Sanly Kod Jübütleşdiriş',
    value: '482 910',
    note: 'Parolsyz çalt hossar baglanyşygy',
    tone: 'border-emerald-400/45 text-emerald-300',
  },
] as const;

export function DevicesPage() {
  const [activeTab, setActiveTab] = useState<'mobile' | 'watch'>('mobile');

  return (
    <div className="mx-auto max-w-6xl space-y-12 px-4 pt-24 pb-20 sm:px-6">
      {/* Header + Device Switcher */}
      <div className="mx-auto flex max-w-3xl flex-col items-center gap-5 text-center">
        <div>
          <p className="font-display text-xs font-bold tracking-[0.2em] text-sky-400 uppercase">
            ALADA Mobil we Wear OS
          </p>
          <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-ink-primary sm:text-5xl">
            Smartfon we Akylly Sagat bir bitewi goragda
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-secondary sm:text-base">
            Ýaşulular üçin sade akylly sagat interfeýsi hem-de maşgala hossarlary üçin doly
            funksionally ykjam goşundy.
          </p>
        </div>

        <div className="inline-flex rounded-full border border-white/15 bg-white/[0.05] p-1">
          <button
            type="button"
            onClick={() => setActiveTab('mobile')}
            className={`rounded-full px-4 py-2 text-xs font-bold transition ${
              activeTab === 'mobile'
                ? 'bg-gradient-medical text-white shadow-sm'
                : 'text-ink-secondary hover:text-ink-primary'
            }`}
          >
            ALADA Mobil
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('watch')}
            className={`rounded-full px-4 py-2 text-xs font-bold transition ${
              activeTab === 'watch'
                ? 'bg-gradient-emergency text-white shadow-sm'
                : 'text-ink-secondary hover:text-ink-primary'
            }`}
          >
            ALADA Wear OS
          </button>
        </div>
      </div>

      {activeTab === 'mobile' ? (
        <div className="grid items-stretch gap-6 lg:grid-cols-12">
          <BentoCard
            variant="glass"
            padding="lg"
            eyebrow="iOS · Android · PWA"
            title="ALADA Mobil: Raýat we Hossarlar üçin"
            icon={<AiPharmacyIcon size={22} tone="medical" />}
            className="flex flex-col justify-between lg:col-span-7"
          >
            <div className="relative overflow-hidden rounded-3xl border border-sky-400/25 bg-[#061124] p-2.5">
              <img
                src="/visuals/alada-watch-mobile-hero.jpg"
                alt="ALADA Mobil we Alada Watch sinhron interfeýsi"
                width={960}
                height={540}
                className="aspect-video w-full rounded-2xl object-cover"
              />
              <div className="alada-glass absolute top-5 left-5 rounded-2xl px-3.5 py-2">
                <span className="text-[11px] font-bold text-ink-primary">
                  Health Connect & Apple HealthKit
                </span>
                <p className="tabular-vitals text-xs font-extrabold text-alada-emerald-dark">
                  Gan basyşy · Ýürek urşy · SpO₂
                </p>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                to="/auth/register"
                className="rounded-full bg-gradient-emergency px-6 py-3 text-xs font-bold text-white shadow-[var(--shadow-sos)]"
              >
                Hasaba dur we başla
              </Link>
              <Link
                to="/download?tab=mobile"
                className="rounded-full border border-white/15 bg-white/[0.05] px-5 py-3 text-xs font-bold text-ink-primary transition hover:border-sky-400/50"
              >
                Ýükleme gollanmasy
              </Link>
            </div>
          </BentoCard>

          <div className="space-y-4 lg:col-span-5">
            <BentoCard
              padding="md"
              title="Oflaýn SMS SOS ätiýaçlygy"
              icon={<AmbulanceBeaconIcon size={20} tone="emergency" />}
            >
              <p className="text-xs leading-relaxed text-ink-secondary">
                Internet ýok ýerinde telefon gysga SMS formatynda koordinaty we gan basyşyny
                dispetçer şlýuzyna iberýär:
              </p>
              <code className="mt-2 block rounded-xl border border-white/10 bg-canvas px-3 py-2 text-[11px] font-bold text-sky-300">
                ALADA#SOS#37.9601,58.3261#BP175/105
              </code>
            </BentoCard>

            <BentoCard
              padding="md"
              title="Derman ýatlatmalary we Hossarlyk"
              icon={<MedicationPillIcon size={20} tone="vital" />}
            >
              <p className="text-xs leading-relaxed text-ink-secondary">
                Ýaşulularyň derman kabul ediş wagty geçirilen ýagdaýynda hossara awtomatik
                duýduryş iberilýär.
              </p>
            </BentoCard>

            <BentoCard
              padding="md"
              title="Şahsy we Nobatçy lukman çaty"
              icon={<ConsultationChatIcon size={20} tone="medical" />}
            >
              <p className="text-xs leading-relaxed text-ink-secondary">
                Öz saýlan lukmanyňyz ýa-da 24/7 nobatçy lukman topary bilen göni ýazyşyk we
                telemetriýa paýlaşygy.
              </p>
            </BentoCard>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid items-stretch gap-6 lg:grid-cols-12">
            <BentoCard
              variant="emergency"
              padding="lg"
              eyebrow="Wear OS 3.0+ · Tegelek OLED"
              title="ALADA Watch: Özbaşdak Awto-SOS goragy"
              icon={<SmartWatchSyncIcon size={22} tone="emergency" />}
              className="flex flex-col justify-between lg:col-span-6"
            >
              <div className="overflow-hidden rounded-3xl border border-rose-500/30 bg-[#050b18] p-2">
                <video
                  src="/visuals/alada-watch-sos.mp4"
                  width={960}
                  height={540}
                  autoPlay
                  loop
                  muted
                  playsInline
                  className="aspect-video w-full rounded-2xl object-cover"
                />
              </div>

              <div className="mt-5 flex flex-wrap gap-3">
                <Link
                  to="/download?tab=watch"
                  className="rounded-full bg-gradient-emergency px-6 py-3 text-xs font-bold text-white shadow-[var(--shadow-sos)]"
                >
                  6-sanly kod bilen birikdir
                </Link>
                <Link
                  to="/auth/register"
                  className="rounded-full border border-white/15 bg-white/[0.05] px-5 py-3 text-xs font-bold text-ink-primary"
                >
                  Hasaba dur
                </Link>
              </div>
            </BentoCard>

            {/* 4 Dark OLED Circular Watch Preview Cards */}
            <div className="grid grid-cols-2 gap-4 lg:col-span-6">
              {WATCH_OLED_CARDS.map((card) => (
                <div
                  key={card.code}
                  className="alada-cinema-dark flex flex-col items-center justify-center rounded-3xl border border-white/12 bg-[#040914] p-4 text-center"
                >
                  <div
                    className={`flex size-28 flex-col items-center justify-center rounded-full border-2 bg-[#071022] p-2 shadow-inner ${card.tone}`}
                  >
                    <span className="font-display text-[10px] font-extrabold tracking-widest uppercase opacity-80">
                      {card.code}
                    </span>
                    <span className="tabular-vitals mt-1 text-xs font-extrabold text-white">
                      {card.value}
                    </span>
                  </div>
                  <h2 className="mt-3 font-display text-xs font-bold text-white">{card.title}</h2>
                  <p className="mt-1 text-[11px] text-slate-400">{card.note}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-white/10 bg-white/[0.03] px-5 py-4 text-xs text-ink-secondary">
            <div className="flex flex-wrap gap-4">
              <span className="inline-flex items-center gap-1.5 font-semibold text-ink-primary">
                <CheckVerifiedIcon size={15} tone="vital" /> Uly şriftli okalýan ekran
              </span>
              <span className="inline-flex items-center gap-1.5 font-semibold text-ink-primary">
                <WardElderlyIcon size={15} tone="amber" /> Ýaşulular üçin ýönekeý dolandyryş
              </span>
              <span className="inline-flex items-center gap-1.5 font-semibold text-ink-primary">
                <EcgTelemetryIcon size={15} tone="emergency" /> Üznüksiz gan basyşy gözegçiligi
              </span>
            </div>
            <StatusPill tone="medical" icon={<SosBeaconIcon size={14} />}>
              Socket.IO Real-Wagt
            </StatusPill>
          </div>
        </div>
      )}
    </div>
  );
}
