import { Suspense, lazy, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { REGION_LABELS, Region } from '@alada/shared';
import {
  AmbulanceBeaconIcon,
  CheckVerifiedIcon,
  EcgTelemetryIcon,
  SmartWatchSyncIcon,
  SosBeaconIcon,
} from '../icons/AladaIcons';
import { BentoCard } from '../ui/BentoCard';
import { StatusPill } from '../ui/StatusPill';
import { REGION_CENTERS_WEB } from '../../lib/regions';

const AladaLogo3DScene = lazy(() =>
  import('./AladaLogo3DScene').then((m) => ({ default: m.AladaLogo3DScene })),
);

const REGION_BRIGADE_PREVIEW: Record<
  Region,
  { code: string; spec: string; hospital: string; distanceKm: string; etaMin: number }
> = {
  ASHGABAT: {
    code: 'ASB-K01',
    spec: 'Kardiologiýa brigadasy',
    hospital: 'Halkara Kardiologiýa Merkezi',
    distanceKm: '2.3',
    etaMin: 4,
  },
  ARKADAG: {
    code: 'ARK-R01',
    spec: 'Reanimasiýa brigadasy',
    hospital: 'Arkadag Köpugurly Hassahanasy',
    distanceKm: '1.8',
    etaMin: 3,
  },
  AHAL: {
    code: 'AHL-U02',
    spec: 'Gyssagly kömek brigadasy',
    hospital: 'Ahal Welaýat Hassahanasy (Änew)',
    distanceKm: '3.1',
    etaMin: 5,
  },
  BALKAN: {
    code: 'BLK-K01',
    spec: 'Kardiologiýa brigadasy',
    hospital: 'Balkan Welaýat Gyssagly Merkezi',
    distanceKm: '2.7',
    etaMin: 5,
  },
  DASHOGUZ: {
    code: 'DSZ-U01',
    spec: 'Gyssagly kömek brigadasy',
    hospital: 'Daşoguz Köpugurly Hassahanasy',
    distanceKm: '2.9',
    etaMin: 5,
  },
  LEBAP: {
    code: 'LBP-R01',
    spec: 'Reanimasiýa brigadasy',
    hospital: 'Türkmenabat Gyssagly Lukmançylyk Merkezi',
    distanceKm: '2.5',
    etaMin: 4,
  },
  MARY: {
    code: 'MRY-K01',
    spec: 'Kardiologiýa brigadasy',
    hospital: 'Mary Welaýat Hassahanasy',
    distanceKm: '2.6',
    etaMin: 4,
  },
};

type SimStage = 'monitoring' | 'countdown' | 'dispatched';

export function InteractiveSosLabSection() {
  const [region, setRegion] = useState<Region>(Region.ASHGABAT);
  const [systolic, setSystolic] = useState<number>(124);
  const [stage, setStage] = useState<SimStage>('monitoring');
  const [secondsLeft, setSecondsLeft] = useState<number>(20);

  const diastolic = Math.round(systolic * 0.62);
  const heartRate = systolic >= 155 ? 118 + Math.round((systolic - 155) * 0.6) : 72 + Math.round((systolic - 115) * 0.35);
  const isCriticalBp = systolic >= 155;
  const isAlert = isCriticalBp || stage !== 'monitoring';

  // Auto-trigger 20s countdown when user pushes slider into critical BP (>= 155 mmHg)
  useEffect(() => {
    if (systolic >= 155 && stage === 'monitoring') {
      setSecondsLeft(20);
      setStage('countdown');
    } else if (systolic < 155 && stage === 'countdown') {
      setStage('monitoring');
      setSecondsLeft(20);
    }
  }, [systolic, stage]);

  useEffect(() => {
    if (stage !== 'countdown') return;
    if (secondsLeft <= 0) {
      setStage('dispatched');
      return;
    }
    const timer = window.setTimeout(() => {
      setSecondsLeft((s) => s - 1);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [stage, secondsLeft]);

  const handleManualSos = () => {
    setSystolic(176);
    setSecondsLeft(20);
    setStage('countdown');
  };

  const handleCancel = () => {
    setSystolic(124);
    setSecondsLeft(20);
    setStage('monitoring');
  };

  const brigade = REGION_BRIGADE_PREVIEW[region];
  const coords = REGION_CENTERS_WEB[region];
  const smsPacket = `ALADA#SOS#${coords.lat.toFixed(4)},${coords.lng.toFixed(4)}#BP${systolic}/${diastolic}`;

  return (
    <section className="border-t border-white/[0.08] py-16 sm:py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mx-auto flex max-w-3xl flex-col items-center gap-3 text-center">
          <div>
            <p className="font-display text-xs font-bold tracking-[0.2em] text-rose-400 uppercase">
              Interaktiw 3D we SOS Laboratoriýasy
            </p>
            <h2 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-ink-primary sm:text-4xl">
              Awto-SOS ulgamyny şu ýerde işledip görüň
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
              Gan basyşy slaýderini 155 mmHg çäginden geçirip görüň: Alada Watch 20 sekuntlyk
              duýduryşy açýar, 3D sahna gyzyl SOS tertibine geçýär we saýlanan welaýatda iň ýakyn
              brigada taýýarlanýar.
            </p>
          </div>
          <StatusPill tone={isAlert ? 'emergency' : 'vital'}>
            Synag režimi: hakyky 03 çagyryşy iberilmeýär
          </StatusPill>
        </div>

        {/* 7-Region Orbit Selector */}
        <div className="mt-6 flex flex-wrap justify-center gap-1.5" role="group" aria-label="Synag sebiti">
          {(Object.values(Region) as Region[]).map((r) => {
            const active = r === region;
            return (
              <button
                key={r}
                type="button"
                onClick={() => setRegion(r)}
                aria-pressed={active}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                  active
                    ? 'border-sky-400 bg-sky-500/20 text-sky-300'
                    : 'border-white/12 bg-white/[0.04] text-ink-secondary hover:text-ink-primary'
                }`}
              >
                {REGION_LABELS[r]}
              </button>
            );
          })}
        </div>

        <div className="mt-6 grid items-center gap-6 lg:grid-cols-12">
          {/* Left 7 cols: Interactive Telemetry & 20s Auto-SOS Simulator */}
          <BentoCard
            variant={isAlert ? 'emergency' : 'default'}
            padding="lg"
            className="space-y-5 lg:col-span-7"
            eyebrow={`${REGION_LABELS[region]} · Alada Watch Telemetriýa`}
            title={
              stage === 'dispatched'
                ? `Brigada ${brigade.code} ýola düşdi`
                : stage === 'countdown'
                  ? `Awto-SOS yzyna sanaşy: ${secondsLeft} sekunt`
                  : 'Kadaly saglyk gözegçiligi işjeň'
            }
            icon={
              stage === 'dispatched' ? (
                <AmbulanceBeaconIcon size={22} tone="emergency" />
              ) : (
                <SmartWatchSyncIcon size={22} tone={isAlert ? 'emergency' : 'vital'} />
              )
            }
          >
            {/* Live Digital Vitals Readout */}
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-2xl border border-white/10 bg-canvas/80 p-3.5">
                <span className="text-[11px] font-semibold text-ink-muted">Gan basyşy (BP)</span>
                <p
                  className={`tabular-vitals mt-1 text-xl font-extrabold sm:text-2xl ${
                    isCriticalBp ? 'text-alada-red' : 'text-ink-primary'
                  }`}
                >
                  {systolic}/{diastolic}
                </p>
                <span className="text-[10px] text-ink-muted">Çäk: 155/95 mmHg</span>
              </div>

              <div className="rounded-2xl border border-white/10 bg-canvas/80 p-3.5">
                <span className="text-[11px] font-semibold text-ink-muted">Ýürek urşy (HR)</span>
                <p className="tabular-vitals mt-1 text-xl font-extrabold text-ink-primary sm:text-2xl">
                  {heartRate} <span className="text-xs font-semibold text-ink-muted">bpm</span>
                </p>
                <span className="text-[10px] text-alada-emerald-dark">ECG sinhron</span>
              </div>

              <div className="rounded-2xl border border-white/10 bg-canvas/80 p-3.5">
                <span className="text-[11px] font-semibold text-ink-muted">Ýakyn Brigada</span>
                <p className="tabular-vitals mt-1 text-xl font-extrabold text-sky-400 sm:text-2xl">
                  ~{brigade.etaMin} min
                </p>
                <span className="text-[10px] text-ink-muted">{brigade.distanceKm} km OSRM</span>
              </div>
            </div>

            {/* Interactive Systolic BP Slider + Presets */}
            <div className="space-y-2.5 rounded-2xl border border-white/10 bg-canvas/65 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="sim-bp-slider" className="text-xs font-bold text-ink-primary">
                  Sistoliki gan basyşyny üýtgedip görüň: {systolic} mmHg
                </label>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={handleCancel}
                    className="rounded-full border border-white/12 bg-white/[0.05] px-2.5 py-1 text-[11px] font-semibold text-ink-secondary hover:text-ink-primary"
                  >
                    124 Kadaly
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStage('monitoring');
                      setSystolic(146);
                    }}
                    className="rounded-full border border-amber-400/35 bg-amber-500/12 px-2.5 py-1 text-[11px] font-semibold text-amber-300"
                  >
                    146 Ýokary
                  </button>
                  <button
                    type="button"
                    onClick={handleManualSos}
                    className="rounded-full border border-rose-500/45 bg-rose-500/20 px-2.5 py-1 text-[11px] font-bold text-rose-300"
                  >
                    176 Kritiki SOS
                  </button>
                </div>
              </div>

              <input
                id="sim-bp-slider"
                type="range"
                min={110}
                max={195}
                step={1}
                value={systolic}
                onChange={(e) => setSystolic(Number(e.target.value))}
                className="h-2 w-full accent-rose-500"
              />
            </div>

            {/* Dynamic Stage Action & Dispatch Packet */}
            {stage === 'countdown' ? (
              <div className="space-y-3 rounded-2xl border border-rose-500/40 bg-rose-500/15 p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <SosBeaconIcon size={20} />
                    <span className="font-display text-xs font-extrabold text-ink-primary sm:text-sm">
                      Dispetçere awtomatik iberilmegine {secondsLeft}s galdy
                    </span>
                  </div>
                  <span className="tabular-vitals rounded-full bg-rose-600 px-3 py-1 text-xs font-extrabold text-white">
                    {secondsLeft}s
                  </span>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => setStage('dispatched')}
                    className="flex-1 rounded-full bg-gradient-emergency py-2.5 text-xs font-bold text-white shadow-sm"
                  >
                    Garaşman derrew ugrat
                  </button>
                  <button
                    type="button"
                    onClick={handleCancel}
                    className="rounded-full border border-white/20 bg-canvas px-4 py-2.5 text-xs font-bold text-ink-primary"
                  >
                    Ýatyrmak
                  </button>
                </div>
              </div>
            ) : stage === 'dispatched' ? (
              <div className="space-y-3 rounded-2xl border border-emerald-400/35 bg-emerald-500/12 p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-display font-extrabold text-ink-primary">
                    <CheckVerifiedIcon size={17} tone="vital" />
                    {brigade.code} ({brigade.spec}) ugradyldy
                  </span>
                  <button
                    type="button"
                    onClick={handleCancel}
                    className="rounded-full border border-white/15 bg-canvas px-3 py-1 text-[11px] font-bold text-ink-primary"
                  >
                    Täzeden synap gör
                  </button>
                </div>
                <p className="text-ink-secondary">
                  Kabul ediji keselhana: <strong className="text-ink-primary">{brigade.hospital}</strong>
                </p>
                <div className="rounded-xl border border-white/10 bg-canvas/85 px-3 py-2">
                  <span className="text-[10px] font-semibold text-ink-muted">
                    Oflaýn SMS ätiýaçlyk paketi:
                  </span>
                  <code className="mt-0.5 block font-mono text-[11px] font-bold text-sky-400">
                    {smsPacket}
                  </code>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleManualSos}
                  className="inline-flex items-center gap-2 rounded-full bg-gradient-emergency px-5 py-2.5 text-xs font-bold text-white shadow-[var(--shadow-sos)] transition hover:brightness-110"
                >
                  <SosBeaconIcon size={16} />
                  <span>1-Basyşly SOS Synagy</span>
                </button>
                <Link
                  to="/auth/register"
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.05] px-4 py-2.5 text-xs font-bold text-ink-primary transition hover:border-sky-400/50"
                >
                  <EcgTelemetryIcon size={15} tone="medical" />
                  <span>Öz lukmançylyk kartaňy aç</span>
                </Link>
              </div>
            )}
          </BentoCard>

          {/* Right 5 cols: Live Reactive 3D Scene + 7-Region Satellite Orbit */}
          <div className="flex flex-col items-center lg:col-span-5">
            <Suspense
              fallback={
                <div className="flex h-[340px] w-full items-center justify-center rounded-3xl border border-white/10 bg-white/[0.03] text-xs font-semibold text-ink-secondary">
                  3D sahna ýüklenýär...
                </div>
              }
            >
              <AladaLogo3DScene alertMode={isAlert} activeRegion={region} />
            </Suspense>
            <p className="mt-2 text-center text-xs text-ink-muted">
              {isAlert
                ? '3D SOS Režimi: Gyzyl ýürek-puls yşyklandyrmasy we tizleşen sebit orbitasy'
                : 'Syçanjyk bilen aýlaň ýa-da ýakynlaşdyryň · 7 tegelek hemra 7 sebiti aňladýar'}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
