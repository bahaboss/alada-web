import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import L from 'leaflet';
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import { Link, useNavigate } from 'react-router-dom';
import {
  BLOOD_TYPE_LABELS,
  BloodType,
  DisabilityLevel,
  Gender,
  REGION_LABELS,
  Region,
  VisionLevel,
  type BiometricVerifyResponse,
  type PatientProfileSummary,
  type PublicUser,
} from '@alada/shared';
import {
  AladaBrandLockup,
  AladaLogoIcon,
  AmbulanceBeaconIcon,
  CheckVerifiedIcon,
  ChevronArrowIcon,
  DoctorStethoscopeIcon,
  SosBeaconIcon,
  VisionAccessibilityIcon,
  buildLeafletMarkerMarkup,
} from '../components/icons/AladaIcons';
import { BentoCard } from '../components/ui/BentoCard';
import { SpecularButton } from '../components/ui/SpecularButton';
import { StatusPill } from '../components/ui/StatusPill';
import { AccessibilityToggleButton, useAccessibility } from '../context/AccessibilityContext';
import { getHomeRouteForRole, useAuth } from '../context/AuthContext';
import { useUiPreferences } from '../context/UiPreferencesContext';
import { apiClient } from '../lib/api-client';
import { REGION_CENTERS_WEB } from '../lib/regions';

const VISION_OPTIONS_TK: ReadonlyArray<{
  value: VisionLevel;
  labelTk: string;
  descTk: string;
}> = [
  { value: VisionLevel.GOOD, labelTk: 'Gowy', descTk: 'Adaty ölçegli şrift we reňkler' },
  { value: VisionLevel.MODERATE, labelTk: 'Orta', descTk: 'Aýdyň çäkler, adaty ululyk' },
  { value: VisionLevel.LOW, labelTk: 'Pes', descTk: '1.25x ulaldylan şrift we güýçli kontrast' },
  { value: VisionLevel.BLIND, labelTk: 'Görmeýär', descTk: '1.4x iň ýokary kontrast we ses goldawy' },
];

const DISABILITY_OPTIONS_TK: ReadonlyArray<{
  value: DisabilityLevel;
  labelTk: string;
}> = [
  { value: DisabilityLevel.NONE, labelTk: 'Ýok' },
  { value: DisabilityLevel.GROUP_1, labelTk: 'I topar' },
  { value: DisabilityLevel.GROUP_2, labelTk: 'II topar' },
  { value: DisabilityLevel.GROUP_3, labelTk: 'III topar' },
];

function GpsMapClickHandler({
  onPick,
}: {
  onPick: (lat: number, lng: number) => void;
}) {
  useMapEvents({
    click(e) {
      onPick(
        Math.round(e.latlng.lat * 10000) / 10000,
        Math.round(e.latlng.lng * 10000) / 10000,
      );
    },
  });
  return null;
}

function RecenterMap({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();
  useEffect(() => {
    map.setView([lat, lng], map.getZoom(), { animate: true });
  }, [lat, lng, map]);
  return null;
}

/* Citizen Login Page (`/auth/login`) */
export function CitizenLoginPage() {
  const { login, isLoading } = useAuth();
  const { t } = useUiPreferences();
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState('merdan@alada.tm');
  const [password, setPassword] = useState('Alada2026!');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const session = await login({ identifier, password });
      navigate(getHomeRouteForRole(session.user.role));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Giriş amala aşmady');
    }
  };

  const quickDemoAccounts = [
    { label: 'Merdan (2 ýaşuly hossar)', email: 'merdan@alada.tm' },
    { label: 'Gülşat (Pes görüş · 1.25x)', email: 'gulsat@alada.tm' },
    { label: 'Döwletgeldi (O- Donor)', email: 'dowlet@alada.tm' },
  ];

  return (
    <div className="relative flex min-h-dvh flex-col justify-between overflow-hidden bg-transparent px-4 py-6 sm:py-10">
      {/* Ambient ECG Pulse Line Backdrop (matches Image 2 aesthetic) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-1/2 -z-10 -translate-y-1/2 opacity-30"
      >
        <svg viewBox="0 0 1200 220" className="h-56 w-full" fill="none">
          <defs>
            <linearGradient id="loginEcgGrad" x1="0" y1="110" x2="1200" y2="110" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FF2A4B" stopOpacity="0" />
              <stop offset="30%" stopColor="#FF2A4B" stopOpacity="0.95" />
              <stop offset="65%" stopColor="#38BDF8" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#2563EB" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path
            d="M0 115 H210 L235 115 L252 62 L272 170 L294 34 L318 152 L338 115 H820 L848 115 L868 72 L888 160 L908 42 L930 148 L952 115 H1200"
            stroke="url(#loginEcgGrad)"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>

      {/* Top Return & Accessibility Bar */}
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-2">
        <Link
          to="/"
          className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs font-bold text-slate-200 backdrop-blur-md transition hover:border-sky-400/50 hover:text-white"
        >
          <ChevronArrowIcon size={16} direction="left" />
          <span>{t('auth.backHome')}</span>
        </Link>
        <div className="flex items-center gap-2">
          <AccessibilityToggleButton />
        </div>
      </div>

      {/* Split Hero Login Composition (Left: Transparent Brand Lockup | Right: Neon Glass Card) */}
      <main className="mx-auto my-8 grid w-full max-w-5xl items-center gap-10 lg:grid-cols-12">
        <div className="space-y-5 text-center lg:col-span-6 lg:text-left">
          <div className="flex justify-center bg-transparent lg:justify-start">
            <AladaBrandLockup size="xl" stacked={false} showSubtitle />
          </div>
          <h1 className="font-display text-3xl font-extrabold leading-tight text-white sm:text-4xl">
            Sanly Tiz Kömek we Saglyk Ekosistemasyna giriň.
          </h1>
          <div className="flex flex-wrap justify-center gap-2 pt-1 lg:justify-start">
            <StatusPill tone="emergency" pulse>
              20s Awto-SOS Goragy
            </StatusPill>
            <StatusPill tone="medical">5 Welaýat + Aşgabat & Arkadag</StatusPill>
          </div>
        </div>

        <div className="lg:col-span-6">
          <div className="alada-glass-neon mx-auto max-w-md rounded-[var(--radius-bento-lg)] p-6 sm:p-8">
            <div className="mb-5 text-center">
              <h2 className="font-display text-2xl font-extrabold text-white">
                {t('auth.loginTitle')}
              </h2>
              <p className="mt-1 text-xs text-slate-300">
                {t('auth.loginSub')}
              </p>
            </div>

            <div className="mb-4 space-y-1.5">
              <p className="text-[11px] font-semibold text-slate-400">
                Synag hasabyny bir basyşda saýlaň:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {quickDemoAccounts.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => {
                      setIdentifier(acc.email);
                      setPassword('Alada2026!');
                    }}
                    className="rounded-full border border-white/14 bg-white/6 px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition hover:border-sky-400/50 hover:bg-sky-400/15 hover:text-white"
                  >
                    {acc.label}
                  </button>
                ))}
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="login-id" className="block text-xs font-semibold text-slate-200">
                  Telefon belgisi, E-poçta ýa-da Biometrik Pasport ID
                </label>
                <input
                  id="login-id"
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="+99365300301, merdan@alada.tm ýa-da I-AŞ 482910"
                  className="mt-1.5 w-full rounded-2xl border border-white/18 bg-white/8 px-4 py-2.5 text-sm text-white backdrop-blur-md focus:border-sky-400 focus-visible:ring-2 focus-visible:ring-sky-400/60"
                />
              </div>

              <div>
                <label htmlFor="login-pw" className="block text-xs font-semibold text-slate-200">
                  Açar söz
                </label>
                <input
                  id="login-pw"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1.5 w-full rounded-2xl border border-white/18 bg-white/8 px-4 py-2.5 text-sm text-white backdrop-blur-md focus:border-sky-400 focus-visible:ring-2 focus-visible:ring-sky-400/60"
                />
              </div>

              {error ? (
                <p role="alert" className="rounded-xl border border-rose-500/35 bg-rose-500/15 px-3 py-2 text-xs font-medium text-rose-200">
                  {error}
                </p>
              ) : null}

              <SpecularButton
                type="submit"
                tone="emergency"
                forceDarkSurface
                size="md"
                radius={999}
                disabled={isLoading}
                className="w-full font-display text-xs font-extrabold tracking-wider uppercase"
              >
                {isLoading ? 'Girilýär...' : 'Ulgama gir'}
              </SpecularButton>
            </form>

            <div className="mt-5 flex items-center justify-between border-t border-white/12 pt-4 text-xs text-slate-300">
              <Link to="/auth/register" className="font-bold text-sky-300 hover:text-sky-200 hover:underline">
                Täze anketa açmak
              </Link>
              <Link to="/crm/login" className="text-slate-300 hover:text-white">
                Işgärler CRM
              </Link>
            </div>
          </div>
        </div>
      </main>

      <div className="mx-auto w-full max-w-5xl text-center text-[11px] text-slate-400">
        ALADA Sanly Tiz Kömek Ekosistemasy · 24/7 Şifrlenen Giriş
      </div>
    </div>
  );
}

// ============================================================================
// 2. Multi-Step Citizen Registration Anketa (`/auth/register`)
// ============================================================================
export function CitizenRegisterPage() {
  const { setSession } = useAuth();
  const { syncProfileAccessibility, setManualOverride, tier } = useAccessibility();
  const navigate = useNavigate();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [submitting, setSubmitting] = useState(false);
  const [verifyingBio, setVerifyingBio] = useState(false);
  const [bioResponse, setBioResponse] = useState<BiometricVerifyResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    // Step 1: Account Credentials & Biometric Passport ID Verification
    phone: '+99365',
    email: '',
    password: '',
    confirmPassword: '',
    passportNumber: '',
    biometricMethod: 'PASSPORT_SCAN' as 'FACE_ID' | 'FINGERPRINT' | 'PASSPORT_SCAN',
    biometricVerified: false,
    passportPhotoDataUrl: '',
    passportPhotoUrl: '',
    selfiePhotoDataUrl: '',
    selfiePhotoUrl: '',
    // Step 2: Personal & Medical + GPS Picker
    firstName: '',
    lastName: '',
    age: 45,
    gender: Gender.FEMALE as Gender,
    bloodType: BloodType.A_POS as BloodType,
    region: Region.ASHGABAT as Region,
    address: '',
    gpsConsent: true,
    gpsLat: REGION_CENTERS_WEB.ASHGABAT.lat,
    gpsLng: REGION_CENTERS_WEB.ASHGABAT.lng,
    // Step 3: Health, Disability, Vision & Emergency Enrollment
    hasDisability: false,
    disabilityLevel: DisabilityLevel.NONE as DisabilityLevel,
    visionLevel: VisionLevel.GOOD as VisionLevel,
    allergies: '',
    chronicDiseases: '',
    isRegisteredInAladaEmergency: true,
  });

  // Live preview of Auto-Accessibility when user modifies visionLevel / hasDisability in Step 3
  useEffect(() => {
    if (step === 3) {
      setManualOverride(null);
      syncProfileAccessibility({
        visionLevel: form.visionLevel,
        hasDisability: form.hasDisability,
      });
    }
  }, [step, form.visionLevel, form.hasDisability, setManualOverride, syncProfileAccessibility]);

  const gpsPinIcon = useMemo(
    () =>
      L.divIcon({
        html: buildLeafletMarkerMarkup('ward'),
        className: 'bg-transparent border-0',
        iconSize: [36, 36],
        iconAnchor: [18, 18],
      }),
    [],
  );

  const handleRegionChange = (nextRegion: Region) => {
    const center = REGION_CENTERS_WEB[nextRegion];
    setForm((f) => ({
      ...f,
      region: nextRegion,
      gpsLat: center.lat,
      gpsLng: center.lng,
    }));
  };

  const handleUseBrowserGps = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setForm((f) => ({
          ...f,
          gpsConsent: true,
          gpsLat: Math.round(pos.coords.latitude * 10000) / 10000,
          gpsLng: Math.round(pos.coords.longitude * 10000) / 10000,
        }));
      },
      () => {
        // Keep map pin if browser geolocation is denied
      },
    );
  };

  const handleBiometricPhotoSelect = (
    e: ChangeEvent<HTMLInputElement>,
    field: 'passportPhotoDataUrl' | 'selfiePhotoDataUrl',
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setForm((f) => ({ ...f, [field]: String(reader.result ?? '') }));
    };
    reader.readAsDataURL(file);
  };

  const handleVerifyBiometricId = async () => {
    setError(null);
    if (form.passportNumber.trim().length < 5) {
      setError('Biometrik şahsy ID ýa-da pasport belgisini giriziň (meselem: I-AŞ 482910)');
      return;
    }
    setVerifyingBio(true);
    try {
      const res = await apiClient.post<BiometricVerifyResponse>('/auth/verify-biometric-id', {
        passportNumber: form.passportNumber.trim(),
        biometricMethod: form.biometricMethod,
        passportPhotoDataUrl: form.passportPhotoDataUrl || null,
        selfiePhotoDataUrl: form.selfiePhotoDataUrl || null,
      });
      setBioResponse(res);
      setForm((f) => ({
        ...f,
        passportNumber: res.passportNumber,
        biometricVerified: res.verified,
        passportPhotoUrl: res.passportPhotoUrl ?? f.passportPhotoUrl,
        selfiePhotoUrl: res.selfiePhotoUrl ?? f.selfiePhotoUrl,
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Biometrik ID tassyklanmady');
    } finally {
      setVerifyingBio(false);
    }
  };

  const advanceStep = () => {
    setError(null);
    if (step === 1) {
      if (form.phone.trim().length < 8) {
        setError('Telefon belgiňizi doly giriziň (meselem: +99365123456)');
        return;
      }
      if (form.password.length < 6) {
        setError('Açar söz azyndan 6 nyşandan ybarat bolmaly');
        return;
      }
      if (form.password !== form.confirmPassword) {
        setError('Açar sözler gabat gelmeýär');
        return;
      }
      setStep(2);
      return;
    }

    if (step === 2) {
      if (!form.firstName.trim() || !form.lastName.trim()) {
        setError('Adyňyzy we familiýaňyzy doly giriziň');
        return;
      }
      if (form.age < 1 || form.age > 125) {
        setError('Ýaş görkezijisi nädogry');
        return;
      }
      setStep(3);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (step < 3) {
      advanceStep();
      return;
    }

    setSubmitting(true);
    try {
      const result = await apiClient.post<{
        token: string;
        user: PublicUser;
        profile: PatientProfileSummary | null;
      }>('/auth/register', {
        phone: form.phone.trim(),
        email: form.email.trim() || null,
        password: form.password,
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        age: Number(form.age),
        gender: form.gender,
        bloodType: form.bloodType,
        region: form.region,
        address: form.address.trim() || null,
        gpsConsent: form.gpsConsent,
        gpsLat: form.gpsConsent ? form.gpsLat : null,
        gpsLng: form.gpsConsent ? form.gpsLng : null,
        hasDisability: form.hasDisability,
        disabilityLevel: form.hasDisability ? form.disabilityLevel : DisabilityLevel.NONE,
        visionLevel: form.visionLevel,
        allergies: form.allergies.trim() || null,
        chronicDiseases: form.chronicDiseases.trim() || null,
        isRegisteredInAladaEmergency: form.isRegisteredInAladaEmergency,
        passportNumber: form.passportNumber.trim() || null,
        biometricVerified: form.biometricVerified,
        passportPhotoUrl: form.passportPhotoUrl || null,
        passportPhotoDataUrl: !form.passportPhotoUrl && form.passportPhotoDataUrl ? form.passportPhotoDataUrl : null,
        selfiePhotoUrl: form.selfiePhotoUrl || null,
        selfiePhotoDataUrl: !form.selfiePhotoUrl && form.selfiePhotoDataUrl ? form.selfiePhotoDataUrl : null,
      });

      setSession({
        token: result.token,
        user: result.user,
        profile: result.profile,
        adminPinVerified: false,
      });
      navigate('/portal');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Hasaba alyşda ýalňyşlyk ýüze çykdy');
    } finally {
      setSubmitting(false);
    }
  };

  const stepLabels = [
    { num: 1, titleTk: 'Hasap maglumatlary' },
    { num: 2, titleTk: 'Şahsy anketa we GPS' },
    { num: 3, titleTk: 'Saglyk we Elýeterlilik' },
  ] as const;

  return (
    <div className="min-h-dvh bg-canvas px-4 py-8 sm:py-10">
      <div className="mx-auto mb-6 flex max-w-2xl flex-wrap items-center justify-between gap-3">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-xs font-bold text-ink-secondary hover:text-ink-primary"
        >
          <ChevronArrowIcon size={16} direction="left" />
          <span>Baş sahypa</span>
        </Link>
        <AccessibilityToggleButton />
      </div>

      <main className="mx-auto max-w-2xl">
        <h1 className="sr-only">ALADA Sanly lukmançylyk kartasyny açmak</h1>
        <BentoCard
          padding="lg"
          icon={<SosBeaconIcon size={24} animated />}
          eyebrow={`ALADA Raýat Anketasy · Ädim ${step} / 3`}
          title="Sanly lukmançylyk kartasyny açmak"
          subtitle="Diňe synag (sintetiki) maglumatlaryny giriziň. Ähli görkezijiler gyssagly kömek wagtynda lukmanlara we dispetçere tiz ýardam berýär."
        >
          {/* 3-Step Progress Header */}
          <div className="mb-6 grid grid-cols-3 gap-2">
            {stepLabels.map((item) => {
              const active = step === item.num;
              const done = step > item.num;
              return (
                <button
                  key={item.num}
                  type="button"
                  onClick={() => {
                    if (item.num < step) setStep(item.num);
                  }}
                  className={`flex items-center gap-2 rounded-2xl border px-3 py-2.5 text-left text-xs font-bold transition ${
                    active
                      ? 'border-alada-blue bg-alada-blue-soft text-alada-blue-dark'
                      : done
                        ? 'border-alada-emerald/30 bg-alada-emerald-soft/60 text-alada-emerald-dark'
                        : 'border-slate-900/8 bg-canvas text-ink-muted'
                  }`}
                >
                  <span className="tabular-vitals inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-surface text-[11px] font-extrabold shadow-2xs">
                    {done ? '✓' : item.num}
                  </span>
                  <span className="truncate">{item.titleTk}</span>
                </button>
              );
            })}
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {/* ==================== STEP 1: ACCOUNT CREDENTIALS ==================== */}
            {step === 1 ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label htmlFor="reg-phone" className="block text-xs font-semibold text-ink-primary">
                    Telefon belgisi (esasy giriş belgisi) *
                  </label>
                  <input
                    id="reg-phone"
                    type="tel"
                    required
                    value={form.phone}
                    onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                    placeholder="+99365123456"
                    className="mt-1.5 w-full rounded-2xl border border-slate-900/14 bg-surface px-4 py-2.5 text-sm text-ink-primary focus:border-alada-blue focus-visible:ring-2 focus-visible:ring-sky-400/60"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="reg-email" className="block text-xs font-semibold text-ink-primary">
                    E-poçta salgysy (hökmany däl)
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                    placeholder="rayat@alada.tm"
                    className="mt-1.5 w-full rounded-2xl border border-slate-900/14 bg-surface px-4 py-2.5 text-sm text-ink-primary focus:border-alada-blue focus-visible:ring-2 focus-visible:ring-sky-400/60"
                  />
                </div>

                <div>
                  <label htmlFor="reg-pass" className="block text-xs font-semibold text-ink-primary">
                    Açar söz (azyndan 6 nyşan) *
                  </label>
                  <input
                    id="reg-pass"
                    type="password"
                    required
                    minLength={6}
                    value={form.password}
                    onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                    className="mt-1.5 w-full rounded-2xl border border-slate-900/14 bg-surface px-4 py-2.5 text-sm text-ink-primary focus:border-alada-blue focus-visible:ring-2 focus-visible:ring-sky-400/60"
                  />
                </div>

                <div>
                  <label htmlFor="reg-pass2" className="block text-xs font-semibold text-ink-primary">
                    Açar sözi gaýtalaň *
                  </label>
                  <input
                    id="reg-pass2"
                    type="password"
                    required
                    minLength={6}
                    value={form.confirmPassword}
                    onChange={(e) => setForm((f) => ({ ...f, confirmPassword: e.target.value }))}
                    className="mt-1.5 w-full rounded-2xl border border-slate-900/14 bg-surface px-4 py-2.5 text-sm text-ink-primary focus:border-alada-blue focus-visible:ring-2 focus-visible:ring-sky-400/60"
                  />
                </div>

                {/* Biometric Personal ID / Passport Verification & Photo Upload */}
                <div className="sm:col-span-2 space-y-3 rounded-3xl border border-alada-blue/25 bg-alada-blue-soft/35 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-extrabold tracking-wide text-alada-blue uppercase">
                        Biometrik Şahsy ID / Pasport Tassyklama
                      </p>
                      <p className="text-[11px] text-ink-secondary">
                        Pasport belgiňizi giriziň we pasport/selfi suratyňyzy ýükläň (serwer surat jogabyny gaýtarýar).
                      </p>
                    </div>
                    {form.biometricVerified ? (
                      <StatusPill tone="vital">Tassyklandy</StatusPill>
                    ) : (
                      <StatusPill tone="amber">Garaşylýar</StatusPill>
                    )}
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="reg-passport" className="block text-xs font-semibold text-ink-primary">
                        Pasport / Biometrik Şahsy ID belgisi
                      </label>
                      <input
                        id="reg-passport"
                        type="text"
                        value={form.passportNumber}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            passportNumber: e.target.value,
                            biometricVerified: false,
                          }))
                        }
                        placeholder="Meselem: I-AŞ 482910"
                        className="mt-1 w-full rounded-xl border border-slate-900/14 bg-surface px-3.5 py-2 text-xs font-semibold text-ink-primary"
                      />
                    </div>

                    <div>
                      <label htmlFor="reg-bio-method" className="block text-xs font-semibold text-ink-primary">
                        Biometrik tassyklama usuly
                      </label>
                      <select
                        id="reg-bio-method"
                        value={form.biometricMethod}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            biometricMethod: e.target.value as 'FACE_ID' | 'FINGERPRINT' | 'PASSPORT_SCAN',
                          }))
                        }
                        className="mt-1 w-full rounded-xl border border-slate-900/14 bg-surface px-3 py-2 text-xs font-semibold text-ink-primary"
                      >
                        <option value="PASSPORT_SCAN">Biometrik Pasport Skaneri</option>
                        <option value="FACE_ID">Ýüz Biometriýasy (Face ID)</option>
                        <option value="FINGERPRINT">Barmak yzy (Fingerprint)</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-2xl border border-slate-900/10 bg-surface p-3">
                      <label htmlFor="reg-passport-photo" className="block text-[11px] font-bold text-ink-primary">
                        1. Pasport / ID suraty (PNG/JPG)
                      </label>
                      <input
                        id="reg-passport-photo"
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        capture="environment"
                        onChange={(e) => handleBiometricPhotoSelect(e, 'passportPhotoDataUrl')}
                        className="mt-1.5 w-full text-[11px] text-ink-secondary"
                      />
                      {form.passportPhotoDataUrl ? (
                        <img
                          src={form.passportPhotoDataUrl}
                          alt="Pasport suraty"
                          className="mt-2 h-20 w-full rounded-xl object-cover border border-slate-900/10"
                        />
                      ) : null}
                    </div>

                    <div className="rounded-2xl border border-slate-900/10 bg-surface p-3">
                      <label htmlFor="reg-selfie-photo" className="block text-[11px] font-bold text-ink-primary">
                        2. Biometrik selfi suraty (Ýüz barlagy)
                      </label>
                      <input
                        id="reg-selfie-photo"
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        capture="user"
                        onChange={(e) => handleBiometricPhotoSelect(e, 'selfiePhotoDataUrl')}
                        className="mt-1.5 w-full text-[11px] text-ink-secondary"
                      />
                      {form.selfiePhotoDataUrl ? (
                        <img
                          src={form.selfiePhotoDataUrl}
                          alt="Biometrik selfi"
                          className="mt-2 h-20 w-full rounded-xl object-cover border border-slate-900/10"
                        />
                      ) : null}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      disabled={verifyingBio}
                      onClick={() => void handleVerifyBiometricId()}
                      className="inline-flex items-center gap-1.5 rounded-full bg-alada-blue px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:brightness-105 disabled:opacity-60"
                    >
                      <CheckVerifiedIcon size={15} className="brightness-200" />
                      <span>
                        {verifyingBio ? 'Tassyklanýar...' : 'Biometrik ID we Suraty Tassykla'}
                      </span>
                    </button>

                    {bioResponse ? (
                      <div className="text-[11px] font-semibold text-alada-emerald-dark">
                        <p>{bioResponse.messageTk} ({bioResponse.verificationCode})</p>
                        {bioResponse.passportPhotoUrl || bioResponse.selfiePhotoUrl ? (
                          <p className="text-[10px] text-ink-secondary">
                            Serwer surat jogaby: {bioResponse.passportPhotoUrl ?? bioResponse.selfiePhotoUrl}
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>
            ) : null}

            {/* ==================== STEP 2: PERSONAL, MEDICAL & GPS ==================== */}
            {step === 2 ? (
              <div className="space-y-4">
                <div className="grid gap-3.5 sm:grid-cols-2">
                  <div>
                    <label htmlFor="reg-fn" className="block text-xs font-semibold text-ink-primary">
                      Ady *
                    </label>
                    <input
                      id="reg-fn"
                      required
                      value={form.firstName}
                      onChange={(e) => setForm((f) => ({ ...f, firstName: e.target.value }))}
                      placeholder="Meselem: Aýjemal"
                      className="mt-1 w-full rounded-2xl border border-slate-900/14 bg-surface px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="reg-ln" className="block text-xs font-semibold text-ink-primary">
                      Familiýasy *
                    </label>
                    <input
                      id="reg-ln"
                      required
                      value={form.lastName}
                      onChange={(e) => setForm((f) => ({ ...f, lastName: e.target.value }))}
                      placeholder="Meselem: Geldiýewa"
                      className="mt-1 w-full rounded-2xl border border-slate-900/14 bg-surface px-3.5 py-2.5 text-sm"
                    />
                  </div>

                  <div>
                    <label htmlFor="reg-age" className="block text-xs font-semibold text-ink-primary">
                      Ýaşy *
                    </label>
                    <input
                      id="reg-age"
                      type="number"
                      min={1}
                      max={120}
                      required
                      value={form.age}
                      onChange={(e) => setForm((f) => ({ ...f, age: Number(e.target.value) }))}
                      className="tabular-vitals mt-1 w-full rounded-2xl border border-slate-900/14 bg-surface px-3.5 py-2.5 text-sm"
                    />
                  </div>

                  <div>
                    <span className="block text-xs font-semibold text-ink-primary">Jynsy *</span>
                    <div className="mt-1 grid grid-cols-2 gap-2">
                      {(
                        [
                          { val: Gender.MALE, label: 'Erkek' },
                          { val: Gender.FEMALE, label: 'Zenan' },
                        ] as const
                      ).map((g) => (
                        <button
                          key={g.val}
                          type="button"
                          onClick={() => setForm((f) => ({ ...f, gender: g.val }))}
                          className={`rounded-2xl border py-2.5 text-xs font-bold transition ${
                            form.gender === g.val
                              ? 'border-alada-blue bg-alada-blue text-white'
                              : 'border-slate-900/12 bg-surface text-ink-secondary hover:text-ink-primary'
                          }`}
                        >
                          {g.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Blood Type Visual Grid */}
                <div>
                  <span className="block text-xs font-semibold text-ink-primary">
                    Gan topary (Rezus görkezijisi bilen) *
                  </span>
                  <div className="mt-1.5 grid grid-cols-4 gap-2 sm:grid-cols-8">
                    {(Object.values(BloodType) as BloodType[]).map((bt) => {
                      const selected = form.bloodType === bt;
                      return (
                        <button
                          key={bt}
                          type="button"
                          onClick={() => setForm((f) => ({ ...f, bloodType: bt }))}
                          className={`tabular-vitals rounded-2xl border py-2.5 text-center text-xs font-extrabold transition ${
                            selected
                              ? 'border-alada-red bg-gradient-emergency text-white shadow-xs'
                              : 'border-slate-900/12 bg-surface text-ink-primary hover:border-alada-red/40'
                          }`}
                        >
                          {BLOOD_TYPE_LABELS[bt]}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Region + Address */}
                <div className="grid gap-3.5 sm:grid-cols-2">
                  <div>
                    <label htmlFor="reg-region" className="block text-xs font-semibold text-ink-primary">
                      Sebit / Welaýat *
                    </label>
                    <select
                      id="reg-region"
                      value={form.region}
                      onChange={(e) => handleRegionChange(e.target.value as Region)}
                      className="mt-1 w-full rounded-2xl border border-slate-900/14 bg-surface px-3.5 py-2.5 text-sm"
                    >
                      {(Object.values(Region) as Region[]).map((r) => (
                        <option key={r} value={r}>
                          {REGION_LABELS[r]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="reg-addr" className="block text-xs font-semibold text-ink-primary">
                      Ýaşaýan salgysy (synag salgysy)
                    </label>
                    <input
                      id="reg-addr"
                      value={form.address}
                      onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                      placeholder="Köçe, jaý belgisi"
                      className="mt-1 w-full rounded-2xl border border-slate-900/14 bg-surface px-3.5 py-2.5 text-sm"
                    />
                  </div>
                </div>

                {/* Explicit GPS Consent Toggle + Interactive Leaflet Picker */}
                <div className="rounded-3xl border border-slate-900/10 bg-canvas p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <label className="flex cursor-pointer items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={form.gpsConsent}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, gpsConsent: e.target.checked }))
                        }
                        className="size-4 accent-alada-blue"
                      />
                      <span className="text-xs font-bold text-ink-primary">
                        GPS ýerleşişimi paýlaşmaga razy
                      </span>
                    </label>

                    {form.gpsConsent ? (
                      <button
                        type="button"
                        onClick={handleUseBrowserGps}
                        className="inline-flex items-center gap-1.5 rounded-full border border-alada-blue/30 bg-surface px-3 py-1 text-[11px] font-bold text-alada-blue-dark hover:bg-alada-blue-soft"
                      >
                        <AmbulanceBeaconIcon size={14} tone="medical" />
                        <span>Häzirki ýerleşişimi al</span>
                      </button>
                    ) : null}
                  </div>

                  {form.gpsConsent ? (
                    <div className="mt-3 space-y-2">
                      <p className="text-[11px] text-ink-secondary">
                        Takyk ýerleşişi bellemek üçin kartanyň üstüne basyň:
                        <span className="tabular-vitals ml-1.5 font-bold text-ink-primary">
                          {form.gpsLat.toFixed(4)}°N, {form.gpsLng.toFixed(4)}°E
                        </span>
                      </p>
                      <div className="h-52 w-full overflow-hidden rounded-2xl border border-slate-900/12">
                        <MapContainer
                          center={[form.gpsLat, form.gpsLng]}
                          zoom={13}
                          scrollWheelZoom={false}
                          className="h-full w-full"
                        >
                          <TileLayer
                            attribution='&copy; OpenStreetMap'
                            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                          />
                          <RecenterMap lat={form.gpsLat} lng={form.gpsLng} />
                          <GpsMapClickHandler
                            onPick={(lat, lng) =>
                              setForm((f) => ({ ...f, gpsLat: lat, gpsLng: lng }))
                            }
                          />
                          <Marker position={[form.gpsLat, form.gpsLng]} icon={gpsPinIcon} />
                        </MapContainer>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-2 text-xs text-ink-muted">
                      GPS razylygy öçürilen — gizlinlik düzgünine görä koordinatlaryňyz maglumat
                      bazasynda saklanmaz (`gpsLat: null`).
                    </p>
                  )}
                </div>
              </div>
            ) : null}

            {/* ==================== STEP 3: HEALTH & ACCESSIBILITY ==================== */}
            {step === 3 ? (
              <div className="space-y-5">
                {/* Vision Level Selector with Immediate Auto-Accessibility Activation */}
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-ink-primary">
                      Görüjilik ukyby / Zreniýa derejesi *
                    </span>
                    <StatusPill tone={tier === 'standard' ? 'medical' : 'vital'} pulse={tier !== 'standard'}>
                      {tier === 'maximum'
                        ? '1.4x Ýokary kontrast işjeňleşdi'
                        : tier === 'elevated'
                          ? '1.25x Ulaldylan elýeterlilik işjeňleşdi'
                          : 'Adaty ekran görnüşi'}
                    </StatusPill>
                  </div>

                  <div className="mt-2 grid gap-2.5 sm:grid-cols-2">
                    {VISION_OPTIONS_TK.map((opt) => {
                      const active = form.visionLevel === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() =>
                            setForm((f) => ({ ...f, visionLevel: opt.value }))
                          }
                          className={`flex items-start gap-3 rounded-2xl border p-3.5 text-left transition ${
                            active
                              ? 'border-alada-blue bg-alada-blue-soft ring-2 ring-alada-blue/30'
                              : 'border-slate-900/12 bg-surface hover:border-alada-blue/35'
                          }`}
                        >
                          <VisionAccessibilityIcon
                            size={20}
                            tone={active ? 'medical' : 'slate'}
                            className="mt-0.5"
                          />
                          <div>
                            <p className="font-display text-sm font-bold text-ink-primary">
                              {opt.labelTk}
                            </p>
                            <p className="mt-0.5 text-xs text-ink-secondary">{opt.descTk}</p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Disability Status */}
                <div className="rounded-2xl border border-slate-900/10 bg-canvas p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs font-bold text-ink-primary">
                      Maýyplyk derejesi:
                    </span>
                    <div className="inline-flex rounded-full border border-slate-900/12 bg-surface p-1">
                      <button
                        type="button"
                        onClick={() =>
                          setForm((f) => ({
                            ...f,
                            hasDisability: false,
                            disabilityLevel: DisabilityLevel.NONE,
                          }))
                        }
                        className={`rounded-full px-3.5 py-1 text-xs font-bold ${
                          !form.hasDisability ? 'bg-slate-900 text-white' : 'text-ink-secondary'
                        }`}
                      >
                        Ýok
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setForm((f) => ({
                            ...f,
                            hasDisability: true,
                            disabilityLevel:
                              f.disabilityLevel === DisabilityLevel.NONE
                                ? DisabilityLevel.GROUP_2
                                : f.disabilityLevel,
                          }))
                        }
                        className={`rounded-full px-3.5 py-1 text-xs font-bold ${
                          form.hasDisability ? 'bg-alada-blue text-white' : 'text-ink-secondary'
                        }`}
                      >
                        Bar
                      </button>
                    </div>
                  </div>

                  {form.hasDisability ? (
                    <div className="mt-3 grid grid-cols-3 gap-2">
                      {DISABILITY_OPTIONS_TK.filter((d) => d.value !== DisabilityLevel.NONE).map(
                        (d) => (
                          <button
                            key={d.value}
                            type="button"
                            onClick={() =>
                              setForm((f) => ({ ...f, disabilityLevel: d.value }))
                            }
                            className={`rounded-xl border py-2 text-xs font-bold ${
                              form.disabilityLevel === d.value
                                ? 'border-alada-blue bg-alada-blue text-white'
                                : 'border-slate-900/12 bg-surface text-ink-primary'
                            }`}
                          >
                            {d.labelTk}
                          </button>
                        ),
                      )}
                    </div>
                  ) : null}
                </div>

                {/* Allergies & Chronic Diseases */}
                <div className="grid gap-3.5 sm:grid-cols-2">
                  <div>
                    <label htmlFor="reg-allergy" className="block text-xs font-semibold text-ink-primary">
                      Derman ýa-da iýmit allergiýalary
                    </label>
                    <input
                      id="reg-allergy"
                      value={form.allergies}
                      onChange={(e) => setForm((f) => ({ ...f, allergies: e.target.value }))}
                      placeholder="Meselem: Penisillin, Aspirin (ýok bolsa boş)"
                      className="mt-1 w-full rounded-2xl border border-slate-900/14 bg-surface px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="reg-chronic" className="block text-xs font-semibold text-ink-primary">
                      Dowamly keseller
                    </label>
                    <input
                      id="reg-chronic"
                      value={form.chronicDiseases}
                      onChange={(e) => setForm((f) => ({ ...f, chronicDiseases: e.target.value }))}
                      placeholder="Meselem: Gipertoniýa, Diabet"
                      className="mt-1 w-full rounded-2xl border border-slate-900/14 bg-surface px-3.5 py-2.5 text-sm"
                    />
                  </div>
                </div>

                {/* Alada Emergency Enrollment Toggle */}
                <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-alada-red/25 bg-alada-red-soft/65 p-4">
                  <input
                    type="checkbox"
                    checked={form.isRegisteredInAladaEmergency}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        isRegisteredInAladaEmergency: e.target.checked,
                      }))
                    }
                    className="mt-0.5 size-4 accent-alada-red"
                  />
                  <div>
                    <span className="flex items-center gap-1.5 font-display text-sm font-bold text-ink-primary">
                      <CheckVerifiedIcon size={16} tone="vital" />
                      Alada Tiz Kömek ulgamynda hasaba durmak
                    </span>
                    <p className="mt-0.5 text-xs text-ink-secondary">
                      SOS çagyryşynda lukmançylyk kartaňyz, gan toparyňyz we allergiýa duýduryşyňyz
                      tiz kömek dispetçerine derrew görkezilýär.
                    </p>
                  </div>
                </label>
              </div>
            ) : null}

            {error ? (
              <p role="alert" className="rounded-xl bg-alada-red-soft px-3.5 py-2.5 text-xs font-semibold text-alada-red-dark">
                {error}
              </p>
            ) : null}

            {/* Step Navigation Footer */}
            <div className="flex items-center justify-between gap-3 border-t border-slate-900/8 pt-4">
              {step > 1 ? (
                <button
                  type="button"
                  onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-900/14 bg-surface px-5 py-2.5 text-xs font-bold text-ink-primary hover:bg-slate-50"
                >
                  <ChevronArrowIcon size={15} direction="left" />
                  <span>Yza</span>
                </button>
              ) : (
                <Link to="/auth/login" className="text-xs font-bold text-alada-blue hover:underline">
                  Hasabym bar — Ulgama gir
                </Link>
              )}

              {step < 3 ? (
                <button
                  key={`next-step-${step}`}
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    advanceStep();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-alada-blue px-6 py-2.5 font-display text-xs font-bold text-white shadow-xs transition hover:bg-alada-blue-dark"
                >
                  <span>Indiki ädim</span>
                  <ChevronArrowIcon size={15} className="brightness-200 invert" />
                </button>
              ) : (
                <button
                  key="submit-registration"
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-full bg-gradient-emergency px-7 py-3 font-display text-xs font-bold tracking-wide text-white uppercase shadow-[var(--shadow-sos)] transition disabled:opacity-60"
                >
                  <span>{submitting ? 'Ýazylýar...' : 'Hasaba dur we Portala geç'}</span>
                </button>
              )}
            </div>
          </form>
        </BentoCard>
      </main>
    </div>
  );
}

// ============================================================================
// 3. Staff CRM Portal Login (`/crm/login`) — Dispetçer & Lukman ONLY
// ============================================================================
export function StaffCrmLoginPage() {
  const { login, isLoading } = useAuth();
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState('dispetcer1@alada.tm');
  const [password, setPassword] = useState('Alada2026!');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const session = await login({ identifier, password });
      navigate(getHomeRouteForRole(session.user.role));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Işgär girişi amala aşmady');
    }
  };

  const staffDemos = [
    { label: 'Dispetçer (Aşgabat)', email: 'dispetcer1@alada.tm' },
    { label: 'Dispetçer (Arkadag)', email: 'dispetcer2@alada.tm' },
    { label: 'Kardiolog Lukman', email: 'kardiolog@alada.tm' },
    { label: 'Oftalmolog (Mary)', email: 'oftalmolog@alada.tm' },
    { label: 'Aptekaçy (Dermanhana)', email: 'apteka@alada.tm' },
  ];

  return (
    <main className="flex min-h-dvh items-center justify-center bg-transparent px-4 py-12 text-white">
      <h1 className="sr-only">ALADA Dispetçer we Lukman CRM Girişi</h1>
      <BentoCard
        variant="command"
        padding="lg"
        className="alada-glass-neon w-full max-w-md"
        icon={<DoctorStethoscopeIcon size={24} tone="medical" />}
        eyebrow="ALADA Işgärler Portaly"
        title="Dispetçer, Lukman we Aptekaçy CRM"
        subtitle="Nobatçy tiz kömek dispetçerleri, lukmanlar we dermanhana aptekaçylary üçin dolandyryş ulgamy."
      >
        <div className="mb-4 space-y-1.5">
          <p className="text-[11px] font-semibold text-slate-400">Hünärmen synag hasaplary:</p>
          <div className="flex flex-wrap gap-1.5">
            {staffDemos.map((s) => (
              <button
                key={s.email}
                type="button"
                onClick={() => {
                  setIdentifier(s.email);
                  setPassword('Alada2026!');
                }}
                className="rounded-full border border-white/12 bg-white/6 px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition hover:border-sky-400/60 hover:bg-sky-400/15"
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="crm-id" className="block text-xs font-semibold text-slate-300">
              Hünärmen E-poçtasy
            </label>
            <input
              id="crm-id"
              type="text"
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              className="mt-1.5 w-full rounded-2xl border border-white/15 bg-white/6 px-4 py-2.5 text-sm text-white focus:border-sky-400 focus-visible:ring-2 focus-visible:ring-sky-400/60"
            />
          </div>

          <div>
            <label htmlFor="crm-pw" className="block text-xs font-semibold text-slate-300">
              Açar söz
            </label>
            <input
              id="crm-pw"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1.5 w-full rounded-2xl border border-white/15 bg-white/6 px-4 py-2.5 text-sm text-white focus:border-sky-400 focus-visible:ring-2 focus-visible:ring-sky-400/60"
            />
          </div>

          {error ? (
            <p role="alert" className="rounded-xl bg-rose-500/20 px-3 py-2 text-xs text-rose-200">
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={isLoading}
            className="w-full rounded-full bg-gradient-medical py-3 font-display text-xs font-bold tracking-wide text-white uppercase shadow-md transition disabled:opacity-60"
          >
            {isLoading ? 'Barlanylýar...' : 'CRM Paneline gir'}
          </button>
        </form>

        <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-4 text-xs text-slate-400">
          <Link to="/auth/login" className="hover:text-white">
            Raýat girişi
          </Link>
          <Link to="/" className="hover:text-white">
            Baş sahypa
          </Link>
        </div>
      </BentoCard>
    </main>
  );
}
