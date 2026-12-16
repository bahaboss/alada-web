import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  BLOOD_TYPE_LABELS,
  BloodType,
  Gender,
  REGION_LABELS,
  Region,
  SocketEvents,
  TelemetrySource,
  VisionLevel,
} from '@alada/shared';
import {
  AmbulanceBeaconIcon,
  CheckVerifiedIcon,
  EcgTelemetryIcon,
  SmartWatchSyncIcon,
  SosBeaconIcon,
  WardElderlyIcon,
} from '../../components/icons/AladaIcons';
import { BentoCard } from '../../components/ui/BentoCard';
import { StatusPill } from '../../components/ui/StatusPill';
import { useSocketEvent } from '../../context/SocketContext';
import { apiClient } from '../../lib/api-client';
import { REGION_CENTERS_WEB } from '../../lib/regions';

interface WardRecord {
  id: string;
  wardProfileId: string;
  relation: string;
  isElderlyPriority: boolean;
  watchDeviceId: string | null;
  bpThresholdSys: number;
  bpThresholdDia: number;
  wardProfile: {
    id: string;
    firstName: string;
    lastName: string;
    age: number;
    bloodType: BloodType;
    region: Region;
    gpsConsent: boolean;
    gpsLat: number | null;
    gpsLng: number | null;
    allergies: string | null;
    chronicDiseases: string | null;
    telemetry: Array<{
      id: string;
      systolicBp: number | null;
      diastolicBp: number | null;
      heartRate: number | null;
      spo2: number | null;
      isAnomaly: boolean;
      recordedAt: string;
    }>;
  };
}

export function WardsPage() {
  const [wards, setWards] = useState<WardRecord[]>([]);
  const [expandedWardId, setExpandedWardId] = useState<string | null>(null);
  const [selfEnrolled, setSelfEnrolled] = useState<boolean>(true);
  const [selfGpsConsent, setSelfGpsConsent] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [newWard, setNewWard] = useState({
    firstName: '',
    lastName: '',
    age: 72,
    gender: Gender.FEMALE as Gender,
    bloodType: BloodType.A_POS as BloodType,
    region: Region.ASHGABAT as Region,
    relation: 'Ejesi',
    watchDeviceId: '',
    bpThresholdSys: 155,
    bpThresholdDia: 95,
    allergies: '',
    chronicDiseases: '',
    gpsConsent: true,
  });

  const loadWardsAndSelf = useCallback(() => {
    apiClient
      .get<{ wards: WardRecord[] }>('/citizen/wards')
      .then((res) => setWards(res.wards))
      .catch(() => {});

    apiClient
      .get<{
        profile: { isRegisteredInAladaEmergency: boolean; gpsConsent: boolean };
      }>('/citizen/profile')
      .then((res) => {
        setSelfEnrolled(res.profile.isRegisteredInAladaEmergency);
        setSelfGpsConsent(res.profile.gpsConsent);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadWardsAndSelf();
  }, [loadWardsAndSelf]);

  useSocketEvent(SocketEvents.TELEMETRY_UPDATE, () => {
    loadWardsAndSelf();
  });

  const handleToggleSelfEmergency = async () => {
    const next = !selfEnrolled;
    await apiClient.put('/citizen/profile', {
      isRegisteredInAladaEmergency: next,
      gpsConsent: selfGpsConsent,
    });
    setSelfEnrolled(next);
  };

  const handleCreateWard = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    setSubmitting(true);
    try {
      const center = REGION_CENTERS_WEB[newWard.region];
      await apiClient.post('/citizen/wards', {
        ...newWard,
        age: Number(newWard.age),
        watchDeviceId: newWard.watchDeviceId.trim() || null,
        allergies: newWard.allergies.trim() || null,
        chronicDiseases: newWard.chronicDiseases.trim() || null,
        visionLevel: VisionLevel.MODERATE,
        gpsLat: newWard.gpsConsent ? center.lat : null,
        gpsLng: newWard.gpsConsent ? center.lng : null,
      });
      setNewWard((w) => ({
        ...w,
        firstName: '',
        lastName: '',
        watchDeviceId: '',
        allergies: '',
        chronicDiseases: '',
      }));
      setFeedback('Hossarlykdaky ýakyn adamyňyz Alada Tiz Kömek ulgamyna üstünlikli goşuldy!');
      loadWardsAndSelf();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ýazgy döredilende ýalňyşlyk ýüze çykdy');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateThreshold = async (wardId: string, sys: number, dia: number) => {
    await apiClient.patch(`/citizen/wards/${wardId}`, {
      bpThresholdSys: sys,
      bpThresholdDia: dia,
    });
    setFeedback('Gan basyşy duýduryş çägi täzelendi.');
    loadWardsAndSelf();
  };

  const handleSimulateWatchPulse = async (ward: WardRecord, critical: boolean) => {
    await apiClient.post('/telemetry', {
      profileId: ward.wardProfileId,
      watchDeviceId: ward.watchDeviceId ?? undefined,
      source: TelemetrySource.WATCH,
      systolicBp: critical ? ward.bpThresholdSys + 20 : 126,
      diastolicBp: critical ? ward.bpThresholdDia + 10 : 80,
      heartRate: critical ? 118 : 74,
      spo2: 97,
    });
    loadWardsAndSelf();
  };

  return (
    <div className="space-y-6">
      {/* Self Enrollment Banner Card */}
      <BentoCard
        padding="md"
        eyebrow="Şahsy Gyssagly Gorag"
        title="Özüňizi Alada Tiz Kömek ulgamynda dolandyrmak"
        subtitle="Işjeň bolanda SOS çagyryşlarynda lukmançylyk pasportyňyz dispetçere awtomatik açylýar."
        icon={<SosBeaconIcon size={22} animated />}
        headerAction={
          <StatusPill tone={selfEnrolled ? 'vital' : 'neutral'}>
            {selfEnrolled ? 'Ulgamda hasapda' : 'Öçürilen'}
          </StatusPill>
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-ink-secondary">
            GPS Razylyk ýagdaýy: <strong>{selfGpsConsent ? 'Razylyk berildi' : 'Öçürilen'}</strong>
          </span>
          <button
            type="button"
            onClick={() => void handleToggleSelfEmergency()}
            className="rounded-full border border-slate-900/14 bg-surface px-4 py-2 text-xs font-bold text-ink-primary hover:border-alada-blue"
          >
            {selfEnrolled ? 'Hasaby wagtlaýyn togtat' : 'Alada Tiz Kömekde işjeňleşdir'}
          </button>
        </div>
      </BentoCard>

      {/* Monitored Elderly / Dependent Wards Grid */}
      <div className="space-y-3">
        <h2 className="font-display text-lg font-extrabold text-ink-primary">
          Hossarlyk edýän adamlaryňyz ({wards.length})
        </h2>

        {wards.length === 0 ? (
          <BentoCard padding="md">
            <p className="text-xs text-ink-secondary">
              Häzirlikçe hossarlyga goşulan ýaşuly ýa-da maşgala agzasy ýok. Aşakdaky anketa arkaly
              goşup bilersiňiz.
            </p>
          </BentoCard>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {wards.map((w) => {
              const latest = w.wardProfile.telemetry[0] ?? null;
              const isOpen = expandedWardId === w.id;
              return (
                <BentoCard
                  key={w.id}
                  variant={latest?.isAnomaly ? 'emergency' : 'default'}
                  padding="md"
                  icon={<WardElderlyIcon size={22} tone="amber" />}
                  eyebrow={`${w.relation} · ${REGION_LABELS[w.wardProfile.region]}`}
                  title={`${w.wardProfile.firstName} ${w.wardProfile.lastName} (${w.wardProfile.age}ý)`}
                  headerAction={
                    <div className="flex items-center gap-1.5">
                      <span className="tabular-vitals rounded-full bg-alada-red-soft px-2.5 py-1 text-xs font-extrabold text-alada-red-dark">
                        {BLOOD_TYPE_LABELS[w.wardProfile.bloodType]}
                      </span>
                      <button
                        type="button"
                        onClick={() => setExpandedWardId(isOpen ? null : w.id)}
                        className="min-h-8 rounded-full border border-slate-500/20 bg-canvas px-3 py-1 text-[11px] font-bold text-ink-primary transition hover:border-alada-blue"
                      >
                        {isOpen ? 'Ýap ▲' : 'Aç ▼'}
                      </button>
                    </div>
                  }
                >
                  {!isOpen ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="tabular-vitals font-bold text-ink-secondary">
                        BP:{' '}
                        <strong className="text-ink-primary">
                          {latest?.systolicBp && latest?.diastolicBp
                            ? `${latest.systolicBp}/${latest.diastolicBp}`
                            : '—'}
                        </strong>{' '}
                        · Puls:{' '}
                        <strong className="text-alada-red">
                          {latest?.heartRate ? `${latest.heartRate} bpm` : '—'}
                        </strong>
                      </span>
                      <StatusPill tone={w.watchDeviceId ? 'vital' : 'neutral'}>
                        {w.watchDeviceId ? 'Sagat bagly' : 'Sagat ýok'}
                      </StatusPill>
                    </div>
                  ) : (
                  <div className="space-y-3 text-xs">
                    {/* Watch ID & GPS Status */}
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusPill
                        tone={w.watchDeviceId ? 'medical' : 'neutral'}
                        icon={<SmartWatchSyncIcon size={14} tone="medical" />}
                      >
                        {w.watchDeviceId ?? 'Sagat birikdirilmedik'}
                      </StatusPill>
                      <StatusPill
                        tone={w.wardProfile.gpsConsent ? 'vital' : 'neutral'}
                        icon={<AmbulanceBeaconIcon size={14} tone="vital" />}
                      >
                        {w.wardProfile.gpsConsent && w.wardProfile.gpsLat
                          ? `GPS: ${w.wardProfile.gpsLat.toFixed(3)}, ${w.wardProfile.gpsLng?.toFixed(3)}`
                          : 'GPS ýok'}
                      </StatusPill>
                    </div>

                    {/* Latest Vitals Box */}
                    <div className="grid grid-cols-3 gap-2 rounded-2xl border border-slate-900/8 bg-canvas p-3 text-center">
                      <div>
                        <span className="block text-[10px] text-ink-muted">Gan basyşy</span>
                        <span className="tabular-vitals text-sm font-extrabold text-ink-primary">
                          {latest?.systolicBp && latest?.diastolicBp
                            ? `${latest.systolicBp}/${latest.diastolicBp}`
                            : '—'}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] text-ink-muted">Ýürek urşy</span>
                        <span className="tabular-vitals text-sm font-extrabold text-alada-red">
                          {latest?.heartRate ? `${latest.heartRate} bpm` : '—'}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] text-ink-muted">SpO₂</span>
                        <span className="tabular-vitals text-sm font-extrabold text-alada-emerald-dark">
                          {latest?.spo2 ? `${latest.spo2}%` : '—'}
                        </span>
                      </div>
                    </div>

                    {/* Custom BP Threshold Controls */}
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-canvas px-3 py-2">
                      <span className="font-semibold text-ink-secondary">
                        Awto-SOS çägi:{' '}
                        <strong className="tabular-vitals text-ink-primary">
                          {w.bpThresholdSys}/{w.bpThresholdDia} mmHg
                        </strong>
                      </span>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            void handleUpdateThreshold(
                              w.id,
                              Math.max(135, w.bpThresholdSys - 5),
                              w.bpThresholdDia,
                            )
                          }
                          className="rounded-lg border border-slate-900/12 bg-surface px-2 py-1 text-[11px] font-bold"
                        >
                          -5 mmHg
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void handleUpdateThreshold(
                              w.id,
                              Math.min(200, w.bpThresholdSys + 5),
                              w.bpThresholdDia,
                            )
                          }
                          className="rounded-lg border border-slate-900/12 bg-surface px-2 py-1 text-[11px] font-bold"
                        >
                          +5 mmHg
                        </button>
                      </div>
                    </div>

                    {/* Demo Watch Telemetry Simulation Buttons */}
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => void handleSimulateWatchPulse(w, false)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-slate-900/12 bg-surface px-3 py-1.5 text-[11px] font-bold text-ink-primary hover:bg-canvas"
                      >
                        <EcgTelemetryIcon size={14} tone="vital" />
                        <span>Kadaly ölçeg (126/80)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSimulateWatchPulse(w, true)}
                        className="inline-flex items-center gap-1.5 rounded-full bg-alada-red-soft px-3 py-1.5 text-[11px] font-bold text-alada-red-dark hover:bg-alada-red hover:text-white"
                      >
                        <SosBeaconIcon size={14} animated={false} />
                        <span>Ýokary basyş Awto-SOS synagy</span>
                      </button>
                    </div>
                  </div>
                  )}
                </BentoCard>
              );
            })}
          </div>
        )}
      </div>

      {/* Add New Ward / Elderly Relative Form */}
      <BentoCard
        padding="lg"
        eyebrow="Hossarlyk Goşmak"
        title="Ýaşuly ýa-da hossarlyk edýän adamyňyzy hasaba duruzmak"
        subtitle="Alada Watch akylly sagadyny birikdiriň we gan basyşy duýduryş çägini (mmHg) belläň."
        icon={<WardElderlyIcon size={24} tone="amber" />}
      >
        <form onSubmit={handleCreateWard} className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label htmlFor="ward-fn" className="block text-xs font-bold text-ink-primary">
              Ady *
            </label>
            <input
              id="ward-fn"
              required
              value={newWard.firstName}
              onChange={(e) => setNewWard((w) => ({ ...w, firstName: e.target.value }))}
              placeholder="Meselem: Amangül"
              className="mt-1 w-full rounded-2xl border border-slate-900/14 bg-surface px-3.5 py-2.5 text-xs"
            />
          </div>

          <div>
            <label htmlFor="ward-ln" className="block text-xs font-bold text-ink-primary">
              Familiýasy *
            </label>
            <input
              id="ward-ln"
              required
              value={newWard.lastName}
              onChange={(e) => setNewWard((w) => ({ ...w, lastName: e.target.value }))}
              placeholder="Meselem: Geldiýewa"
              className="mt-1 w-full rounded-2xl border border-slate-900/14 bg-surface px-3.5 py-2.5 text-xs"
            />
          </div>

          <div>
            <label htmlFor="ward-rel" className="block text-xs font-bold text-ink-primary">
              Garyndaşlyk derejesi *
            </label>
            <input
              id="ward-rel"
              required
              value={newWard.relation}
              onChange={(e) => setNewWard((w) => ({ ...w, relation: e.target.value }))}
              placeholder="Ejesi, Kakasy, Mamasy..."
              className="mt-1 w-full rounded-2xl border border-slate-900/14 bg-surface px-3.5 py-2.5 text-xs"
            />
          </div>

          <div>
            <label htmlFor="ward-age" className="block text-xs font-bold text-ink-primary">
              Ýaşy *
            </label>
            <input
              id="ward-age"
              type="number"
              min={1}
              max={120}
              required
              value={newWard.age}
              onChange={(e) => setNewWard((w) => ({ ...w, age: Number(e.target.value) }))}
              className="tabular-vitals mt-1 w-full rounded-2xl border border-slate-900/14 bg-surface px-3.5 py-2.5 text-xs"
            />
          </div>

          <div>
            <label htmlFor="ward-blood" className="block text-xs font-bold text-ink-primary">
              Gan topary
            </label>
            <select
              id="ward-blood"
              value={newWard.bloodType}
              onChange={(e) =>
                setNewWard((w) => ({ ...w, bloodType: e.target.value as BloodType }))
              }
              className="mt-1 w-full rounded-2xl border border-slate-900/14 bg-surface px-3.5 py-2.5 text-xs font-semibold"
            >
              {(Object.values(BloodType) as BloodType[]).map((b) => (
                <option key={b} value={b}>
                  {BLOOD_TYPE_LABELS[b]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="ward-reg" className="block text-xs font-bold text-ink-primary">
              Sebit / Welaýat
            </label>
            <select
              id="ward-reg"
              value={newWard.region}
              onChange={(e) =>
                setNewWard((w) => ({ ...w, region: e.target.value as Region }))
              }
              className="mt-1 w-full rounded-2xl border border-slate-900/14 bg-surface px-3.5 py-2.5 text-xs font-semibold"
            >
              {(Object.values(Region) as Region[]).map((r) => (
                <option key={r} value={r}>
                  {REGION_LABELS[r]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="ward-watch" className="block text-xs font-bold text-ink-primary">
              Alada Watch enjam belgisi
            </label>
            <input
              id="ward-watch"
              value={newWard.watchDeviceId}
              onChange={(e) => setNewWard((w) => ({ ...w, watchDeviceId: e.target.value }))}
              placeholder="Meselem: ALADA-WATCH-003"
              className="mt-1 w-full rounded-2xl border border-slate-900/14 bg-surface px-3.5 py-2.5 text-xs"
            />
          </div>

          <div>
            <label htmlFor="ward-sys" className="block text-xs font-bold text-ink-primary">
              Sistoliki çäk (mmHg)
            </label>
            <input
              id="ward-sys"
              type="number"
              min={115}
              max={230}
              value={newWard.bpThresholdSys}
              onChange={(e) =>
                setNewWard((w) => ({ ...w, bpThresholdSys: Number(e.target.value) }))
              }
              className="tabular-vitals mt-1 w-full rounded-2xl border border-slate-900/14 bg-surface px-3.5 py-2.5 text-xs"
            />
          </div>

          <div>
            <label htmlFor="ward-dia" className="block text-xs font-bold text-ink-primary">
              Diastoliki çäk (mmHg)
            </label>
            <input
              id="ward-dia"
              type="number"
              min={70}
              max={140}
              value={newWard.bpThresholdDia}
              onChange={(e) =>
                setNewWard((w) => ({ ...w, bpThresholdDia: Number(e.target.value) }))
              }
              className="tabular-vitals mt-1 w-full rounded-2xl border border-slate-900/14 bg-surface px-3.5 py-2.5 text-xs"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-3">
            <label htmlFor="ward-allergy" className="block text-xs font-bold text-ink-primary">
              Allergiýalar we dowamly keseller
            </label>
            <input
              id="ward-allergy"
              value={newWard.chronicDiseases}
              onChange={(e) => setNewWard((w) => ({ ...w, chronicDiseases: e.target.value }))}
              placeholder="Meselem: Gipertoniýa II dereje, ýürek aritmiýasy"
              className="mt-1 w-full rounded-2xl border border-slate-900/14 bg-surface px-3.5 py-2.5 text-xs"
            />
          </div>

          {error ? (
            <p role="alert" className="rounded-xl bg-alada-red-soft px-3.5 py-2 text-xs text-alada-red-dark sm:col-span-2 lg:col-span-3">
              {error}
            </p>
          ) : null}
          {feedback ? (
            <p className="flex items-center gap-2 rounded-xl bg-alada-emerald-soft px-3.5 py-2 text-xs font-bold text-alada-emerald-dark sm:col-span-2 lg:col-span-3">
              <CheckVerifiedIcon size={16} tone="vital" />
              <span>{feedback}</span>
            </p>
          ) : null}

          <div className="sm:col-span-2 lg:col-span-3">
            <button
              type="submit"
              disabled={submitting}
              className="rounded-full bg-gradient-emergency px-7 py-3 font-display text-xs font-bold tracking-wide text-white uppercase shadow-[var(--shadow-sos)] disabled:opacity-60"
            >
              {submitting ? 'Goşulýar...' : 'Hossarlyga goş we Sagady birikdir'}
            </button>
          </div>
        </form>
      </BentoCard>
    </div>
  );
}
