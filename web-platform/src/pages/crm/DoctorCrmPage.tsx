import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AppointmentStatus,
  AppointmentType,
  BLOOD_TYPE_LABELS,
  ChatType,
  REGION_LABELS,
  SocketEvents,
  VISION_LEVEL_LABELS,
  type BloodType,
  type Region,
  type VisionLevel,
} from '@alada/shared';
import {
  AladaLogoIcon,
  CheckVerifiedIcon,
  ConsultationChatIcon,
  DoctorStethoscopeIcon,
  EcgTelemetryIcon,
  MedicationPillIcon,
  ShiftCalendarIcon,
} from '../../components/icons/AladaIcons';
import { BentoCard } from '../../components/ui/BentoCard';
import { CitizenRegistryModule } from '../../components/registry/CitizenRegistryModule';
import { StatusPill } from '../../components/ui/StatusPill';
import { useAuth } from '../../context/AuthContext';
import { useSocket, useSocketEvent } from '../../context/SocketContext';
import { apiClient } from '../../lib/api-client';

interface DoctorAppointment {
  id: string;
  department: string;
  appointmentDate: string;
  timeSlot: string;
  type: AppointmentType;
  status: AppointmentStatus;
  notes: string | null;
  patientProfile: {
    id: string;
    firstName: string;
    lastName: string;
    age: number;
    bloodType: BloodType;
    allergies: string | null;
    user: { phone: string; email: string | null } | null;
  };
  facility: { id: string; name: string; region: Region };
}

interface DoctorPatientSummary {
  id: string;
  firstName: string;
  lastName: string;
  age: number;
  bloodType: BloodType;
  region: Region;
  visionLevel: VisionLevel;
  allergies: string | null;
  chronicDiseases: string | null;
  user: { id: string; phone: string; email: string | null } | null;
  telemetry: Array<{ systolicBp: number | null; diastolicBp: number | null; heartRate: number | null }>;
}

interface PatientClinicalDetail {
  id: string;
  firstName: string;
  lastName: string;
  age: number;
  bloodType: BloodType;
  region: Region;
  visionLevel: VisionLevel;
  hasDisability: boolean;
  allergies: string | null;
  chronicDiseases: string | null;
  user: { id: string; phone: string; email: string | null } | null;
  telemetry: Array<{
    id: string;
    systolicBp: number | null;
    diastolicBp: number | null;
    heartRate: number | null;
    spo2: number | null;
    recordedAt: string;
  }>;
  medicationReminders: Array<{
    id: string;
    medicineName: string;
    dosage: string;
    scheduleTimes: string[];
  }>;
}

interface ChatContact {
  id: string;
  phone: string;
  displayName: string;
  unreadCount: number;
}

interface ChatMsg {
  id: string;
  senderId: string;
  receiverId: string;
  message: string;
  createdAt: string;
}

export function DoctorCrmPage() {
  const { user, logout } = useAuth();
  const { connected } = useSocket();

  const [doctorTab, setDoctorTab] = useState<'workspace' | 'registry'>('workspace');
  const [typeFilter, setTypeFilter] = useState<'ALL' | AppointmentType>('ALL');
  const [appointments, setAppointments] = useState<DoctorAppointment[]>([]);
  const [patients, setPatients] = useState<DoctorPatientSummary[]>([]);
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null);
  const [clinicalDetail, setClinicalDetail] = useState<PatientClinicalDetail | null>(null);

  const [contacts, setContacts] = useState<ChatContact[]>([]);
  const [activePeerId, setActivePeerId] = useState<string>('');
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [noticeSent, setNoticeSent] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadDoctorWorkspace = useCallback(() => {
    setLoadError(null);
    Promise.all([
      apiClient
        .get<{ appointments: DoctorAppointment[] }>('/crm/doctor/appointments')
        .then((res) => setAppointments(res.appointments)),
      apiClient
        .get<{ patients: DoctorPatientSummary[] }>('/crm/doctor/patients')
        .then((res) => {
          setPatients(res.patients);
          setSelectedProfileId((prev) => prev ?? res.patients[0]?.id ?? null);
        }),
      apiClient
        .get<{ contacts: ChatContact[] }>('/consultations/contacts')
        .then((res) => {
          setContacts(res.contacts);
          if (res.contacts[0]) setActivePeerId((prev) => prev || res.contacts[0].id);
        }),
    ]).catch(() => {
      setLoadError('Lukman paneliniň maglumatlaryny ýükläp bolmady. Baglanyşygy barlaň.');
    });
  }, []);

  useEffect(() => {
    loadDoctorWorkspace();
  }, [loadDoctorWorkspace]);

  const loadClinicalCard = useCallback((profileId: string) => {
    apiClient
      .get<{ patient: PatientClinicalDetail }>(`/crm/doctor/patients/${profileId}`)
      .then((res) => setClinicalDetail(res.patient))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (selectedProfileId) loadClinicalCard(selectedProfileId);
  }, [selectedProfileId, loadClinicalCard]);

  useEffect(() => {
    if (!activePeerId) return;
    apiClient
      .get<{ messages: ChatMsg[] }>('/consultations', { peerId: activePeerId })
      .then((res) => setMessages(res.messages))
      .catch(() => {});
  }, [activePeerId]);

  useSocketEvent(SocketEvents.CHAT_NEW_MESSAGE, (msg) => {
    if (msg.senderId === activePeerId || msg.receiverId === activePeerId) {
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
    }
  });

  useSocketEvent(SocketEvents.TELEMETRY_UPDATE, (tel) => {
    if (tel.profileId === selectedProfileId) {
      loadClinicalCard(tel.profileId);
    }
  });

  useSocketEvent(SocketEvents.APPOINTMENT_UPDATED, () => {
    loadDoctorWorkspace();
  });

  const handleAppointmentStatus = async (id: string, status: AppointmentStatus) => {
    await apiClient.patch(`/crm/doctor/appointments/${id}`, { status });
    loadDoctorWorkspace();
  };

  const sendMessage = async (text: string) => {
    if (!activePeerId || !text.trim()) return;
    await apiClient.post('/consultations', {
      receiverId: activePeerId,
      chatType: ChatType.PERSONAL_DOCTOR,
      message: text.trim(),
    });
  };

  const handleChatSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    const text = chatInput.trim();
    setChatInput('');
    await sendMessage(text);
  };

  const handleQuickNotification = async (kind: 'appointment' | 'medication') => {
    if (!activePeerId) return;
    const text =
      kind === 'appointment'
        ? 'Ýazgy ýatlatmasy: Bellenen lukman kabul edişligiňize soňky Alada Watch gan basyşy görkezijileriňiz bilen öz wagtynda gatnaşmagyňyzy haýyş edýäris.'
        : 'Derman görkezmesi: Gündelik bellenen dermanlaryňyzy wagtynda kabul ediň we gan basyşyňyzy günde 2 gezek ölçäp belläň.';
    await sendMessage(text);
    setNoticeSent(
      kind === 'appointment' ? 'Ýazgy ýatlatmasy iberildi!' : 'Derman görkezmesi iberildi!',
    );
    window.setTimeout(() => setNoticeSent(null), 3500);
  };

  const filteredAppointments = appointments.filter(
    (a) => typeFilter === 'ALL' || a.type === typeFilter,
  );

  const telemetrySeries = (clinicalDetail?.telemetry ?? []).map((t) => ({
    time: new Date(t.recordedAt).toLocaleTimeString('tk-TM', {
      hour: '2-digit',
      minute: '2-digit',
    }),
    sys: t.systolicBp ?? 120,
    dia: t.diastolicBp ?? 80,
    hr: t.heartRate ?? 74,
  }));

  return (
    <div className="min-h-dvh bg-transparent text-ink-primary">
      {/* Doctor CRM Header (iPhone 18 Liquid Glass) */}
      <header className="alada-liquid-header sticky top-0 z-30">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <DoctorStethoscopeIcon size={32} tone="medical" className="bg-transparent" />
            <div className="bg-transparent">
              <h1 className="font-display text-base font-extrabold tracking-tight text-ink-primary">
                ALADA Lukmanlar Paneli
              </h1>
              <p className="text-xs text-ink-muted">
                {user?.specialization ?? 'Lukman'} · {user ? REGION_LABELS[user.region] : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="alada-liquid-segment text-xs font-bold">
              <button
                type="button"
                onClick={() => setDoctorTab('workspace')}
                className={`rounded-full px-3.5 py-1.5 transition active:scale-[0.97] ${
                  doctorTab === 'workspace'
                    ? 'bg-gradient-medical text-white shadow-sm'
                    : 'text-ink-secondary hover:text-ink-primary'
                }`}
              >
                Kabul ediş & Çat
              </button>
              <button
                type="button"
                onClick={() => setDoctorTab('registry')}
                className={`rounded-full px-3.5 py-1.5 transition active:scale-[0.97] ${
                  doctorTab === 'registry'
                    ? 'bg-gradient-medical text-white shadow-sm'
                    : 'text-ink-secondary hover:text-ink-primary'
                }`}
              >
                Raýat Kartalary & Priwiwka
              </button>
            </div>
            <StatusPill tone={connected ? 'vital' : 'amber'} pulse={connected}>
              {connected ? 'Onlaýn Çat Işjeň' : 'Birikdirilýär...'}
            </StatusPill>
            <button
              type="button"
              onClick={logout}
              className="alada-nav-ghost hover:border-alada-red/40 hover:text-alada-red"
            >
              Hasapdan çyk
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {loadError ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-500/35 bg-rose-500/12 px-4 py-3 text-xs font-semibold text-ink-primary"
          >
            <span>{loadError}</span>
            <button
              type="button"
              onClick={loadDoctorWorkspace}
              className="rounded-full bg-gradient-medical px-4 py-1.5 text-xs font-bold text-white"
            >
              Gaýtadan synan
            </button>
          </div>
        ) : null}
        {doctorTab === 'registry' ? (
          <CitizenRegistryModule apiBasePath="/crm/doctor/registry" theme="light" />
        ) : (
          <>
        {/* Top Row: Appointment Schedule Calendar + Patient Clinical Card & Telemetry Graph */}
        <div className="grid gap-5 xl:grid-cols-12">
          {/* Appointment Schedule Calendar */}
          <BentoCard
            className="xl:col-span-5"
            padding="md"
            eyebrow={`Kabul ediş tertibi (${filteredAppointments.length})`}
            title="Lukman kabul ediş senenamasy"
            icon={<ShiftCalendarIcon size={22} tone="medical" />}
            headerAction={
              <div className="inline-flex rounded-full border border-slate-900/10 bg-canvas p-0.5 text-[11px] font-bold">
                {(
                  [
                    { id: 'ALL', label: 'Ählisi' },
                    { id: AppointmentType.IN_PERSON, label: 'Ýüzbe-ýüz' },
                    { id: AppointmentType.ONLINE, label: 'Onlaýn' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setTypeFilter(f.id)}
                    className={`rounded-full px-2.5 py-1 ${
                      typeFilter === f.id ? 'bg-alada-blue text-white' : 'text-ink-secondary'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            }
          >
            <div className="max-h-[430px] space-y-3 overflow-y-auto pr-1">
              {filteredAppointments.length === 0 ? (
                <p className="py-8 text-center text-xs text-ink-muted">
                  Saýlanan süzgüç boýunça kabul ediş tapylmady.
                </p>
              ) : (
                filteredAppointments.map((a) => (
                  <div
                    key={a.id}
                    className="rounded-2xl border border-slate-900/8 bg-canvas p-3.5 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-display text-sm font-bold text-ink-primary">
                          {a.patientProfile.firstName} {a.patientProfile.lastName} (
                          {a.patientProfile.age}ý)
                        </p>
                        <p className="text-[11px] text-ink-secondary">
                          {a.department} · {a.facility.name}
                        </p>
                      </div>
                      <StatusPill
                        tone={a.type === AppointmentType.ONLINE ? 'vital' : 'medical'}
                      >
                        {a.type === AppointmentType.ONLINE ? 'Onlaýn' : 'Ýüzbe-ýüz'}
                      </StatusPill>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="tabular-vitals font-bold text-alada-blue-dark">
                        {new Date(a.appointmentDate).toLocaleDateString('tk-TM')} · {a.timeSlot}
                      </span>
                      <StatusPill tone={a.status === AppointmentStatus.COMPLETED ? 'vital' : 'amber'}>
                        {a.status}
                      </StatusPill>
                    </div>

                    {a.notes ? <p className="mt-1.5 text-[11px] text-ink-muted">{a.notes}</p> : null}

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSelectedProfileId(a.patientProfile.id)}
                        className="rounded-full border border-alada-blue/30 bg-surface px-3 py-1 text-[11px] font-bold text-alada-blue-dark hover:bg-alada-blue-soft"
                      >
                        Kartany aç
                      </button>
                      {a.status === AppointmentStatus.SCHEDULED ? (
                        <button
                          type="button"
                          onClick={() =>
                            void handleAppointmentStatus(a.id, AppointmentStatus.CONFIRMED)
                          }
                          className="rounded-full bg-alada-blue px-3 py-1 text-[11px] font-bold text-white"
                        >
                          Tassykla
                        </button>
                      ) : null}
                      {a.status !== AppointmentStatus.COMPLETED ? (
                        <button
                          type="button"
                          onClick={() =>
                            void handleAppointmentStatus(a.id, AppointmentStatus.COMPLETED)
                          }
                          className="rounded-full bg-alada-emerald px-3 py-1 text-[11px] font-bold text-white"
                        >
                          Tamamla
                        </button>
                      ) : null}
                    </div>
                  </div>
                ))
              )}
            </div>
          </BentoCard>

          {/* Patient Clinical Card & Telemetry Drawer (Recharts LineChart) */}
          <BentoCard
            className="xl:col-span-7"
            padding="md"
            eyebrow="Näsagyň Kliniki Kartasy we Telemetriýa"
            title={
              clinicalDetail
                ? `${clinicalDetail.firstName} ${clinicalDetail.lastName} (${clinicalDetail.age}ý)`
                : 'Näsagy saýlaň'
            }
            icon={<EcgTelemetryIcon size={22} tone="emergency" animated />}
            headerAction={
              <select
                aria-label="Näsag saýlamak"
                value={selectedProfileId ?? ''}
                onChange={(e) => setSelectedProfileId(e.target.value)}
                className="rounded-full border border-slate-900/12 bg-canvas px-3 py-1.5 text-xs font-bold"
              >
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.firstName} {p.lastName} ({BLOOD_TYPE_LABELS[p.bloodType]})
                  </option>
                ))}
              </select>
            }
          >
            {clinicalDetail ? (
              <div className="space-y-4">
                <div className="grid gap-2.5 text-xs sm:grid-cols-3">
                  <div className="rounded-2xl bg-canvas p-3">
                    <span className="text-ink-muted">Gan topary / Sebit</span>
                    <p className="tabular-vitals mt-0.5 font-display text-sm font-extrabold text-alada-red">
                      {BLOOD_TYPE_LABELS[clinicalDetail.bloodType]} ·{' '}
                      {REGION_LABELS[clinicalDetail.region]}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-alada-amber-soft/70 p-3">
                    <span className="font-bold text-alada-amber-dark">Allergiýalar</span>
                    <p className="mt-0.5 font-semibold text-ink-primary">
                      {clinicalDetail.allergies ?? 'Ýok'}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-canvas p-3">
                    <span className="text-ink-muted">Görüş / Dowamly</span>
                    <p className="mt-0.5 font-semibold text-ink-primary">
                      {VISION_LEVEL_LABELS[clinicalDetail.visionLevel]} ·{' '}
                      {clinicalDetail.chronicDiseases ?? 'Kadaly'}
                    </p>
                  </div>
                </div>

                {/* Recharts BP (mmHg) & Heart Rate (BPM) Line Chart */}
                <div className="rounded-2xl border border-slate-900/8 bg-canvas/70 p-3">
                  <p className="mb-2 text-xs font-bold text-ink-primary">
                    Alada Watch / Mobil Gan basyşy (mmHg) we Ýürek urşy (BPM) taryhy
                  </p>
                  {telemetrySeries.length > 0 ? (
                    <div className="h-52 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={telemetrySeries}>
                          <CartesianGrid strokeDasharray="3 3" stroke="rgba(15,23,42,0.08)" />
                          <XAxis dataKey="time" tick={{ fontSize: 11 }} />
                          <YAxis domain={[55, 200]} tick={{ fontSize: 11 }} />
                          <Tooltip />
                          <Legend wrapperStyle={{ fontSize: 11 }} />
                          <Line
                            type="monotone"
                            dataKey="sys"
                            name="Sistoliki (mmHg)"
                            stroke="#E11D48"
                            strokeWidth={2.4}
                            dot={{ r: 3 }}
                          />
                          <Line
                            type="monotone"
                            dataKey="dia"
                            name="Diastoliki (mmHg)"
                            stroke="#0284C7"
                            strokeWidth={2}
                            dot={{ r: 3 }}
                          />
                          <Line
                            type="monotone"
                            dataKey="hr"
                            name="Ýürek urşy (BPM)"
                            stroke="#059669"
                            strokeWidth={2}
                            strokeDasharray="4 4"
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <p className="py-8 text-center text-xs text-ink-muted">
                      Bu näsag üçin telemetriýa ýazgysy ýok.
                    </p>
                  )}
                </div>

                {/* Active Medications */}
                {clinicalDetail.medicationReminders.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <MedicationPillIcon size={17} tone="vital" />
                    <span className="font-bold text-ink-primary">Kabul edýän dermanlary:</span>
                    {clinicalDetail.medicationReminders.map((m) => (
                      <StatusPill key={m.id} tone="vital">
                        {m.medicineName} ({m.scheduleTimes.join(', ')})
                      </StatusPill>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
          </BentoCard>
        </div>

        {/* Bottom Row: Real-Time Online Consultation & Quick Notification Sender */}
        <BentoCard
          padding="lg"
          eyebrow="Hakyky Wagt Onlaýn Maslahat"
          title="Näsaglar bilen çat we Çalt Bildiriş Ugradyjy"
          subtitle="Socket.IO arkaly näsaglara onlaýn jogap beriň ýa-da bir basyşda ýazgy/derman ýatlatmasyny ugradyň."
          icon={<ConsultationChatIcon size={24} tone="medical" />}
          headerAction={
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleQuickNotification('appointment')}
                className="inline-flex items-center gap-1.5 rounded-full border border-alada-blue/30 bg-alada-blue-soft px-3.5 py-1.5 text-xs font-bold text-alada-blue-dark hover:bg-alada-blue hover:text-white"
              >
                <ShiftCalendarIcon size={15} tone="medical" />
                <span>Ýazgy ýatlatmasy</span>
              </button>
              <button
                type="button"
                onClick={() => void handleQuickNotification('medication')}
                className="inline-flex items-center gap-1.5 rounded-full border border-alada-emerald/30 bg-alada-emerald-soft px-3.5 py-1.5 text-xs font-bold text-alada-emerald-dark hover:bg-alada-emerald hover:text-white"
              >
                <MedicationPillIcon size={15} tone="vital" />
                <span>Derman görkezmesi</span>
              </button>
            </div>
          }
        >
          {noticeSent ? (
            <p className="mb-3 flex items-center gap-2 rounded-xl bg-alada-emerald-soft px-3.5 py-2 text-xs font-bold text-alada-emerald-dark">
              <CheckVerifiedIcon size={16} tone="vital" />
              {noticeSent}
            </p>
          ) : null}

          <div className="grid gap-4 lg:grid-cols-12">
            <div className="space-y-1.5 lg:col-span-4">
              <p className="text-[11px] font-bold text-ink-muted uppercase">Näsag aragatnaşyklary</p>
              {contacts.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setActivePeerId(c.id)}
                  className={`flex w-full items-center justify-between rounded-2xl border px-3.5 py-2.5 text-left text-xs font-bold transition ${
                    activePeerId === c.id
                      ? 'border-alada-blue bg-alada-blue-soft text-alada-blue-dark'
                      : 'border-slate-900/8 bg-canvas text-ink-primary hover:border-alada-blue/30'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <AladaLogoIcon size={16} tone="medical" />
                    {c.displayName}
                  </span>
                  {c.unreadCount > 0 ? (
                    <span className="tabular-vitals rounded-full bg-alada-red px-2 py-0.5 text-[10px] text-white">
                      {c.unreadCount}
                    </span>
                  ) : null}
                </button>
              ))}
            </div>

            <div className="flex flex-col lg:col-span-8">
              <div className="h-52 space-y-2 overflow-y-auto rounded-2xl border border-slate-900/8 bg-canvas p-3.5 text-xs">
                {messages.length === 0 ? (
                  <p className="text-ink-muted">Bu näsag bilen entek habarlaşylmady.</p>
                ) : (
                  messages.map((m) => {
                    const isMine = m.senderId === user?.id;
                    return (
                      <div
                        key={m.id}
                        className={`max-w-[85%] rounded-2xl px-3.5 py-2 ${
                          isMine
                            ? 'ml-auto bg-alada-blue text-white'
                            : 'bg-surface text-ink-primary shadow-2xs'
                        }`}
                      >
                        <p>{m.message}</p>
                        <span
                          className={`mt-1 block text-[10px] ${
                            isMine ? 'text-sky-100' : 'text-ink-muted'
                          }`}
                        >
                          {new Date(m.createdAt).toLocaleTimeString('tk-TM', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>

              <form onSubmit={handleChatSubmit} className="mt-3 flex gap-2">
                <input
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Näsaga lukman maslahatyny ýazyň..."
                  className="flex-1 rounded-full border border-slate-900/14 bg-surface px-4 py-2.5 text-xs"
                />
                <button
                  type="submit"
                  className="rounded-full bg-gradient-medical px-5 py-2.5 text-xs font-bold text-white"
                >
                  Ibermek
                </button>
              </form>
            </div>
          </div>
        </BentoCard>
          </>
        )}
      </main>
    </div>
  );
}
