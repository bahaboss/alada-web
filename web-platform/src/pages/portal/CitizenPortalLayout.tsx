import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BLOOD_TYPE_LABELS,
  BRAND,
  EmergencyStatus,
  EmergencyTrigger,
  REGION_LABELS,
  SOS_COUNTDOWN_SECONDS,
  SocketEvents,
  VISION_LEVEL_LABELS,
  type EmergencyCallPayload,
  type TelemetryPayload,
} from '@alada/shared';
import {
  AiPharmacyIcon,
  AladaLogoIcon,
  BloodDropIcon,
  CheckVerifiedIcon,
  ChevronArrowIcon,
  ConsultationChatIcon,
  EcgTelemetryIcon,
  MedicationPillIcon,
  ShiftCalendarIcon,
  SmartWatchSyncIcon,
  SosBeaconIcon,
  WardElderlyIcon,
} from '../../components/icons/AladaIcons';
import { BentoCard } from '../../components/ui/BentoCard';
import { GlassModal } from '../../components/ui/GlassModal';
import { Lanyard } from '../../components/ui/Lanyard';
import { EmergencyStatusPill, StatusPill } from '../../components/ui/StatusPill';
import { AccessibilityToggleButton } from '../../context/AccessibilityContext';
import { useAuth } from '../../context/AuthContext';
import { useSocket, useSocketEvent } from '../../context/SocketContext';
import { useUiPreferences, type UiTranslationKey } from '../../context/UiPreferencesContext';
import { apiClient } from '../../lib/api-client';
import {
  buildAladaStrapTexture,
  buildCitizenLanyardTextures,
} from '../../lib/lanyardCardTextures';

const PORTAL_NAV: ReadonlyArray<{
  to: string;
  end: boolean;
  labelKey: UiTranslationKey;
  icon: typeof EcgTelemetryIcon;
}> = [
  { to: '/portal', end: true, labelKey: 'portal.overview', icon: EcgTelemetryIcon },
  { to: '/portal/pharmacy-ai', end: false, labelKey: 'portal.pharmacyAi', icon: AiPharmacyIcon },
  { to: '/portal/wards', end: false, labelKey: 'portal.wards', icon: WardElderlyIcon },
  { to: '/portal/appointments', end: false, labelKey: 'portal.appointments', icon: ShiftCalendarIcon },
  { to: '/portal/blood-donation', end: false, labelKey: 'portal.bloodDonation', icon: BloodDropIcon },
];

export function CitizenPortalLayout() {
  const { user, profile, logout } = useAuth();
  const { connected } = useSocket();
  const { t } = useUiPreferences();

  const [latestBpLabel, setLatestBpLabel] = useState<string>('122/78 mmHg');
  const [activeCall, setActiveCall] = useState<EmergencyCallPayload | null>(null);
  const [countdownLeft, setCountdownLeft] = useState<number>(SOS_COUNTDOWN_SECONDS);
  const [sosModalOpen, setSosModalOpen] = useState(false);
  const [sosBusy, setSosBusy] = useState(false);
  const [portalError, setPortalError] = useState<string | null>(null);
  const [sidebarExpanded, setSidebarExpanded] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('alada_portal_sidebar') === 'expanded';
    } catch {
      return false;
    }
  });

  const toggleSidebar = () => {
    setSidebarExpanded((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('alada_portal_sidebar', next ? 'expanded' : 'collapsed');
      } catch {
        // Ignore storage restrictions
      }
      return next;
    });
  };

  const loadInitialState = useCallback(() => {
    setPortalError(null);
    Promise.all([
      apiClient
        .get<{
          profile: { telemetry?: Array<{ systolicBp: number | null; diastolicBp: number | null }> };
        }>('/citizen/profile')
        .then((res) => {
          const t = res.profile.telemetry?.[0];
          if (t?.systolicBp && t?.diastolicBp) {
            setLatestBpLabel(`${t.systolicBp}/${t.diastolicBp} mmHg`);
          }
        }),
      apiClient
        .get<{ calls: EmergencyCallPayload[] }>('/emergency/active')
        .then((res) => {
          if (res.calls[0]) {
            setActiveCall(res.calls[0]);
          }
        }),
    ]).catch(() => {
      setPortalError('Portal maglumatlaryny ýükläp bolmady. Baglanyşygy barlap täzeden synanyň.');
    });
  }, []);

  useEffect(() => {
    loadInitialState();
  }, [loadInitialState]);

  // Real-time Socket listeners for live Watch BP & SOS alerts
  useSocketEvent(SocketEvents.TELEMETRY_UPDATE, (payload: TelemetryPayload) => {
    if (payload.systolicBp && payload.diastolicBp) {
      setLatestBpLabel(`${payload.systolicBp}/${payload.diastolicBp} mmHg`);
    }
  });

  useSocketEvent(SocketEvents.SOS_COUNTDOWN_STARTED, (payload: EmergencyCallPayload) => {
    setActiveCall(payload);
    setCountdownLeft(payload.countdownSeconds ?? SOS_COUNTDOWN_SECONDS);
    setSosModalOpen(true);
  });

  useSocketEvent(SocketEvents.SOS_STATUS_UPDATED, (payload) => {
    if (payload.call) {
      if (payload.status === EmergencyStatus.CANCELLED || payload.status === EmergencyStatus.COMPLETED) {
        setActiveCall(null);
        setSosModalOpen(false);
      } else {
        setActiveCall(payload.call);
      }
    }
  });

  const escalateSos = useCallback(async (callId: string) => {
    setSosBusy(true);
    try {
      const res = await apiClient.post<{ call: EmergencyCallPayload }>(
        `/emergency/${callId}/escalate`,
      );
      setActiveCall(res.call);
    } catch {
      // Handled gracefully
    } finally {
      setSosBusy(false);
    }
  }, []);

  // 10-second automatic escalation timer while in COUNTDOWN state
  useEffect(() => {
    if (!activeCall || activeCall.status !== EmergencyStatus.COUNTDOWN) return;

    if (countdownLeft <= 0) {
      void escalateSos(activeCall.id);
      return;
    }

    const timer = window.setTimeout(() => {
      setCountdownLeft((c) => c - 1);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [activeCall, countdownLeft, escalateSos]);

  const handleTriggerSos = async () => {
    setSosBusy(true);
    try {
      const res = await apiClient.post<{ call: EmergencyCallPayload }>('/emergency/trigger', {
        triggeredBy: EmergencyTrigger.WEB_SOS,
        symptoms: 'Raýat Web Portalyndan gyssagly SOS çagyryşy',
      });
      setActiveCall(res.call);
      setCountdownLeft(SOS_COUNTDOWN_SECONDS);
      setSosModalOpen(true);
    } finally {
      setSosBusy(false);
    }
  };

  const handleCancelSos = async () => {
    if (!activeCall) return;
    setSosBusy(true);
    try {
      await apiClient.post(`/emergency/${activeCall.id}/cancel`);
      setActiveCall(null);
      setSosModalOpen(false);
    } finally {
      setSosBusy(false);
    }
  };

  return (
    <div className="min-h-dvh bg-transparent text-ink-primary">
      {/* iPhone 18 Liquid Glass Top Portal Bar */}
      <header className="alada-liquid-header sticky top-0 z-30">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label={sidebarExpanded ? 'Gapdal menýuny ýygna' : 'Gapdal menýuny aç'}
              title={sidebarExpanded ? 'Gapdal menýuny ýygna' : 'Gapdal menýuny aç'}
              className="hidden size-9 items-center justify-center rounded-xl border border-white/12 bg-white/[0.04] text-ink-secondary transition hover:border-sky-400/50 hover:bg-white/10 hover:text-ink-primary lg:inline-flex"
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <rect x="3" y="4" width="18" height="16" rx="3.5" stroke="currentColor" strokeWidth="1.75" />
                <path d="M9 4V20" stroke="currentColor" strokeWidth="1.75" />
              </svg>
            </button>

            <Link
              to="/"
              className="flex items-center gap-2.5 bg-transparent"
              style={{ background: 'transparent' }}
            >
              <AladaLogoIcon size={30} className="bg-transparent" />
              <div className="bg-transparent leading-tight">
                <span className="font-display text-sm font-extrabold tracking-wider text-ink-primary sm:text-base">
                  {BRAND.name}
                </span>
                <p className="hidden text-[11px] text-ink-muted sm:block">
                  {profile ? `${profile.firstName} ${profile.lastName}` : user?.phone}
                </p>
              </div>
            </Link>
          </div>

          {/* Live Watch/BP Status + Liquid Theme Switch + Accessibility Switch + Red SOS Button */}
          <div className="flex items-center gap-2">
            <StatusPill
              tone={connected ? 'vital' : 'medical'}
              pulse={connected}
              tabular
              icon={<SmartWatchSyncIcon size={14} tone="vital" />}
              className="hidden sm:inline-flex"
            >
              {latestBpLabel}
            </StatusPill>

            <AccessibilityToggleButton />

            <button
              type="button"
              disabled={sosBusy}
              onClick={
                activeCall ? () => setSosModalOpen(true) : handleTriggerSos
              }
              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-sos-pure px-3.5 py-1.5 font-display text-xs font-extrabold tracking-wide text-white uppercase shadow-[var(--shadow-sos)] transition hover:scale-[1.03] disabled:opacity-60"
            >
              <SosBeaconIcon size={16} className="brightness-200" animated />
              <span>
                {activeCall ? `SOS (${activeCall.status})` : t('portal.sosButton')}
              </span>
            </button>
          </div>
        </div>

        {/* Mobile/Tablet Horizontal Pill Navigation */}
        <nav
          aria-label="Raýat portaly bölümleri (mobil)"
          className="flex gap-1.5 overflow-x-auto border-t border-white/[0.06] px-4 py-2 lg:hidden"
        >
          {PORTAL_NAV.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                    isActive
                      ? 'bg-gradient-medical text-white shadow-xs'
                      : 'border border-white/10 bg-white/[0.04] text-slate-300 hover:text-white'
                  }`
                }
              >
                <Icon size={15} />
                <span>{t(item.labelKey)}</span>
              </NavLink>
            );
          })}
        </nav>
      </header>

      {/* Main Layout: Collapsible Icon-Rail Desktop Sidebar + Fluid Main Content */}
      <div className="mx-auto flex max-w-7xl items-start gap-5 px-4 py-6 sm:px-6">
        <aside
          aria-label="Raýat hyzmatlary gapdal paneli"
          className={`hidden shrink-0 transition-[width] duration-300 ease-out lg:block ${
            sidebarExpanded ? 'w-[260px]' : 'w-[72px]'
          }`}
        >
          <div className="sticky top-20 space-y-3">
            <div className="alada-liquid-glass rounded-3xl p-2">
              {/* Rail Header / Expand-Collapse Toggle */}
              <div
                className={`mb-2 flex items-center ${
                  sidebarExpanded ? 'justify-between px-2.5 pt-1' : 'justify-center pt-0.5'
                }`}
              >
                {sidebarExpanded ? (
                  <span className="font-display text-[10px] font-bold tracking-[0.16em] text-slate-400 uppercase">
                    {t('portal.services')}
                  </span>
                ) : null}
                <button
                  type="button"
                  onClick={toggleSidebar}
                  aria-label={sidebarExpanded ? 'Ýygna' : 'Giňelt'}
                  title={sidebarExpanded ? 'Ýygna' : 'Giňelt'}
                  className="inline-flex size-8 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-slate-300 transition hover:border-sky-400/50 hover:text-white"
                >
                  <ChevronArrowIcon
                    size={15}
                    direction={sidebarExpanded ? 'left' : 'right'}
                  />
                </button>
              </div>

              {/* Navigation Icons / Expanded Labels */}
              <nav className="space-y-1">
                {PORTAL_NAV.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      title={sidebarExpanded ? undefined : t(item.labelKey)}
                      className={({ isActive }) =>
                        `group relative flex items-center rounded-2xl transition ${
                          sidebarExpanded
                            ? 'gap-3 px-3 py-2.5 text-xs font-bold'
                            : 'justify-center p-2.5'
                        } ${
                          isActive
                            ? 'bg-sky-500/18 text-sky-200 ring-1 ring-sky-400/40 shadow-sm'
                            : 'text-slate-300 hover:bg-white/[0.07] hover:text-white'
                        }`
                      }
                    >
                      <Icon size={20} className="shrink-0" />
                      {sidebarExpanded ? (
                        <span className="truncate">{t(item.labelKey)}</span>
                      ) : (
                        <span className="pointer-events-none absolute left-[64px] z-40 whitespace-nowrap rounded-xl border border-white/15 bg-[#071226]/95 px-3 py-1.5 font-display text-xs font-semibold text-white opacity-0 shadow-xl backdrop-blur-xl transition-opacity duration-150 group-hover:opacity-100">
                          {t(item.labelKey)}
                        </span>
                      )}
                    </NavLink>
                  );
                })}
              </nav>
            </div>

            {/* Compact Medical Identity Card (Adapts cleanly between Icon Rail & Expanded) */}
            {profile ? (
              sidebarExpanded ? (
                <div className="alada-liquid-glass space-y-2.5 rounded-3xl p-4 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-display font-bold text-white">
                      Lukmançylyk pasporty
                    </span>
                    <span className="tabular-vitals rounded-full border border-rose-400/35 bg-rose-500/18 px-2.5 py-0.5 font-extrabold text-rose-200">
                      {BLOOD_TYPE_LABELS[profile.bloodType]}
                    </span>
                  </div>
                  <p className="text-slate-300">
                    {REGION_LABELS[profile.region]} · {profile.age} ýaş
                  </p>
                  <p className="text-slate-400">
                    Görüş: <strong className="text-slate-200">{VISION_LEVEL_LABELS[profile.visionLevel]}</strong>
                  </p>
                  <button
                    type="button"
                    onClick={logout}
                    className="mt-1 w-full rounded-xl border border-white/12 bg-white/[0.05] py-2 text-xs font-semibold text-slate-200 transition hover:border-rose-400/50 hover:bg-rose-500/15 hover:text-rose-200"
                  >
                    {t('portal.logout')}
                  </button>
                </div>
              ) : (
                <div className="alada-liquid-glass flex flex-col items-center gap-2 rounded-3xl p-2.5">
                  <span
                    title={`Gan topary: ${BLOOD_TYPE_LABELS[profile.bloodType]}`}
                    className="tabular-vitals inline-flex size-10 items-center justify-center rounded-2xl border border-rose-400/35 bg-rose-500/18 text-xs font-extrabold text-rose-200"
                  >
                    {BLOOD_TYPE_LABELS[profile.bloodType]}
                  </span>
                  <button
                    type="button"
                    onClick={logout}
                    title="Hasapdan çykmak"
                    aria-label="Hasapdan çykmak"
                    className="inline-flex size-10 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] text-slate-300 transition hover:border-rose-400/50 hover:bg-rose-500/15 hover:text-rose-200"
                  >
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path
                        d="M15 3H7C5.9 3 5 3.9 5 5V19C5 20.1 5.9 21 7 21H15M10 12H20M20 12L17 9M20 12L17 15"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                </div>
              )
            ) : null}
          </div>
        </aside>

        <main className="min-w-0 flex-1 space-y-4">
          <h1 className="sr-only">ALADA Raýat Portaly</h1>
          {portalError ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-500/35 bg-rose-500/12 px-4 py-3 text-xs font-semibold text-ink-primary"
            >
              <span>{portalError}</span>
              <button
                type="button"
                onClick={loadInitialState}
                className="rounded-full bg-gradient-medical px-4 py-1.5 text-xs font-bold text-white"
              >
                Gaýtadan synan
              </button>
            </div>
          ) : null}
          <Outlet />
        </main>
      </div>

      {/* Live SOS Countdown / Dispatch Status Modal */}
      <GlassModal
        open={sosModalOpen && activeCall !== null}
        onClose={() => setSosModalOpen(false)}
        maxWidth="md"
        icon={<SosBeaconIcon size={24} animated />}
        title={
          activeCall?.status === EmergencyStatus.COUNTDOWN
            ? 'Gyssagly SOS yzyna sanaşy başlady!'
            : 'Gyssagly SOS çagyryşy işjeň ýagdaýda'
        }
        subtitle={
          activeCall
            ? `Näsag: ${activeCall.patientName} · Sebit: ${REGION_LABELS[activeCall.region]}`
            : undefined
        }
      >
        {activeCall ? (
          <div className="space-y-4">
            {activeCall.status === EmergencyStatus.COUNTDOWN ? (
              <div className="rounded-3xl border border-alada-red/25 bg-alada-red-soft p-6 text-center">
                <p className="text-xs font-bold text-alada-red-dark uppercase">
                  Dispetçer merkezine iberilmegine galan wagt:
                </p>
                <p className="tabular-vitals mt-2 text-6xl font-extrabold text-alada-red">
                  {countdownLeft}s
                </p>
                <p className="mt-2 text-xs text-ink-secondary">
                  Eger tötänleýin basylan bolsa, aşakdaky ýatyrmak düwmesine basyň.
                </p>
              </div>
            ) : (
              <div className="space-y-2 rounded-2xl border border-slate-900/10 bg-canvas p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-ink-secondary">Häzirki ýagdaýy:</span>
                  <EmergencyStatusPill status={activeCall.status} />
                </div>
                {activeCall.assignedBrigadeCode ? (
                  <p className="text-xs font-bold text-alada-blue-dark">
                    Ugradylan tiz kömek brigadasy: {activeCall.assignedBrigadeCode}
                  </p>
                ) : (
                  <p className="text-xs text-ink-secondary">
                    Nobatçy dispetçer çagyryşy kabul etdi we jaň edýär...
                  </p>
                )}
              </div>
            )}

            <div className="flex flex-wrap gap-2.5">
              {activeCall.status === EmergencyStatus.COUNTDOWN ? (
                <button
                  type="button"
                  disabled={sosBusy}
                  onClick={() => void escalateSos(activeCall.id)}
                  className="flex-1 rounded-full bg-gradient-emergency py-3 text-xs font-extrabold text-white uppercase shadow-sm"
                >
                  Garaşman derrew iber
                </button>
              ) : null}

              {(activeCall.status === EmergencyStatus.COUNTDOWN ||
                activeCall.status === EmergencyStatus.PENDING) ? (
                <button
                  type="button"
                  disabled={sosBusy}
                  onClick={handleCancelSos}
                  className="flex-1 rounded-full border border-slate-900/15 bg-surface py-3 text-xs font-bold text-ink-primary hover:bg-slate-100"
                >
                  Çagyryşy ýatyrmak
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </GlassModal>
    </div>
  );
}

/* Citizen Portal Overview Dashboard (`/portal`) */
interface ReminderItem {
  id: string;
  profileId: string;
  patientName: string;
  medicineName: string;
  dosage: string;
  scheduleTimes: string[];
  takenLogs: Array<{ scheduledFor: string; takenAt: string }>;
  isActive: boolean;
}

export function CitizenPortalOverviewPage() {
  const [profileData, setProfileData] = useState<{
    id: string;
    firstName: string;
    lastName: string;
    age: number;
    bloodType: keyof typeof BLOOD_TYPE_LABELS;
    region: keyof typeof REGION_LABELS;
    visionLevel: keyof typeof VISION_LEVEL_LABELS;
    allergies: string | null;
    chronicDiseases: string | null;
    isRegisteredInAladaEmergency: boolean;
    gpsConsent: boolean;
    selfiePhotoUrl?: string | null;
    passportNumber?: string | null;
    biometricVerified?: boolean;
    telemetry: Array<{
      id: string;
      systolicBp: number | null;
      diastolicBp: number | null;
      heartRate: number | null;
      recordedAt: string;
    }>;
  } | null>(null);

  const [reminders, setReminders] = useState<ReminderItem[]>([]);
  const [newMedName, setNewMedName] = useState('');
  const [newMedDosage, setNewMedDosage] = useState('1 gerdejik');
  const [newMedTime, setNewMedTime] = useState('09:00');
  const [chatPeerId, setChatPeerId] = useState<string>('');
  const [contacts, setContacts] = useState<
    Array<{ id: string; specialization: string | null; role: string; recommendedChatType: string }>
  >([]);
  const [messages, setMessages] = useState<
    Array<{ id: string; senderId: string; message: string; createdAt: string }>
  >([]);
  const [chatText, setChatText] = useState('');
  const [profileDetailsOpen, setProfileDetailsOpen] = useState(false);
  const [citizenCardTex, setCitizenCardTex] = useState<{ front?: string; back?: string }>({});
  const citizenStrapTex = useMemo(
    () => buildAladaStrapTexture('ALADA  ·  RAÝAT  ·  24/7  ·  '),
    [],
  );

  useEffect(() => {
    if (!profileData) return;
    let cancelled = false;
    void buildCitizenLanyardTextures({
      fullName: `${profileData.firstName} ${profileData.lastName}`,
      regionLabel: REGION_LABELS[profileData.region],
      bloodTypeLabel: BLOOD_TYPE_LABELS[profileData.bloodType],
      age: profileData.age,
      passportNumber: profileData.passportNumber,
      biometricVerified: profileData.biometricVerified,
      allergies: profileData.allergies,
      chronicDiseases: profileData.chronicDiseases,
      visionLabel: VISION_LEVEL_LABELS[profileData.visionLevel],
      photoUrl: profileData.selfiePhotoUrl,
    }).then((tex) => {
      if (!cancelled) setCitizenCardTex(tex);
    });
    return () => {
      cancelled = true;
    };
  }, [profileData]);

  const loadOverview = useCallback(() => {
    apiClient
      .get<{ profile: NonNullable<typeof profileData> }>('/citizen/profile')
      .then((r) => setProfileData(r.profile))
      .catch(() => {});

    apiClient
      .get<{ reminders: ReminderItem[] }>('/citizen/reminders')
      .then((r) => setReminders(r.reminders))
      .catch(() => {});

    apiClient
      .get<{
        contacts: Array<{
          id: string;
          specialization: string | null;
          role: string;
          recommendedChatType: string;
        }>;
      }>('/consultations/contacts')
      .then((r) => {
        setContacts(r.contacts);
        if (r.contacts[0]) setChatPeerId((prev) => prev || r.contacts[0].id);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (!chatPeerId) return;
    apiClient
      .get<{ messages: Array<{ id: string; senderId: string; message: string; createdAt: string }> }>(
        '/consultations',
        { peerId: chatPeerId },
      )
      .then((r) => setMessages(r.messages))
      .catch(() => {});
  }, [chatPeerId]);

  useSocketEvent(SocketEvents.CHAT_NEW_MESSAGE, (msg) => {
    if (msg.senderId === chatPeerId || msg.receiverId === chatPeerId) {
      setMessages((prev) => [...prev, msg]);
    }
  });

  const handleMarkTaken = async (reminderId: string) => {
    await apiClient.patch(`/citizen/reminders/${reminderId}`, {
      markTaken: { scheduledFor: new Date().toTimeString().slice(0, 5) },
    });
    loadOverview();
  };

  const handleAddReminder = async (e: FormEvent) => {
    e.preventDefault();
    if (!newMedName.trim()) return;
    await apiClient.post('/citizen/reminders', {
      medicineName: newMedName.trim(),
      dosage: newMedDosage.trim() || '1 gerdejik',
      scheduleTimes: [newMedTime],
    });
    setNewMedName('');
    loadOverview();
  };

  const handleSendChat = async (e: FormEvent) => {
    e.preventDefault();
    if (!chatPeerId || !chatText.trim()) return;
    const peer = contacts.find((c) => c.id === chatPeerId);
    await apiClient.post('/consultations', {
      receiverId: chatPeerId,
      chatType: peer?.recommendedChatType ?? 'DUTY_DOCTOR',
      message: chatText.trim(),
    });
    setChatText('');
  };

  const chartSeries = (profileData?.telemetry ?? [])
    .slice()
    .reverse()
    .map((t) => ({
      time: new Date(t.recordedAt).toLocaleTimeString('tk-TM', {
        hour: '2-digit',
        minute: '2-digit',
      }),
      sys: t.systolicBp ?? 120,
      dia: t.diastolicBp ?? 80,
    }));

  return (
    <div className="space-y-6">
      {/* Quick Module Bento Tiles */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Link to="/portal/pharmacy-ai" className="block">
          <BentoCard
            variant="interactive"
            padding="sm"
            icon={<AiPharmacyIcon size={20} tone="vital" />}
            title="AI Dermanhana"
            subtitle="Alamat barlagy we 24/7 dermanhana"
          />
        </Link>
        <Link to="/portal/wards" className="block">
          <BentoCard
            variant="interactive"
            padding="sm"
            icon={<WardElderlyIcon size={20} tone="amber" />}
            title="Hossarlyk & Watch"
            subtitle="Ýaşuly hossar we gan basyşy çägi"
          />
        </Link>
        <Link to="/portal/appointments" className="block">
          <BentoCard
            variant="interactive"
            padding="sm"
            icon={<ShiftCalendarIcon size={20} tone="medical" />}
            title="Lukmana ýazylmak"
            subtitle="Ýüzbe-ýüz we onlaýn kabul ediş"
          />
        </Link>
        <Link to="/portal/blood-donation" className="block">
          <BentoCard
            variant="interactive"
            padding="sm"
            icon={<BloodDropIcon size={20} tone="emergency" />}
            title="Gan donorçylygy"
            subtitle="Sebitleýin gyssagly donor tory"
          />
        </Link>
      </div>

      {/* Compact Mockup-Inspired Personal Profile + Telemetry Chart */}
      <div className="grid gap-5 xl:grid-cols-12">
        <BentoCard className="xl:col-span-5" padding="md">
          {profileData ? (
            <div className="space-y-4 text-xs">
              {/* Compact Avatar + Greeting Header (Screen 3 inspired) */}
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3.5">
                  <div className="relative flex size-14 shrink-0 items-center justify-center rounded-full border-2 border-alada-emerald/60 bg-alada-emerald-soft">
                    {profileData.selfiePhotoUrl ? (
                      <img
                        src={profileData.selfiePhotoUrl}
                        alt={profileData.firstName}
                        className="size-full rounded-full object-cover"
                      />
                    ) : (
                      <span className="font-display text-lg font-extrabold text-alada-emerald-dark">
                        {profileData.firstName[0]}
                        {profileData.lastName[0]}
                      </span>
                    )}
                    {profileData.biometricVerified ? (
                      <span
                        title="Biometrik tassyklanan"
                        className="absolute -right-0.5 -bottom-0.5 inline-flex size-5 items-center justify-center rounded-full border-2 border-surface bg-alada-emerald text-[10px] font-bold text-white"
                      >
                        ✓
                      </span>
                    ) : null}
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-ink-muted">Salam,</p>
                    <h2 className="truncate font-display text-lg font-extrabold text-ink-primary">
                      {profileData.firstName} {profileData.lastName}
                    </h2>
                    <p className="truncate text-[11px] text-ink-secondary">
                      {REGION_LABELS[profileData.region]}
                      {profileData.passportNumber ? ` · ${profileData.passportNumber}` : ''}
                    </p>
                  </div>
                </div>
              </div>

              {/* 3D Interactive Citizen Medical ID Card (<Lanyard />) */}
              <div className="alada-cinema-dark relative h-[270px] w-full overflow-hidden rounded-[24px] border border-emerald-400/20 bg-gradient-to-b from-slate-950 via-[#071a33] to-slate-950 sm:h-[330px]">
                <div className="pointer-events-none absolute inset-x-0 top-2.5 z-10 flex items-center justify-between px-3">
                  <span className="rounded-full border border-emerald-400/25 bg-slate-950/70 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300 backdrop-blur-md">
                    3D Saglyk Şahadatnamasy
                  </span>
                  <span className="rounded-full border border-white/10 bg-slate-950/60 px-2 py-0.5 text-[9.5px] font-semibold text-slate-300 backdrop-blur-md">
                    Öwürmek üçin basyň
                  </span>
                </div>
                <Lanyard
                  frontImage={citizenCardTex.front}
                  backImage={citizenCardTex.back}
                  strapImage={citizenStrapTex}
                  finish="holographic"
                  metal="silver"
                  cardColor="#071326"
                  strapColor="#0b1630"
                  size={0.68}
                  strapLength={0.4}
                  cornerRadius={0.32}
                  breeze={0.4}
                  interactive
                  intro
                />
              </div>

              {/* 3 Compact Bento Stat Tiles (Screen 3 inspired) */}
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-2xl border border-slate-500/15 bg-canvas p-3 text-center">
                  <span className="text-[10px] font-semibold text-ink-muted">Gan topary</span>
                  <p className="tabular-vitals mt-1 font-display text-base font-extrabold text-alada-red">
                    {BLOOD_TYPE_LABELS[profileData.bloodType]}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-500/15 bg-canvas p-3 text-center">
                  <span className="text-[10px] font-semibold text-ink-muted">Soňky BP</span>
                  <p className="tabular-vitals mt-1 font-display text-base font-extrabold text-alada-blue">
                    {profileData.telemetry?.[0]?.systolicBp && profileData.telemetry?.[0]?.diastolicBp
                      ? `${profileData.telemetry[0].systolicBp}/${profileData.telemetry[0].diastolicBp}`
                      : '122/78'}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-500/15 bg-canvas p-3 text-center">
                  <span className="text-[10px] font-semibold text-ink-muted">Ýaşy</span>
                  <p className="tabular-vitals mt-1 font-display text-base font-extrabold text-ink-primary">
                    {profileData.age} ý
                  </p>
                </div>
              </div>

              {/* Collapsible Health Details Toggle (reduces visual clutter) */}
              <button
                type="button"
                onClick={() => setProfileDetailsOpen((v) => !v)}
                className="flex min-h-10 w-full items-center justify-between rounded-2xl border border-slate-500/15 bg-canvas px-3.5 py-2 text-xs font-bold text-ink-primary transition hover:border-alada-blue"
              >
                <span>Saglyk kartynyň goşmaça detallary</span>
                <span>{profileDetailsOpen ? 'Ýap ▲' : 'Aç ▼'}</span>
              </button>

              {profileDetailsOpen ? (
              <div className="space-y-1.5 rounded-2xl border border-slate-500/15 bg-canvas/80 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-ink-muted">Görüş derejesi</span>
                  <span className="font-bold text-ink-primary">
                    {VISION_LEVEL_LABELS[profileData.visionLevel]}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-ink-muted">Allergiýa</span>
                  <span className="truncate font-semibold text-ink-primary">
                    {profileData.allergies || 'Ýok'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-ink-muted">Dowamly kesel</span>
                  <span className="truncate font-semibold text-ink-primary">
                    {profileData.chronicDiseases || 'Ýok'}
                  </span>
                </div>
              </div>
              ) : null}

              <div className="flex flex-wrap gap-1.5">
                {profileData.isRegisteredInAladaEmergency ? (
                  <StatusPill tone="vital" icon={<CheckVerifiedIcon size={13} tone="vital" />}>
                    Alada SOS Işjeň
                  </StatusPill>
                ) : null}
                <StatusPill tone={profileData.gpsConsent ? 'medical' : 'neutral'}>
                  {profileData.gpsConsent ? 'GPS Açyk' : 'GPS Ýapyk'}
                </StatusPill>
              </div>
            </div>
          ) : (
            <p className="py-6 text-center text-xs text-ink-muted">Profil ýüklenýär...</p>
          )}
        </BentoCard>

        <BentoCard
          className="xl:col-span-7"
          eyebrow="Telemetriýa Dinamikasy"
          title="Gan basyşy görkezijileri (Sistoliki / Diastoliki)"
          subtitle="Alada Watch, Health Connect we Apple Health sinhronizasiýasy"
          icon={<EcgTelemetryIcon size={22} tone="medical" animated />}
        >
          {chartSeries.length > 0 ? (
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(15,23,42,0.06)" />
                  <XAxis dataKey="time" tick={{ fontSize: 11 }} />
                  <YAxis domain={[60, 190]} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="sys"
                    name="Sistoliki (mmHg)"
                    stroke="#E11D48"
                    fill="rgba(225,29,72,0.14)"
                    strokeWidth={2.2}
                  />
                  <Area
                    type="monotone"
                    dataKey="dia"
                    name="Diastoliki (mmHg)"
                    stroke="#0284C7"
                    fill="rgba(2,132,199,0.12)"
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="py-10 text-center text-xs text-ink-muted">
              Häzirlikçe telemetriýa ýazgysy ýok. "Hossarlyk we Alada Tiz Kömek" bölüminden synag
              ölçegini iberip bilersiňiz.
            </p>
          )}
        </BentoCard>
      </div>

      {/* Medication Reminders + Online Doctor Consultation */}
      <div className="grid gap-5 lg:grid-cols-2">
        <BentoCard
          eyebrow="Gündelik tertip"
          title="Derman ýatlatmalary"
          subtitle="Özüňiziň we hossarlykdaky ýaşulularyň derman kabul ediş wagtlary"
          icon={<MedicationPillIcon size={22} tone="vital" />}
        >
          <div className="space-y-2.5">
            {reminders.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-900/8 bg-canvas p-3"
              >
                <div>
                  <p className="font-display text-xs font-bold text-ink-primary">
                    {r.medicineName}
                  </p>
                  <p className="text-[11px] text-ink-secondary">
                    {r.patientName} · {r.dosage} ·{' '}
                    <span className="tabular-vitals font-bold">{r.scheduleTimes.join(', ')}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleMarkTaken(r.id)}
                  className="rounded-full bg-alada-emerald px-3 py-1.5 text-[11px] font-bold text-white hover:bg-alada-emerald-dark"
                >
                  Içildi ({r.takenLogs.length})
                </button>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddReminder} className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-4">
            <input
              value={newMedName}
              onChange={(e) => setNewMedName(e.target.value)}
              placeholder="Dermanyň ady"
              className="rounded-xl border border-slate-900/12 bg-surface px-3 py-2 text-xs sm:col-span-2"
            />
            <input
              type="time"
              value={newMedTime}
              onChange={(e) => setNewMedTime(e.target.value)}
              className="tabular-vitals rounded-xl border border-slate-900/12 bg-surface px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="rounded-xl bg-alada-blue px-3 py-2 text-xs font-bold text-white hover:bg-alada-blue-dark"
            >
              Goşmak
            </button>
          </form>
        </BentoCard>

        <BentoCard
          eyebrow="Hakyky Wagt Çat"
          title="Lukman bilen onlaýn maslahat"
          subtitle="Şahsy lukman ýa-da nobatçy hünärmen bilen göni habarlaşyň"
          icon={<ConsultationChatIcon size={22} tone="medical" />}
        >
          {/* Modern Doctor Selector Pills with Live Status Dot */}
          <div className="flex flex-wrap gap-1.5">
            {contacts.map((c) => {
              const active = c.id === chatPeerId;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setChatPeerId(c.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-bold transition ${
                    active
                      ? 'border-alada-blue bg-alada-blue text-white shadow-xs'
                      : 'border-slate-500/20 bg-canvas text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  <span className="size-2 rounded-full bg-emerald-400" />
                  <span>{c.specialization ?? c.role}</span>
                </button>
              );
            })}
          </div>

          {/* Upgraded Chat Conversation Stream */}
          <div className="mt-3 flex h-56 flex-col gap-2.5 overflow-y-auto rounded-3xl border border-slate-500/15 bg-canvas/90 p-3.5 text-xs">
            {messages.length === 0 ? (
              <div className="m-auto text-center text-ink-muted">
                <p className="font-semibold text-ink-primary">Lukman onlaýn garaşýar</p>
                <p className="mt-1 text-[11px]">
                  Alamatlaryňyzy ýa-da derman soragyňyzy aşakda ýazyň.
                </p>
              </div>
            ) : (
              messages.map((m) => {
                const isPeer = m.senderId === chatPeerId;
                return (
                  <div
                    key={m.id}
                    className={`flex items-end gap-2 ${isPeer ? 'justify-start' : 'justify-end'}`}
                  >
                    {isPeer ? (
                      <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-alada-emerald-soft text-[10px] font-extrabold text-alada-emerald-dark">
                        DR
                      </span>
                    ) : null}
                    <div
                      className={`max-w-[78%] rounded-2xl px-3.5 py-2.5 leading-relaxed shadow-2xs ${
                        isPeer
                          ? 'rounded-bl-sm border border-slate-500/15 bg-surface text-ink-primary'
                          : 'rounded-br-sm bg-gradient-medical text-white'
                      }`}
                    >
                      <p>{m.message}</p>
                      <span
                        className={`mt-1 block text-[9.5px] ${
                          isPeer ? 'text-ink-muted' : 'text-white/75'
                        }`}
                      >
                        {new Date(m.createdAt).toLocaleTimeString('tk-TM', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Quick-Reply Symptom Chips */}
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {['Gan basyşym galdy', 'Derman dozasyny soraýaryn', 'Barlag wagtyny takykla'].map(
              (chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setChatText(chip)}
                  className="rounded-full border border-slate-500/20 bg-canvas px-2.5 py-1 text-[10px] font-semibold text-ink-secondary hover:border-alada-blue hover:text-ink-primary"
                >
                  {chip}
                </button>
              ),
            )}
          </div>

          <form onSubmit={handleSendChat} className="mt-3 flex items-center gap-2">
            <input
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              placeholder="Lukmana hat ýazyň..."
              className="flex-1 rounded-full border border-slate-500/20 bg-surface px-4 py-2.5 text-xs focus:border-alada-blue focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-full bg-gradient-medical px-5 py-2.5 text-xs font-extrabold text-white shadow-xs transition hover:brightness-105"
            >
              Ugrat →
            </button>
          </form>
        </BentoCard>
      </div>
    </div>
  );
}
