import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Gender, REGION_LABELS, Region } from '@alada/shared';
import { apiClient } from '../../lib/api-client';
import { GlassModal } from '../ui/GlassModal';
import { StatusPill } from '../ui/StatusPill';

export interface VaccinationItem {
  id: string;
  vaccineName: string;
  doseNumber: string;
  status: 'TAKEN' | 'NOT_TAKEN' | 'SCHEDULED';
  administeredAt: string | null;
  nextDueDate: string | null;
  clinicName: string | null;
  administeredBy: string | null;
  notes: string | null;
}

export interface EpidemicItem {
  id: string;
  diseaseName: string;
  region: Region;
  district: string | null;
  status: 'RECOVERED' | 'ACTIVE_TREATMENT' | 'QUARANTINE' | 'OBSERVATION';
  severity: 'LOW' | 'MODERATE' | 'HIGH';
  diagnosedAt: string;
  recoveredAt: string | null;
  notes: string | null;
  recordedBy: string | null;
}

export interface CitizenRegistryItem {
  id: string;
  firstName: string;
  lastName: string;
  fullName: string;
  age: number;
  gender: Gender;
  bloodType: string;
  bloodTypeLabel: string;
  region: Region;
  regionLabelTk: string;
  district: string;
  address: string | null;
  maritalStatus: 'MARRIED' | 'SINGLE_MALE' | 'SINGLE_FEMALE' | 'DIVORCED' | 'WIDOWED';
  passportNumber: string | null;
  biometricVerified: boolean;
  passportPhotoUrl: string | null;
  selfiePhotoUrl: string | null;
  healthBookNumber: string | null;
  healthCardStatus: 'ACTIVE' | 'NEEDS_CHECKUP' | 'EXPIRED';
  allergies: string | null;
  chronicDiseases: string | null;
  phone: string | null;
  email: string | null;
  vaccinationSummary: {
    total: number;
    takenCount: number;
    notTakenCount: number;
    scheduledCount: number;
    overallStatus: 'TAKEN' | 'NOT_TAKEN';
  };
  epidemicSummary: {
    total: number;
    latestDisease: string | null;
    latestStatus: string;
  };
  vaccinations: VaccinationItem[];
  epidemicRecords: EpidemicItem[];
}

interface RegistryResponse {
  scope: {
    role: string;
    lockedRegion: Region | null;
    lockedRegionLabelTk: string | null;
  };
  stats: {
    totalCitizens: number;
    biometricVerifiedCount: number;
    vaccinatedCount: number;
    unvaccinatedCount: number;
    activeEpidemicCount: number;
    quarantineCount: number;
    byDistrict: Array<{ label: string; total: number; vaccinated: number; activeEpidemic: number }>;
    byDisease: Array<{ diseaseName: string; count: number }>;
  };
  citizens: CitizenRegistryItem[];
}

const MARITAL_LABELS_TK: Record<string, string> = {
  MARRIED: 'Maşgalaly',
  SINGLE_MALE: 'Sallah (Oglan)',
  SINGLE_FEMALE: 'Durmuşa çykmadyk (Gyz)',
  DIVORCED: 'Aýrylyşan',
  WIDOWED: 'Dul',
};

const HEALTH_CARD_LABELS_TK: Record<string, string> = {
  ACTIVE: 'Işjeň (Tassyklanan)',
  NEEDS_CHECKUP: 'Barlag gerek',
  EXPIRED: 'Möhleti geçen',
};

const VACCINE_STATUS_TK: Record<string, string> = {
  TAKEN: 'Priwiwka aldy',
  NOT_TAKEN: 'Priwiwka almady',
  SCHEDULED: 'Meýilleşdirilen',
};

const EPIDEMIC_STATUS_TK: Record<string, string> = {
  RECOVERED: 'Sagaldy',
  ACTIVE_TREATMENT: 'Bejergide',
  QUARANTINE: 'Karantinde',
  OBSERVATION: 'Gözegçilikde',
};

interface CitizenRegistryModuleProps {
  /** "/alada-core-admin/registry" for Super Admin or "/crm/doctor/registry" for Doctor CRM */
  apiBasePath: '/alada-core-admin/registry' | '/crm/doctor/registry';
  /** Dark theme for SecretAdminPage, light theme for DoctorCrmPage */
  theme?: 'dark' | 'light';
}

export function CitizenRegistryModule({
  apiBasePath,
  theme = 'dark',
}: CitizenRegistryModuleProps) {
  const isDark = theme === 'dark';

  const [data, setData] = useState<RegistryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [regionFilter, setRegionFilter] = useState<string>('ALL');
  const [maritalFilter, setMaritalFilter] = useState<string>('ALL');
  const [vaccineFilter, setVaccineFilter] = useState<string>('ALL');
  const [epidemicFilter, setEpidemicFilter] = useState<string>('ALL');

  // Selected Citizen Dossier
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selectedCitizen = data?.citizens.find((c) => c.id === selectedId) ?? null;

  // Edit Personal / Health Book form inside Dossier
  const [editProfile, setEditProfile] = useState({
    district: '',
    maritalStatus: 'MARRIED' as CitizenRegistryItem['maritalStatus'],
    healthBookNumber: '',
    healthCardStatus: 'ACTIVE' as CitizenRegistryItem['healthCardStatus'],
    passportNumber: '',
    biometricVerified: false,
  });

  // New Vaccination form
  const [newVacc, setNewVacc] = useState({
    vaccineName: 'Möwsümleýin Gripp (2026)',
    doseNumber: '1-nji doza',
    status: 'TAKEN' as 'TAKEN' | 'NOT_TAKEN' | 'SCHEDULED',
    clinicName: '',
    notes: '',
  });

  // New Epidemic form
  const [newEpidemic, setNewEpidemic] = useState({
    diseaseName: 'Möwsümleýin Gripp A (H1N1)',
    status: 'ACTIVE_TREATMENT' as EpidemicItem['status'],
    severity: 'MODERATE' as EpidemicItem['severity'],
    notes: '',
  });

  const loadRegistry = useCallback(() => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (regionFilter !== 'ALL') params.set('region', regionFilter);
    if (maritalFilter !== 'ALL') params.set('maritalStatus', maritalFilter);
    if (vaccineFilter !== 'ALL') params.set('vaccineStatus', vaccineFilter);
    if (epidemicFilter !== 'ALL') params.set('epidemicStatus', epidemicFilter);

    const qs = params.toString() ? `?${params.toString()}` : '';
    apiClient
      .get<RegistryResponse>(`${apiBasePath}/citizens${qs}`)
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Raýat sanawy ýüklenmedi'))
      .finally(() => setLoading(false));
  }, [apiBasePath, search, regionFilter, maritalFilter, vaccineFilter, epidemicFilter]);

  useEffect(() => {
    loadRegistry();
  }, [loadRegistry]);

  const openDossier = (c: CitizenRegistryItem) => {
    setSelectedId(c.id);
    setNotice(null);
    setEditProfile({
      district: c.district === 'Görkezilmedik' ? '' : c.district,
      maritalStatus: c.maritalStatus,
      healthBookNumber: c.healthBookNumber ?? '',
      healthCardStatus: c.healthCardStatus,
      passportNumber: c.passportNumber ?? '',
      biometricVerified: c.biometricVerified,
    });
  };

  const handleSaveProfileMeta = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedCitizen) return;
    await apiClient.patch(`${apiBasePath}/citizens/${selectedCitizen.id}`, {
      district: editProfile.district.trim() || null,
      maritalStatus: editProfile.maritalStatus,
      healthBookNumber: editProfile.healthBookNumber.trim() || null,
      healthCardStatus: editProfile.healthCardStatus,
      passportNumber: editProfile.passportNumber.trim() || null,
      biometricVerified: editProfile.biometricVerified,
    });
    setNotice('Raýatyň şahsy we saglyk depderçesi maglumatlary täzelendi!');
    loadRegistry();
  };

  const handleAddVaccination = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedCitizen) return;
    await apiClient.post(`${apiBasePath}/citizens/${selectedCitizen.id}/vaccinations`, {
      vaccineName: newVacc.vaccineName,
      doseNumber: newVacc.doseNumber,
      status: newVacc.status,
      clinicName: newVacc.clinicName.trim() || undefined,
      notes: newVacc.notes.trim() || undefined,
    });
    setNewVacc((v) => ({ ...v, notes: '' }));
    setNotice('Täze priwiwka ýazgysy taryha goşuldy!');
    loadRegistry();
  };

  const handleToggleVaccStatus = async (
    vaccId: string,
    nextStatus: 'TAKEN' | 'NOT_TAKEN' | 'SCHEDULED',
  ) => {
    await apiClient.patch(`${apiBasePath}/vaccinations/${vaccId}`, { status: nextStatus });
    setNotice(`Priwiwka ýagdaýy üýtgedildi: ${VACCINE_STATUS_TK[nextStatus]}`);
    loadRegistry();
  };

  const handleAddEpidemic = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedCitizen) return;
    await apiClient.post(`${apiBasePath}/citizens/${selectedCitizen.id}/epidemics`, {
      diseaseName: newEpidemic.diseaseName,
      district: selectedCitizen.district,
      status: newEpidemic.status,
      severity: newEpidemic.severity,
      notes: newEpidemic.notes.trim() || undefined,
    });
    setNewEpidemic((ep) => ({ ...ep, notes: '' }));
    setNotice('Täze epidemiýa ýazgysy taryha goşuldy!');
    loadRegistry();
  };

  const handleUpdateEpidemicStatus = async (
    epidemicId: string,
    status: EpidemicItem['status'],
  ) => {
    await apiClient.patch(`${apiBasePath}/epidemics/${epidemicId}`, { status });
    setNotice(`Epidemiýa ýagdaýy täzelendi: ${EPIDEMIC_STATUS_TK[status]}`);
    loadRegistry();
  };

  const cardSurface = isDark
    ? 'border-white/10 bg-white/5 text-white'
    : 'border-slate-900/10 bg-surface text-ink-primary';
  const subText = isDark ? 'text-slate-400' : 'text-ink-secondary';
  const inputCls = isDark
    ? 'rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-xs text-white'
    : 'rounded-xl border border-slate-900/15 bg-canvas px-3 py-2 text-xs text-ink-primary';

  return (
    <div className="space-y-5">
      {notice ? (
        <p className="rounded-2xl border border-emerald-400/35 bg-emerald-500/15 px-4 py-2.5 text-xs font-bold text-emerald-500">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p className="rounded-2xl border border-rose-400/35 bg-rose-500/15 px-4 py-2.5 text-xs font-bold text-rose-500">
          {error}
        </p>
      ) : null}

      {/* Top Scope Banner & Epidemic + Vaccination KPI Strip */}
      {data ? (
        <div className="space-y-4">
          <div className={`flex flex-wrap items-center justify-between gap-2 rounded-3xl border p-4 ${cardSurface}`}>
            <div>
              <h2 className="font-display text-sm font-extrabold">
                Raýatlaryň Şahsy Maglumatlary, Saglyk Depderçesi, Priwiwka we Epidemiýa Reýestri
              </h2>
              <p className={`text-xs ${subText}`}>
                {data.scope.lockedRegionLabelTk
                  ? `Lukman elýeterliligi: Diňe ${data.scope.lockedRegionLabelTk} raýatlary`
                  : 'Super Admin elýeterliligi: Ähli welaýatlar we Aşgabat / Arkadag şäherleri'}
              </p>
            </div>
            <StatusPill tone="medical">
              {data.scope.lockedRegionLabelTk ?? 'Ähli Türkmenistan (7 sebit)'}
            </StatusPill>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {[
              { label: 'Jemi Raýatlar', val: data.stats.totalCitizens, tone: 'text-sky-400' },
              { label: 'Biometrik Pasportly', val: data.stats.biometricVerifiedCount, tone: 'text-indigo-400' },
              { label: 'Priwiwka Aldy', val: data.stats.vaccinatedCount, tone: 'text-emerald-400' },
              { label: 'Priwiwka Almady', val: data.stats.unvaccinatedCount, tone: 'text-amber-400' },
              {
                label: 'Işjeň Epidemiýa / Karantin',
                val: data.stats.activeEpidemicCount + data.stats.quarantineCount,
                tone: 'text-rose-400',
              },
            ].map((k) => (
              <div key={k.label} className={`rounded-2xl border p-3.5 ${cardSurface}`}>
                <p className={`text-[11px] font-semibold ${subText}`}>{k.label}</p>
                <p className={`tabular-vitals mt-1 font-display text-2xl font-extrabold ${k.tone}`}>
                  {k.val}
                </p>
              </div>
            ))}
          </div>

          {/* Epidemic & Vaccination Analytics Breakdown */}
          {data.stats.byDisease.length > 0 ? (
            <div className={`rounded-3xl border p-4 ${cardSurface}`}>
              <p className="text-[11px] font-bold tracking-wide text-sky-400 uppercase">
                Epidemiýa Taryhy boýunça Keselleriň Jemlemesi
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {data.stats.byDisease.map((d) => (
                  <span
                    key={d.diseaseName}
                    className={`rounded-full border px-3 py-1 text-xs font-bold ${
                      isDark
                        ? 'border-white/15 bg-black/30 text-slate-200'
                        : 'border-slate-900/10 bg-canvas text-ink-primary'
                    }`}
                  >
                    {d.diseaseName}: <span className="text-rose-400">{d.count}</span>
                  </span>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Filter & Search Bar */}
      <div className={`grid gap-2.5 rounded-3xl border p-4 sm:grid-cols-2 lg:grid-cols-5 ${cardSurface}`}>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="At, Pasport ID, Depderçe №, Etrap..."
          className={inputCls}
        />

        {!data?.scope.lockedRegion ? (
          <select
            value={regionFilter}
            onChange={(e) => setRegionFilter(e.target.value)}
            className={inputCls}
          >
            <option value="ALL">Ähli welaýatlar</option>
            {Object.values(Region).map((r) => (
              <option key={r} value={r}>
                {REGION_LABELS[r]}
              </option>
            ))}
          </select>
        ) : (
          <div className={`${inputCls} flex items-center font-bold opacity-80`}>
            {data.scope.lockedRegionLabelTk}
          </div>
        )}

        <select
          value={maritalFilter}
          onChange={(e) => setMaritalFilter(e.target.value)}
          className={inputCls}
        >
          <option value="ALL">Maşgala ýagdaýy (Ählisi)</option>
          <option value="MARRIED">Maşgalaly</option>
          <option value="SINGLE_MALE">Sallah (Oglan)</option>
          <option value="SINGLE_FEMALE">Durmuşa çykmadyk (Gyz)</option>
          <option value="DIVORCED">Aýrylyşan</option>
          <option value="WIDOWED">Dul</option>
        </select>

        <select
          value={vaccineFilter}
          onChange={(e) => setVaccineFilter(e.target.value)}
          className={inputCls}
        >
          <option value="ALL">Priwiwka (Ählisi)</option>
          <option value="TAKEN">Priwiwka aldy</option>
          <option value="NOT_TAKEN">Priwiwka almady</option>
        </select>

        <select
          value={epidemicFilter}
          onChange={(e) => setEpidemicFilter(e.target.value)}
          className={inputCls}
        >
          <option value="ALL">Epidemiýa ýagdaýy (Ählisi)</option>
          <option value="ACTIVE_TREATMENT">Bejergide</option>
          <option value="QUARANTINE">Karantinde</option>
          <option value="RECOVERED">Sagaldy</option>
          <option value="NONE">Ýazgy ýok</option>
        </select>
      </div>

      {/* Citizens Directory Grid — Click any Citizen to open Full Dossier */}
      {loading && !data ? (
        <p className={`text-xs ${subText}`}>Raýatlar reýestri ýüklenýär...</p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {(data?.citizens ?? []).map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => openDossier(c)}
              className={`rounded-3xl border p-4 text-left transition hover:border-sky-400/60 ${cardSurface}`}
            >
              <div className="flex items-start gap-3">
                {c.selfiePhotoUrl ? (
                  <img
                    src={c.selfiePhotoUrl}
                    alt={c.fullName}
                    className="size-12 shrink-0 rounded-2xl object-cover border border-sky-400/40"
                  />
                ) : (
                  <div className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-sky-500/20 font-display text-sm font-extrabold text-sky-400">
                    {c.firstName[0]}
                    {c.lastName[0]}
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <p className="truncate font-display text-sm font-extrabold">{c.fullName}</p>
                    <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-extrabold text-rose-400">
                      {c.bloodTypeLabel}
                    </span>
                  </div>
                  <p className={`text-[11px] ${subText}`}>
                    {c.age} ýaş · {c.gender === Gender.FEMALE ? 'Gyz / Zenan' : 'Oglan / Erkek'} ·{' '}
                    {MARITAL_LABELS_TK[c.maritalStatus] ?? c.maritalStatus}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] font-semibold text-sky-400">
                    {c.regionLabelTk}, {c.district}
                  </p>
                </div>
              </div>

              <div className={`mt-3 space-y-1 border-t pt-2.5 text-[11px] ${isDark ? 'border-white/10' : 'border-slate-900/8'}`}>
                <div className="flex items-center justify-between">
                  <span className={subText}>Pasport ID:</span>
                  <span className="font-mono font-bold">
                    {c.passportNumber ?? 'Girizilmedik'} {c.biometricVerified ? '✓' : ''}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className={subText}>Saglyk depderçesi:</span>
                  <span className="font-mono font-bold">{c.healthBookNumber ?? '—'}</span>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5">
                <StatusPill
                  tone={c.vaccinationSummary.overallStatus === 'TAKEN' ? 'vital' : 'amber'}
                >
                  {c.vaccinationSummary.overallStatus === 'TAKEN'
                    ? `Priwiwka aldy (${c.vaccinationSummary.takenCount})`
                    : `Priwiwka almady (${c.vaccinationSummary.notTakenCount})`}
                </StatusPill>

                {c.epidemicSummary.latestDisease ? (
                  <StatusPill
                    tone={
                      c.epidemicSummary.latestStatus === 'ACTIVE_TREATMENT' ||
                      c.epidemicSummary.latestStatus === 'QUARANTINE'
                        ? 'emergency'
                        : 'medical'
                    }
                  >
                    {EPIDEMIC_STATUS_TK[c.epidemicSummary.latestStatus] ?? c.epidemicSummary.latestStatus}
                  </StatusPill>
                ) : null}
              </div>
            </button>
          ))}
        </div>
      )}

      {/* FULL CITIZEN DOSSIER MODAL (Opened on clicking any citizen) */}
      <GlassModal
        open={Boolean(selectedCitizen)}
        onClose={() => setSelectedId(null)}
        title={selectedCitizen ? `${selectedCitizen.fullName} — Doly Şahsy we Saglyk Kartasy` : ''}
        subtitle={
          selectedCitizen
            ? `${selectedCitizen.regionLabelTk}, ${selectedCitizen.district} · Pasport: ${selectedCitizen.passportNumber ?? '—'} · Depderçe: ${selectedCitizen.healthBookNumber ?? '—'}`
            : ''
        }
      >
        {selectedCitizen ? (
          <div className="max-h-[75vh] space-y-5 overflow-y-auto pr-1 text-xs text-ink-primary">
            {/* Photos + Biometric Identity Header */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-slate-900/10 bg-canvas p-3">
                <p className="font-bold text-ink-secondary">Raýatyň suraty (Biometrik Selfi)</p>
                {selectedCitizen.selfiePhotoUrl ? (
                  <img
                    src={selectedCitizen.selfiePhotoUrl}
                    alt="Raýatyň suraty"
                    className="mt-2 h-32 w-full rounded-xl object-cover"
                  />
                ) : (
                  <div className="mt-2 flex h-24 items-center justify-center rounded-xl bg-slate-200/70 font-display text-xl font-extrabold text-slate-500">
                    {selectedCitizen.firstName[0]}
                    {selectedCitizen.lastName[0]} (Surat ýüklenmedik)
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-slate-900/10 bg-canvas p-3">
                <p className="font-bold text-ink-secondary">Pasport / Biometrik ID Suraty</p>
                {selectedCitizen.passportPhotoUrl ? (
                  <img
                    src={selectedCitizen.passportPhotoUrl}
                    alt="Pasport suraty"
                    className="mt-2 h-32 w-full rounded-xl object-cover"
                  />
                ) : (
                  <div className="mt-2 flex h-24 flex-col items-center justify-center rounded-xl bg-sky-50 text-center">
                    <span className="font-mono text-sm font-extrabold text-alada-blue">
                      {selectedCitizen.passportNumber ?? 'Pasport ID ýok'}
                    </span>
                    <span className="mt-1 text-[11px] text-ink-secondary">
                      {selectedCitizen.biometricVerified
                        ? 'Biometrik ID tassyklanan ✓'
                        : 'Biometrik tassyklama garaşylýar'}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Personal, Etrap, Marital Status & Health Book Editor */}
            <form
              onSubmit={handleSaveProfileMeta}
              className="space-y-3 rounded-2xl border border-slate-900/10 bg-canvas p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-display text-xs font-extrabold uppercase text-alada-blue">
                  1. Şahsy Maglumatlar, Etrap, Maşgala Ýagdaýy we Saglyk Depderçesi
                </h4>
                <StatusPill tone="medical">
                  Gan topary: {selectedCitizen.bloodTypeLabel} · {selectedCitizen.age} ýaş
                </StatusPill>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="block font-bold">Etrap / Şäherçe</label>
                  <input
                    value={editProfile.district}
                    onChange={(e) => setEditProfile((p) => ({ ...p, district: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-slate-900/15 bg-surface px-3 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-bold">Maşgala ýagdaýy</label>
                  <select
                    value={editProfile.maritalStatus}
                    onChange={(e) =>
                      setEditProfile((p) => ({
                        ...p,
                        maritalStatus: e.target.value as CitizenRegistryItem['maritalStatus'],
                      }))
                    }
                    className="mt-1 w-full rounded-xl border border-slate-900/15 bg-surface px-3 py-1.5"
                  >
                    <option value="MARRIED">Maşgalaly</option>
                    <option value="SINGLE_MALE">Sallah (Oglan)</option>
                    <option value="SINGLE_FEMALE">Durmuşa çykmadyk (Gyz)</option>
                    <option value="DIVORCED">Aýrylyşan</option>
                    <option value="WIDOWED">Dul</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold">Saglyk depderçesi №</label>
                  <input
                    value={editProfile.healthBookNumber}
                    onChange={(e) =>
                      setEditProfile((p) => ({ ...p, healthBookNumber: e.target.value }))
                    }
                    className="mt-1 w-full rounded-xl border border-slate-900/15 bg-surface px-3 py-1.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold">Saglyk kartoçkasynyň statusy</label>
                  <select
                    value={editProfile.healthCardStatus}
                    onChange={(e) =>
                      setEditProfile((p) => ({
                        ...p,
                        healthCardStatus: e.target.value as CitizenRegistryItem['healthCardStatus'],
                      }))
                    }
                    className="mt-1 w-full rounded-xl border border-slate-900/15 bg-surface px-3 py-1.5"
                  >
                    {Object.entries(HEALTH_CARD_LABELS_TK).map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-ink-secondary">
                <span>
                  Allergiýa: <strong>{selectedCitizen.allergies ?? 'Ýok'}</strong> · Dowamly keseller:{' '}
                  <strong>{selectedCitizen.chronicDiseases ?? 'Ýok'}</strong>
                </span>
                <button
                  type="submit"
                  className="rounded-full bg-alada-blue px-4 py-1.5 font-bold text-white"
                >
                  Kartany Ýatda Sakla
                </button>
              </div>
            </form>

            {/* 2. VACCINATION (PRIWIWKA) HISTORY + ADD */}
            <div className="space-y-3 rounded-2xl border border-alada-emerald/30 bg-alada-emerald-soft p-4">
              <h4 className="font-display text-xs font-extrabold uppercase text-alada-emerald-dark">
                2. Priwiwka (Waksinasiýa) Taryhy — Aldy / Almady
              </h4>

              <div className="space-y-2">
                {selectedCitizen.vaccinations.map((v) => (
                  <div
                    key={v.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-900/10 bg-surface p-2.5"
                  >
                    <div>
                      <p className="font-bold text-ink-primary">
                        {v.vaccineName} ({v.doseNumber})
                      </p>
                      <p className="text-[11px] text-ink-secondary">
                        {v.clinicName ?? 'Saglyk öýi'}
                        {v.administeredAt
                          ? ` · ${new Date(v.administeredAt).toLocaleDateString('tk-TM')}`
                          : ''}
                        {v.notes ? ` · ${v.notes}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      {(['TAKEN', 'NOT_TAKEN', 'SCHEDULED'] as const).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => void handleToggleVaccStatus(v.id, st)}
                          className={`rounded-full px-2.5 py-1 text-[10px] font-bold transition ${
                            v.status === st
                              ? st === 'TAKEN'
                                ? 'bg-alada-emerald text-white'
                                : st === 'NOT_TAKEN'
                                  ? 'bg-alada-red text-white'
                                  : 'bg-alada-blue text-white'
                              : 'border border-slate-900/15 bg-canvas text-ink-secondary'
                          }`}
                        >
                          {st === 'TAKEN' ? 'Aldy' : st === 'NOT_TAKEN' ? 'Almady' : 'Plan'}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <form onSubmit={handleAddVaccination} className="grid gap-2 pt-2 sm:grid-cols-3">
                <input
                  required
                  value={newVacc.vaccineName}
                  onChange={(e) => setNewVacc((v) => ({ ...v, vaccineName: e.target.value }))}
                  placeholder="Priwiwkanyň ady (meselem: COVID-19)"
                  className="rounded-xl border border-slate-900/15 bg-surface px-2.5 py-1.5"
                />
                <select
                  value={newVacc.status}
                  onChange={(e) =>
                    setNewVacc((v) => ({
                      ...v,
                      status: e.target.value as 'TAKEN' | 'NOT_TAKEN' | 'SCHEDULED',
                    }))
                  }
                  className="rounded-xl border border-slate-900/15 bg-surface px-2.5 py-1.5"
                >
                  <option value="TAKEN">Priwiwka aldy</option>
                  <option value="NOT_TAKEN">Priwiwka almady</option>
                  <option value="SCHEDULED">Meýilleşdirilen</option>
                </select>
                <button
                  type="submit"
                  className="rounded-full bg-alada-emerald px-3 py-1.5 font-bold text-white"
                >
                  + Priwiwka Goş
                </button>
              </form>
            </div>

            {/* 3. EPIDEMIC HISTORY + ADD */}
            <div className="space-y-3 rounded-2xl border border-alada-red/30 bg-alada-red-soft p-4">
              <h4 className="font-display text-xs font-extrabold uppercase text-alada-red-dark">
                3. Epidemiýa we Ýokanç Keseller Taryhy
              </h4>

              {selectedCitizen.epidemicRecords.length === 0 ? (
                <p className="text-[11px] text-ink-secondary">
                  Bu raýat boýunça epidemiýa ýazgysy ýok.
                </p>
              ) : (
                <div className="space-y-2">
                  {selectedCitizen.epidemicRecords.map((ep) => (
                    <div
                      key={ep.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-900/10 bg-surface p-2.5"
                    >
                      <div>
                        <p className="font-bold text-ink-primary">{ep.diseaseName}</p>
                        <p className="text-[11px] text-ink-secondary">
                          {new Date(ep.diagnosedAt).toLocaleDateString('tk-TM')} ·{' '}
                          {ep.district ?? selectedCitizen.district}
                          {ep.notes ? ` · ${ep.notes}` : ''}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {(['ACTIVE_TREATMENT', 'QUARANTINE', 'RECOVERED'] as const).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => void handleUpdateEpidemicStatus(ep.id, st)}
                            className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
                              ep.status === st
                                ? st === 'RECOVERED'
                                  ? 'bg-alada-emerald text-white'
                                  : 'bg-alada-red text-white'
                                : 'border border-slate-900/15 bg-canvas text-ink-secondary'
                            }`}
                          >
                            {EPIDEMIC_STATUS_TK[st]}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <form onSubmit={handleAddEpidemic} className="grid gap-2 pt-2 sm:grid-cols-3">
                <input
                  required
                  value={newEpidemic.diseaseName}
                  onChange={(e) =>
                    setNewEpidemic((ep) => ({ ...ep, diseaseName: e.target.value }))
                  }
                  placeholder="Keseliň ady (meselem: Gyzamyk)"
                  className="rounded-xl border border-slate-900/15 bg-surface px-2.5 py-1.5"
                />
                <select
                  value={newEpidemic.status}
                  onChange={(e) =>
                    setNewEpidemic((ep) => ({
                      ...ep,
                      status: e.target.value as EpidemicItem['status'],
                    }))
                  }
                  className="rounded-xl border border-slate-900/15 bg-surface px-2.5 py-1.5"
                >
                  <option value="ACTIVE_TREATMENT">Bejergide</option>
                  <option value="QUARANTINE">Karantinde</option>
                  <option value="OBSERVATION">Gözegçilikde</option>
                  <option value="RECOVERED">Sagaldy</option>
                </select>
                <button
                  type="submit"
                  className="rounded-full bg-alada-red px-3 py-1.5 font-bold text-white"
                >
                  + Epidemiýa Ýazgysy
                </button>
              </form>
            </div>
          </div>
        ) : null}
      </GlassModal>
    </div>
  );
}
