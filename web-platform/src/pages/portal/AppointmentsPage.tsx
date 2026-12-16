import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { AppointmentType, REGION_LABELS, Region } from '@alada/shared';
import {
  CheckVerifiedIcon,
  DoctorStethoscopeIcon,
  HospitalBuildingIcon,
  ShiftCalendarIcon,
} from '../../components/icons/AladaIcons';
import { BentoCard } from '../../components/ui/BentoCard';
import { Lanyard } from '../../components/ui/Lanyard';
import { SpecularButton } from '../../components/ui/SpecularButton';
import { StatusPill } from '../../components/ui/StatusPill';
import { useAuth } from '../../context/AuthContext';
import { apiClient } from '../../lib/api-client';
import {
  buildAladaStrapTexture,
  buildDoctorLanyardTextures,
} from '../../lib/lanyardCardTextures';

interface CategoryCardMeta {
  id: string;
  labelTk: string;
  subtitleTk: string;
  pastelBg: string;
  pastelInk: string;
}

const SPECIALTY_CATEGORIES: readonly CategoryCardMeta[] = [
  {
    id: 'Kardiologiýa',
    labelTk: 'Kardiologiýa',
    subtitleTk: 'Ýürek we damarlar',
    pastelBg: '#C8FAD6',
    pastelInk: '#065F46',
  },
  {
    id: 'Terapiýa',
    labelTk: 'Terapiýa',
    subtitleTk: 'Umumy bejergi',
    pastelBg: '#D6ECFF',
    pastelInk: '#075985',
  },
  {
    id: 'Oftalmologiýa',
    labelTk: 'Oftalmologiýa',
    subtitleTk: 'Göz lukmany',
    pastelBg: '#EAE0FF',
    pastelInk: '#5B21B6',
  },
  {
    id: 'Newrologiýa',
    labelTk: 'Newrologiýa',
    subtitleTk: 'Nerw ulgamy',
    pastelBg: '#F3FF9B',
    pastelInk: '#365314',
  },
  {
    id: 'Hirurgiýa',
    labelTk: 'Hirurgiýa',
    subtitleTk: 'Gyssagly kömek',
    pastelBg: '#FFE0E6',
    pastelInk: '#9F1239',
  },
];

const TIME_SLOTS = ['09:00', '10:00', '11:30', '14:00', '15:30', '17:00'] as const;

interface AppointmentItem {
  id: string;
  department: string;
  appointmentDate: string;
  timeSlot: string;
  type: AppointmentType;
  status: string;
  notes: string | null;
  patientProfile: { id: string; firstName: string; lastName: string };
  doctor: { id: string; specialization: string | null; region: Region };
  facility: { id: string; name: string; region: Region; address: string };
}

interface CatalogHospital {
  id: string;
  name: string;
  region: Region;
  address: string;
  departments: string[];
}

interface CatalogDoctor {
  id: string;
  specialization: string | null;
  region: Region;
}

export function AppointmentsPage() {
  const { profile } = useAuth();
  const [appointments, setAppointments] = useState<AppointmentItem[]>([]);
  const [hospitals, setHospitals] = useState<CatalogHospital[]>([]);
  const [doctors, setDoctors] = useState<CatalogDoctor[]>([]);
  const [wards, setWards] = useState<Array<{ profileId: string; labelTk: string }>>([]);

  const tomorrowIso = new Date(Date.now() + 24 * 3600 * 1000).toISOString().slice(0, 10);

  // Region & Specialty filters (mockup-inspired)
  const [selectedRegion, setSelectedRegion] = useState<Region | 'ALL'>('ALL');
  const [department, setDepartment] = useState<string>(SPECIALTY_CATEGORIES[0].id);
  const [patientProfileId, setPatientProfileId] = useState<string>(profile?.id ?? '');
  const [facilityId, setFacilityId] = useState<string>('');
  const [doctorId, setDoctorId] = useState<string>('');
  const [appointmentDate, setAppointmentDate] = useState<string>(tomorrowIso);
  const [timeSlot, setTimeSlot] = useState<string>('10:00');
  const [visitType, setVisitType] = useState<AppointmentType>(AppointmentType.IN_PERSON);
  const [notes, setNotes] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [doctorCardTex, setDoctorCardTex] = useState<{ front?: string; back?: string }>({});
  const strapTex = useMemo(() => buildAladaStrapTexture('ALADA  ·  LUKMAN  ·  24/7  ·  '), []);

  const loadAppointments = useCallback(() => {
    apiClient
      .get<{
        appointments: AppointmentItem[];
        catalog: { hospitals: CatalogHospital[]; doctors: CatalogDoctor[] };
      }>('/citizen/appointments')
      .then((res) => {
        setAppointments(res.appointments);
        setHospitals(res.catalog.hospitals);
        setDoctors(res.catalog.doctors);
        if (res.catalog.hospitals[0]) {
          setFacilityId((prev) => prev || res.catalog.hospitals[0].id);
        }
        if (res.catalog.doctors[0]) {
          setDoctorId((prev) => prev || res.catalog.doctors[0].id);
        }
      })
      .catch(() => {});

    apiClient
      .get<{
        wards: Array<{
          relation: string;
          wardProfile: { id: string; firstName: string; lastName: string };
        }>;
      }>('/citizen/wards')
      .then((res) => {
        setWards(
          res.wards.map((w) => ({
            profileId: w.wardProfile.id,
            labelTk: `${w.wardProfile.firstName} ${w.wardProfile.lastName} (${w.relation})`,
          })),
        );
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (profile?.id && !patientProfileId) setPatientProfileId(profile.id);
    loadAppointments();
  }, [profile?.id, patientProfileId, loadAppointments]);

  const filteredDoctors = useMemo(() => {
    return doctors.filter((d) => selectedRegion === 'ALL' || d.region === selectedRegion);
  }, [doctors, selectedRegion]);

  const filteredHospitals = useMemo(() => {
    const list = hospitals.filter((h) => selectedRegion === 'ALL' || h.region === selectedRegion);
    return list.length > 0 ? list : hospitals;
  }, [hospitals, selectedRegion]);

  const handleSelectDoctorCard = (doc: CatalogDoctor) => {
    setDoctorId(doc.id);
    const matchingHospital = hospitals.find((h) => h.region === doc.region) ?? hospitals[0];
    if (matchingHospital) setFacilityId(matchingHospital.id);
    setSuccessMsg(null);
  };

  const handleBook = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      await apiClient.post('/citizen/appointments', {
        patientProfileId: patientProfileId || undefined,
        doctorId,
        facilityId,
        department,
        appointmentDate,
        timeSlot,
        type: visitType,
        notes: notes.trim() || null,
      });
      setSuccessMsg('Kabul ediş üstünlikli bellige alyndy! Lukman CRM-de görkezildi.');
      setNotes('');
      loadAppointments();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ýazylmak amala aşmady');
    } finally {
      setSubmitting(false);
    }
  };

  const directoryDoctors = filteredDoctors.length > 0 ? filteredDoctors : doctors;
  const activeDoctor =
    directoryDoctors.find((d) => d.id === doctorId) ?? directoryDoctors[0] ?? null;
  const activeCategory =
    SPECIALTY_CATEGORIES.find((c) => c.id === department) ?? SPECIALTY_CATEGORIES[0];

  useEffect(() => {
    if (!activeDoctor) return;
    let cancelled = false;
    const hosp =
      hospitals.find((h) => h.region === activeDoctor.region) ?? hospitals[0];
    void buildDoctorLanyardTextures({
      id: activeDoctor.id,
      specialization: activeDoctor.specialization ?? `${department} Lukmany`,
      department,
      regionLabel: REGION_LABELS[activeDoctor.region],
      hospitalName: hosp?.name ?? `${REGION_LABELS[activeDoctor.region]} Merkezi Hassahanasy`,
      hospitalAddress: hosp?.address ?? `${REGION_LABELS[activeDoctor.region]}, Saglyk şaýoly`,
      accentHex: activeCategory.pastelBg,
    }).then((tex) => {
      if (!cancelled) setDoctorCardTex(tex);
    });
    return () => {
      cancelled = true;
    };
  }, [activeDoctor, department, activeCategory.pastelBg, hospitals]);

  return (
    <div className="space-y-6">
      {/* 1. Region Filter Bar + Specialty Category Cards (Screen 1 Inspired) */}
      <BentoCard
        padding="lg"
        eyebrow="Sebitleýin Lukman Gözlegi · 5 Welaýat + Aşgabat & Arkadag"
        title="Lukman Saýlaň we Kabul Edişe Ýazylyň"
        subtitle="Ilki welaýatyňyzy we lukmançylyk ugruny saýlaň — şol sebitdäki elýeterli lukmanlar we hassahanalar açylar."
        icon={<ShiftCalendarIcon size={24} tone="medical" />}
      >
        <div className="space-y-5">
          {/* Region Selector Strip */}
          <div>
            <p className="text-[11px] font-bold tracking-wider text-ink-muted uppercase">
              1. Welaýat / Şäher saýlaň
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedRegion('ALL')}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                  selectedRegion === 'ALL'
                    ? 'border-alada-blue bg-alada-blue text-white'
                    : 'border-slate-500/20 bg-canvas text-ink-secondary hover:text-ink-primary'
                }`}
              >
                Ähli sebitler
              </button>
              {Object.values(Region).map((reg) => (
                <button
                  key={reg}
                  type="button"
                  onClick={() => {
                    setSelectedRegion(reg);
                    const hosp = hospitals.find((h) => h.region === reg);
                    if (hosp) setFacilityId(hosp.id);
                    const doc = doctors.find((d) => d.region === reg);
                    if (doc) setDoctorId(doc.id);
                  }}
                  className={`rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                    selectedRegion === reg
                      ? 'border-alada-blue bg-alada-blue text-white'
                      : 'border-slate-500/20 bg-canvas text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  {REGION_LABELS[reg]}
                </button>
              ))}
            </div>
          </div>

          {/* Specialty Category Tiles (Screen 1 `Select category` inspired) */}
          <div>
            <p className="text-[11px] font-bold tracking-wider text-ink-muted uppercase">
              2. Lukmançylyk ugruny saýlaň
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
              {SPECIALTY_CATEGORIES.map((cat) => {
                const active = department === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setDepartment(cat.id)}
                    className={`flex flex-col items-start gap-2.5 rounded-3xl border p-3.5 text-left transition ${
                      active
                        ? 'border-alada-blue bg-alada-blue-soft ring-2 ring-alada-blue/30'
                        : 'border-slate-500/15 bg-canvas hover:border-alada-blue/40'
                    }`}
                  >
                    <span
                      style={{ backgroundColor: cat.pastelBg, color: cat.pastelInk }}
                      className="inline-flex size-10 items-center justify-center rounded-full shadow-2xs"
                    >
                      <DoctorStethoscopeIcon size={18} />
                    </span>
                    <div>
                      <p className="font-display text-xs font-extrabold text-ink-primary">
                        {cat.labelTk}
                      </p>
                      <p className="text-[10.5px] text-ink-muted">{cat.subtitleTk}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Interactive 3D Lanyard Doctor Showcase (Updates live per Specialty & Doctor) */}
          {activeDoctor ? (
            <div className="grid gap-5 lg:grid-cols-12">
              {/* Left: Doctor Cards for Selected Direction */}
              <div className="space-y-3 lg:col-span-6">
                <div className="flex items-center justify-between">
                  <p className="font-display text-xs font-extrabold tracking-wider text-ink-muted uppercase">
                    {department} · Elýeterli Lukmanlar ({directoryDoctors.length})
                  </p>
                  <StatusPill tone="medical">{directoryDoctors.length} lukman</StatusPill>
                </div>
                <div className="max-h-[430px] space-y-2.5 overflow-y-auto pr-1">
                  {directoryDoctors.map((doc) => {
                    const isSelected = activeDoctor.id === doc.id;
                    const hosp = hospitals.find((h) => h.region === doc.region) ?? hospitals[0];
                    return (
                      <button
                        key={doc.id}
                        type="button"
                        onClick={() => handleSelectDoctorCard(doc)}
                        className={`w-full space-y-2.5 rounded-3xl border p-4 text-left transition ${
                          isSelected
                            ? 'border-alada-blue bg-alada-blue-soft/65 ring-2 ring-alada-blue/35'
                            : 'border-slate-500/15 bg-canvas hover:border-alada-blue/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <img
                              src="/images/alada-doctor-avatar.jpg"
                              alt={doc.specialization ?? 'Lukman'}
                              className="size-12 rounded-full border-2 border-alada-blue/45 object-cover"
                            />
                            <div>
                              <p className="font-display text-sm font-extrabold text-ink-primary">
                                {doc.specialization ?? `${department} Lukmany`}
                              </p>
                              <p className="text-[11px] font-semibold text-ink-secondary">
                                {REGION_LABELS[doc.region]} · {department}
                              </p>
                            </div>
                          </div>
                          <StatusPill tone={isSelected ? 'vital' : 'medical'}>
                            {isSelected ? '✓ Saýlandy' : 'Saýla'}
                          </StatusPill>
                        </div>

                        <div className="space-y-1 rounded-2xl border border-slate-500/10 bg-surface/80 p-2.5 text-[11px] text-ink-secondary">
                          <div className="flex items-center gap-2">
                            <HospitalBuildingIcon size={14} tone="medical" />
                            <span className="truncate font-semibold text-ink-primary">
                              {hosp?.name ?? 'Sebitleýin hassahana'}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <ShiftCalendarIcon size={14} tone="vital" />
                            <span>Şu gün elýeterli · 09:00 – 17:00</span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Right: Live 3D Hanging Doctor ID Card (<Lanyard />) */}
              <div className="alada-cinema-dark relative flex h-[300px] flex-col overflow-hidden rounded-[26px] border border-sky-400/20 bg-gradient-to-b from-slate-950 via-[#0a1630] to-slate-950 sm:h-[380px] lg:col-span-6 lg:h-[450px]">
                <div className="pointer-events-none absolute inset-x-0 top-3 z-10 flex items-center justify-between px-4">
                  <span className="rounded-full border border-white/15 bg-slate-950/65 px-3 py-1 text-[10.5px] font-bold text-sky-300 backdrop-blur-md">
                    3D Lukman Şahadatnamasy
                  </span>
                  <span className="rounded-full border border-white/10 bg-slate-950/60 px-2.5 py-1 text-[10px] font-semibold text-slate-300 backdrop-blur-md">
                    Süýräň ýa-da öwürmek üçin basyň
                  </span>
                </div>
                <Lanyard
                  frontImage={doctorCardTex.front}
                  backImage={doctorCardTex.back}
                  strapImage={strapTex}
                  finish="holographic"
                  metal="silver"
                  cardColor="#071024"
                  strapColor="#0b1630"
                  size={0.66}
                  strapLength={0.44}
                  cornerRadius={0.32}
                  breeze={0.45}
                  interactive
                  intro
                />
              </div>
            </div>
          ) : null}
        </div>
      </BentoCard>

      {/* 2. Booking Confirmation Form */}
      <div className="grid gap-6">
        <BentoCard
          padding="lg"
          eyebrow="3. Wagty we Görnüşi Tassyklaň"
          title="Kabul Edişi Bellige Almak"
          icon={<CheckVerifiedIcon size={22} tone="vital" />}
        >
          <form onSubmit={handleBook} className="space-y-4 text-xs">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block font-bold text-ink-primary">Kim üçin ýazylýar?</label>
                <select
                  value={patientProfileId}
                  onChange={(e) => setPatientProfileId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-500/20 bg-surface px-3 py-2 font-semibold"
                >
                  {profile ? (
                    <option value={profile.id}>
                      Özüm — {profile.firstName} {profile.lastName}
                    </option>
                  ) : null}
                  {wards.map((w) => (
                    <option key={w.profileId} value={w.profileId}>
                      {w.labelTk}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-ink-primary">Hassahana</label>
                <select
                  value={facilityId}
                  onChange={(e) => setFacilityId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-500/20 bg-surface px-3 py-2 font-semibold"
                >
                  {filteredHospitals.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name} ({REGION_LABELS[h.region]})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block font-bold text-ink-primary">Sene</label>
                <input
                  type="date"
                  required
                  value={appointmentDate}
                  onChange={(e) => setAppointmentDate(e.target.value)}
                  className="tabular-vitals mt-1 w-full rounded-xl border border-slate-500/20 bg-surface px-3 py-2 font-semibold"
                />
              </div>

              <div>
                <label className="block font-bold text-ink-primary">Kabul ediş görnüşi</label>
                <div className="mt-1 grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: AppointmentType.IN_PERSON, label: 'Ýüzbe-ýüz' },
                      { id: AppointmentType.ONLINE, label: 'Onlaýn' },
                    ] as const
                  ).map((vt) => (
                    <button
                      key={vt.id}
                      type="button"
                      onClick={() => setVisitType(vt.id)}
                      className={`rounded-xl border py-2 font-bold transition ${
                        visitType === vt.id
                          ? 'border-alada-blue bg-alada-blue text-white'
                          : 'border-slate-500/20 bg-canvas text-ink-secondary'
                      }`}
                    >
                      {vt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label className="block font-bold text-ink-primary">Amatly wagt</label>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {TIME_SLOTS.map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => setTimeSlot(slot)}
                    className={`tabular-vitals rounded-full border px-3.5 py-1.5 font-bold transition ${
                      timeSlot === slot
                        ? 'border-alada-emerald bg-alada-emerald text-white'
                        : 'border-slate-500/20 bg-canvas text-ink-secondary'
                    }`}
                  >
                    {slot}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block font-bold text-ink-primary">Gysgaça bellik (islege görä)</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Alamatlaryňyzy ýa-da soragyňyzy ýazyň..."
                className="mt-1 w-full rounded-xl border border-slate-500/20 bg-surface p-3"
              />
            </div>

            {successMsg ? (
              <p className="rounded-xl bg-alada-emerald-soft px-3.5 py-2 font-bold text-alada-emerald-dark">
                {successMsg}
              </p>
            ) : null}
            {error ? (
              <p className="rounded-xl bg-alada-red-soft px-3.5 py-2 font-bold text-alada-red-dark">
                {error}
              </p>
            ) : null}

            <SpecularButton
              type="submit"
              tone="medical"
              size="md"
              disabled={submitting || !doctorId || !facilityId}
              className="w-full font-display text-xs font-extrabold tracking-wide uppercase"
            >
              {submitting ? 'Bellige alynýar...' : 'Kabul Edişi Tassykla'}
            </SpecularButton>
          </form>
        </BentoCard>
      </div>

      {/* 3. Upcoming Booked Appointments */}
      {appointments.length > 0 ? (
        <BentoCard
          padding="md"
          eyebrow={`Bellenen kabul edişler (${appointments.length})`}
          title="Meniň Lukman Ýazgylarym"
          icon={<ShiftCalendarIcon size={20} tone="vital" />}
        >
          <div className="grid gap-3 md:grid-cols-2">
            {appointments.map((a) => (
              <div
                key={a.id}
                className="rounded-2xl border border-slate-500/15 bg-canvas p-3.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display font-bold text-ink-primary">
                    {a.department} · {a.doctor.specialization ?? 'Lukman'}
                  </span>
                  <StatusPill tone="vital">{a.status}</StatusPill>
                </div>
                <p className="mt-1 text-ink-secondary">
                  {a.facility.name} ({REGION_LABELS[a.facility.region]})
                </p>
                <p className="tabular-vitals mt-1 font-bold text-alada-blue">
                  {new Date(a.appointmentDate).toLocaleDateString('tk-TM')} · {a.timeSlot} ·{' '}
                  {a.type === AppointmentType.ONLINE ? 'Onlaýn' : 'Ýüzbe-ýüz'}
                </p>
              </div>
            ))}
          </div>
        </BentoCard>
      ) : null}
    </div>
  );
}
