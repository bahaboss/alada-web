import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AiPharmacyIcon,
  AmbulanceBeaconIcon,
  BloodDropIcon,
  CheckVerifiedIcon,
  HospitalBuildingIcon,
  OpenSourceLayersIcon,
  ShiftCalendarIcon,
  SmartWatchSyncIcon,
  SosBeaconIcon,
  VisionAccessibilityIcon,
  WardElderlyIcon,
} from '../../components/icons/AladaIcons';
import { BentoCard } from '../../components/ui/BentoCard';
import { MedicalDisclaimerBanner } from '../../components/ui/MedicalDisclaimerBanner';
import { StatusPill } from '../../components/ui/StatusPill';
import { apiClient } from '../../lib/api-client';

interface SecuritySummaryResponse {
  systemName: string;
  version: string;
  titleTk: string;
  privacyAndDemoMode: {
    anonymizedDemoModeActive: boolean;
    syntheticDataOnly: boolean;
    explicitGpsConsentEnforced: boolean;
    medicalDisclaimerTk: string;
    summaryTk: string;
  };
  encryptionAndSecurityStandards: Array<{
    code: string;
    nameTk: string;
    detailTk: string;
  }>;
  rbacRoles: Array<{
    role: string;
    labelTk: string;
    permissionsTk: string;
  }>;
  openSourceAttributions: Array<{
    name: string;
    license: string;
    purposeTk: string;
  }>;
}

const TIMELINE_STEPS = [
  {
    step: '01',
    title: 'Alada Watch / Mobil Dawleniýa we SOS',
    short: '1 basyş ýa-da awto-sensor',
    detail:
      'Raýat ýa-da ýaşuly hossar akylly sagatda 1 basyş bilen SOS açýar, ýa-da gan basyşy 155/95 mmHg çäginden geçende sensorlar awtomatik duýduryş döredýär.',
    icon: SmartWatchSyncIcon,
    tone: 'emergency' as const,
  },
  {
    step: '02',
    title: '20 sekuntlyk duýduryş we hossara habar',
    short: 'Ýalňyş basyş goragy',
    detail:
      'Ekranda sesli we titreýän 20 sekuntlyk yzyna sanaş başlaýar. Näsag ýatyrmasa, serwer çagyryşy awtomatik PENDING derejesine geçirip maşgala hossaryna habar berýär.',
    icon: SosBeaconIcon,
    tone: 'amber' as const,
  },
  {
    step: '03',
    title: 'Dispetçer we Akylly Brigada Saýlaýjy',
    short: 'Haversine + OSRM marşrut',
    detail:
      'Dispetçer merkezinde näsagyň gan topary, allergiýalary we GPS nokady açylýar. Akylly saýlaýjy iň ýakyn ugurdaş brigadany (Kardiologiýa, Reanimasiýa ýa-da Umumy) teklip edýär.',
    icon: AmbulanceBeaconIcon,
    tone: 'medical' as const,
  },
  {
    step: '04',
    title: 'Hassahana taýýarlygy we lukman kabul edişi',
    short: 'Kliniki maglumat geçişi',
    detail:
      'Brigada ýolda wagty iň ýakyn keselhananyň nobatçy lukmanyna anonim kliniki gysgaça maglumat we baryş wagty (ETA) ugradylýar.',
    icon: HospitalBuildingIcon,
    tone: 'vital' as const,
  },
] as const;

const CAPABILITIES = [
  {
    title: 'AI Dermanhana we Alamat Barlagy',
    desc: 'Alamatlaryň howp derejesini kesgitleýär, ilkinji kömek maslahatyny we iň ýakyn 24/7 dermanhanany görkezýär.',
    icon: AiPharmacyIcon,
    tone: 'vital' as const,
  },
  {
    title: 'Ýaşuly Hossarlyk we Derman Tertibi',
    desc: 'Ene-atalaryň gan basyşyny, derman kabul ediş wagtlaryny we GPS razylygyny bir ekrandan yzarlamak.',
    icon: WardElderlyIcon,
    tone: 'amber' as const,
  },
  {
    title: 'Sebitleýin Gan Donorçylygy Tory',
    desc: '5 welaýat, Aşgabat we Arkadag boýunça gan toparyna görä gyssagly donor talaplaryny utgaşdyrmak.',
    icon: BloodDropIcon,
    tone: 'emergency' as const,
  },
  {
    title: 'Lukmana Ýazylmak we Çat',
    desc: 'Ýüzbe-ýüz kabul edişe ýazylmak hem-de şahsy we nobatçy lukman bilen göni onlaýn maslahat.',
    icon: ShiftCalendarIcon,
    tone: 'medical' as const,
  },
  {
    title: 'Awto-Elýeterlilik (Görüş we Maýyplyk)',
    desc: 'Pes görüş ýa-da maýyplyk bellige alnanda interfeýs awtomatik 1.25x–1.4x şrift we ýokary kontrast tertibine geçýär.',
    icon: VisionAccessibilityIcon,
    tone: 'medical' as const,
  },
] as const;

export function SystemPage() {
  const [activeStep, setActiveStep] = useState(0);
  const [security, setSecurity] = useState<SecuritySummaryResponse | null>(null);
  const [secLoading, setSecLoading] = useState(true);
  const [secError, setSecError] = useState(false);

  const loadSecurity = useCallback(() => {
    setSecLoading(true);
    setSecError(false);
    apiClient
      .get<SecuritySummaryResponse>('/system/security-summary')
      .then(setSecurity)
      .catch(() => setSecError(true))
      .finally(() => setSecLoading(false));
  }, []);

  useEffect(() => {
    loadSecurity();
  }, [loadSecurity]);

  const currentStep = TIMELINE_STEPS[activeStep];
  const ActiveIcon = currentStep.icon;

  return (
    <div className="mx-auto max-w-6xl space-y-16 px-4 pt-24 pb-20 sm:px-6">
      {/* Page Header */}
      <section className="mx-auto max-w-3xl text-center">
        <p className="font-display text-xs font-bold tracking-[0.2em] text-sky-400 uppercase">
          ALADA Ulgam Arhitekturasy
        </p>
        <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-ink-primary sm:text-5xl">
          Gyssagly kömegiň 4 basgançakly sanly ulgamy
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-ink-secondary sm:text-base">
          Akylly sagatdan we telefondan başlap, dispetçer merkezine hem-de keselhana çenli her bir
          ädim bir bitewi real-wagt torynda utgaşýar.
        </p>
      </section>

      {/* Interactive 4-Step Crystal Timeline */}
      <section className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {TIMELINE_STEPS.map((item, idx) => {
            const Icon = item.icon;
            const selected = idx === activeStep;
            return (
              <button
                key={item.step}
                type="button"
                onClick={() => setActiveStep(idx)}
                aria-pressed={selected}
                className={`rounded-3xl border p-4 text-left transition ${
                  selected
                    ? 'border-sky-400/60 bg-sky-500/15 shadow-sm'
                    : 'border-white/10 bg-white/[0.03] hover:border-white/25'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="tabular-vitals font-display text-xs font-extrabold text-sky-400">
                    ÄDIM {item.step}
                  </span>
                  <Icon size={20} tone={item.tone} />
                </div>
                <p className="mt-3 font-display text-sm font-bold text-ink-primary">{item.title}</p>
                <p className="mt-1 text-xs text-ink-muted">{item.short}</p>
              </button>
            );
          })}
        </div>

        <BentoCard
          variant="glass"
          padding="lg"
          eyebrow={`Ädim ${currentStep.step} / 04`}
          title={currentStep.title}
          icon={<ActiveIcon size={24} tone={currentStep.tone} />}
          headerAction={
            <Link
              to="/auth/register"
              className="rounded-full bg-gradient-emergency px-4 py-2 text-xs font-bold text-white"
            >
              Hasaba dur
            </Link>
          }
        >
          <p className="text-sm leading-relaxed text-ink-secondary sm:text-base">
            {currentStep.detail}
          </p>
        </BentoCard>
      </section>

      {/* Core Capabilities Bento Grid */}
      <section className="space-y-6">
        <div className="mx-auto max-w-2xl text-center">
          <p className="font-display text-xs font-bold tracking-[0.2em] text-rose-400 uppercase">
            Esasy Mümkinçilikler
          </p>
          <h2 className="mt-1 font-display text-2xl font-extrabold text-ink-primary sm:text-3xl">
            Raýatlar we maşgalalar üçin bitewi hyzmatlar
          </h2>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {CAPABILITIES.map((cap) => {
            const Icon = cap.icon;
            return (
              <BentoCard
                key={cap.title}
                padding="md"
                title={cap.title}
                icon={<Icon size={20} tone={cap.tone} />}
              >
                <p className="text-xs leading-relaxed text-ink-secondary sm:text-sm">{cap.desc}</p>
              </BentoCard>
            );
          })}
        </div>
      </section>

      {/* Live Security, RBAC & Open-Source Attributions from GET /api/system/security-summary */}
      <section className="space-y-6 border-t border-white/[0.08] pt-12">
        <div className="mx-auto flex max-w-2xl flex-col items-center gap-3 text-center">
          <div>
            <p className="font-display text-xs font-bold tracking-[0.2em] text-sky-400 uppercase">
              Howpsuzlyk we Etika
            </p>
            <h2 className="mt-1 font-display text-2xl font-extrabold text-ink-primary sm:text-3xl">
              {security?.titleTk ?? 'Howpsuzlyk Arhitekturasy we Açyk Çeşmeler'}
            </h2>
          </div>
          {security ? (
            <StatusPill tone="vital" icon={<CheckVerifiedIcon size={14} tone="vital" />}>
              Wersiýa {security.version}
            </StatusPill>
          ) : null}
        </div>

        <MedicalDisclaimerBanner />

        {secLoading ? (
          <div
            role="status"
            className="rounded-2xl border border-white/10 bg-white/[0.03] px-5 py-8 text-center text-xs font-semibold text-ink-secondary"
          >
            Howpsuzlyk maglumatlary serwerden ýüklenýär...
          </div>
        ) : secError || !security ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-5 py-4 text-xs text-ink-primary"
          >
            <span>Howpsuzlyk maglumatlaryny ýükläp bolmady.</span>
            <button
              type="button"
              onClick={loadSecurity}
              className="rounded-full bg-gradient-medical px-4 py-1.5 font-bold text-white"
            >
              Gaýtadan synan
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="grid gap-4 md:grid-cols-2">
              {security.encryptionAndSecurityStandards.map((std) => (
                <BentoCard
                  key={std.code}
                  padding="md"
                  eyebrow={std.code}
                  title={std.nameTk}
                  icon={<CheckVerifiedIcon size={20} tone="vital" />}
                >
                  <p className="text-xs leading-relaxed text-ink-secondary">{std.detailTk}</p>
                </BentoCard>
              ))}
            </div>

            <BentoCard
              padding="md"
              eyebrow="RBAC Rol Goragy"
              title="Ulgamdaky hukuk derejeleri"
            >
              <div className="grid gap-3 sm:grid-cols-2">
                {security.rbacRoles.map((r) => (
                  <div
                    key={r.role}
                    className="rounded-2xl border border-slate-900/10 bg-canvas/70 p-3.5"
                  >
                    <p className="font-display text-xs font-bold text-ink-primary">{r.labelTk}</p>
                    <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                      {r.permissionsTk}
                    </p>
                  </div>
                ))}
              </div>
            </BentoCard>

            <BentoCard
              padding="md"
              eyebrow="Açyk Çeşmeler"
              title="Ulanylýan ygtyýarnamaly tehnologiýalar"
              icon={<OpenSourceLayersIcon size={20} tone="medical" />}
            >
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {security.openSourceAttributions.map((lib) => (
                  <div
                    key={lib.name}
                    className="rounded-2xl border border-slate-900/10 bg-canvas/70 p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-display text-xs font-bold text-ink-primary">{lib.name}</p>
                      <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-300">
                        {lib.license}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-ink-secondary">{lib.purposeTk}</p>
                  </div>
                ))}
              </div>
            </BentoCard>
          </div>
        )}
      </section>
    </div>
  );
}
