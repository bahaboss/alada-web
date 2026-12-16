import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import L from 'leaflet';
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import { EmergencyTrigger } from '@alada/shared';
import {
  AiPharmacyIcon,
  AmbulanceBeaconIcon,
  CheckVerifiedIcon,
  ConsultationChatIcon,
  DisclaimerAlertIcon,
  EcgTelemetryIcon,
  HospitalBuildingIcon,
  MedicationPillIcon,
  SosBeaconIcon,
  buildLeafletMarkerMarkup,
} from '../../components/icons/AladaIcons';
import {
  BODY_ZONES,
  BodyPainMap,
  type BodyPartId,
  type BodyZoneMeta,
} from '../../components/pharmacy/BodyPainMap';
import {
  PharmacyDockWorkspace,
  type CitizenPharmacyOrder,
  type DockPharmacyItem,
} from '../../components/pharmacy/PharmacyDockWorkspace';
import { BentoCard } from '../../components/ui/BentoCard';
import { Dock, type DockItemData } from '../../components/ui/Dock';
import { GlassModal } from '../../components/ui/GlassModal';
import { MedicalDisclaimerBanner } from '../../components/ui/MedicalDisclaimerBanner';
import { StatusPill } from '../../components/ui/StatusPill';
import { useAuth } from '../../context/AuthContext';
import { useUiPreferences } from '../../context/UiPreferencesContext';
import { apiClient } from '../../lib/api-client';

interface DetailedMedicineInfo {
  nameTk: string;
  genericName: string;
  categoryTk: string;
  dosageAndRecipeTk: string;
  whoCanUseTk: string;
  whoCannotUseTk: string;
  overdoseWarningTk: string;
  compositionTk: string;
  requiresPrescription: boolean;
  stockKeywords: string[];
}

interface PharmacyFacilityItem {
  id: string;
  name: string;
  regionLabelTk: string;
  address: string;
  phone: string | null;
  is24x7: boolean;
  workingHours: string;
  gpsLat: number;
  gpsLng: number;
  distanceKm: number;
  availableMedicines: string[];
}

interface PharmacyAiResponse {
  triage: {
    severity: 'CRITICAL_SOS' | 'MODERATE' | 'LOW';
    recommendImmediateSos: boolean;
    categoryTk: string;
    firstAidSteps: string[];
    otcGuidance: string[];
    patientSafetyAlertsTk: string[];
  };
  medicineAgent?: {
    aiMode: 'LIVE_LLM_AGENT' | 'CLINICAL_KNOWLEDGE_BASE';
    providerUsed: string;
    bodyPartLabelTk: string;
    clinicalSummaryTk: string;
    recommendedMedicines: DetailedMedicineInfo[];
    followUpQuestionsTk: string[];
  };
  referenceLocation: {
    lat: number;
    lng: number;
    region: string;
    regionLabelTk: string;
  };
  nearestPharmacies24x7: PharmacyFacilityItem[];
  nearestHospitals: Array<{
    id: string;
    name: string;
    regionLabelTk: string;
    address: string;
    phone: string | null;
    is24x7: boolean;
    gpsLat: number;
    gpsLng: number;
    distanceKm: number;
    departments: string[];
  }>;
  disclaimer: string;
}

function FlyToPoint({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();
  useEffect(() => {
    const id = window.setTimeout(() => {
      map.invalidateSize();
      map.flyTo([lat, lng], 12, { duration: 0.8 });
    }, 100);
    return () => window.clearTimeout(id);
  }, [lat, lng, map]);
  return null;
}

export function PharmacyAiPage() {
  const { profile, user, isAuthenticated } = useAuth();
  const [bodyPart, setBodyPart] = useState<BodyPartId>('HEAD');
  const [symptoms, setSymptoms] = useState<string>(BODY_ZONES[0].sampleSymptomsTk);
  const [selectedProfileId, setSelectedProfileId] = useState<string>(profile?.id ?? '');
  const [wardOptions, setWardOptions] = useState<
    Array<{ profileId: string; labelTk: string }>
  >([]);

  // Short guided symptom questionnaire
  const [painLevel, setPainLevel] = useState<number>(5);
  const [durationTk, setDurationTk] = useState<string>('Şu gün başlady');
  const [hasFever, setHasFever] = useState<boolean>(false);
  const [ageGroup, setAgeGroup] = useState<'CHILD' | 'ADULT' | 'ELDERLY'>('ADULT');
  const [isPregnant, setIsPregnant] = useState<boolean>(false);
  const [allergiesNote, setAllergiesNote] = useState<string>(profile?.allergies ?? '');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PharmacyAiResponse | null>(null);
  const [sosSentMessage, setSosSentMessage] = useState<string | null>(null);

  // Online Pharmacy Order & Full-Frame Map Modal state
  const [fullMapOpen, setFullMapOpen] = useState(false);
  const [orderPharmacy, setOrderPharmacy] = useState<PharmacyFacilityItem | null>(null);
  const [orderMedicine, setOrderMedicine] = useState<string>('');
  const [orderQty, setOrderQty] = useState<number>(1);
  const [orderName, setOrderName] = useState<string>(
    profile ? `${profile.firstName} ${profile.lastName}` : '',
  );
  const [orderPhone, setOrderPhone] = useState<string>(user?.phone ?? '+99365');
  const [orderAddress, setOrderAddress] = useState<string>('');
  const [orderNotes, setOrderNotes] = useState<string>('');
  const [orderSubmitting, setOrderSubmitting] = useState(false);
  const [orderConfirmation, setOrderConfirmation] = useState<string | null>(null);

  // Registration-required prompt modal (for guests clicking Order or Pharmacist Chat)
  const [authPromptReason, setAuthPromptReason] = useState<string | null>(null);

  // React Bits <Dock /> navigation & pharmacy catalog/orders state
  const { theme } = useUiPreferences();
  const [activeDockTab, setActiveDockTab] = useState<
    'body' | 'chat' | 'medicines' | 'first_aid' | 'orders'
  >('body');
  const [allPharmacies, setAllPharmacies] = useState<DockPharmacyItem[]>([]);
  const [myOrders, setMyOrders] = useState<CitizenPharmacyOrder[]>([]);
  const [selectedChatFacilityId, setSelectedChatFacilityId] = useState<string>('');

  const loadMyOrders = useCallback(() => {
    if (!isAuthenticated) {
      setMyOrders([]);
      return;
    }
    apiClient
      .get<{ orders: CitizenPharmacyOrder[] }>('/pharmacy-ai/orders/mine')
      .then((res) => setMyOrders(res.orders))
      .catch(() => {});
  }, [isAuthenticated]);

  useEffect(() => {
    apiClient
      .get<{ pharmacies: DockPharmacyItem[] }>('/pharmacy-ai/pharmacies')
      .then((res) => {
        setAllPharmacies(res.pharmacies);
        if (res.pharmacies[0]) {
          setSelectedChatFacilityId((prev) => prev || res.pharmacies[0].id);
        }
      })
      .catch(() => {});
    loadMyOrders();
  }, [loadMyOrders]);

  useEffect(() => {
    if (profile?.id && !selectedProfileId) {
      setSelectedProfileId(profile.id);
    }
    apiClient
      .get<{
        wards: Array<{
          relation: string;
          wardProfile: { id: string; firstName: string; lastName: string; age: number };
        }>;
      }>('/citizen/wards')
      .then((res) => {
        setWardOptions(
          res.wards.map((w) => ({
            profileId: w.wardProfile.id,
            labelTk: `${w.wardProfile.firstName} ${w.wardProfile.lastName} (${w.relation}, ${w.wardProfile.age}ý)`,
          })),
        );
      })
      .catch(() => {});
  }, [profile?.id, selectedProfileId]);

  const pharmacyPin = useMemo(
    () =>
      L.divIcon({
        html: buildLeafletMarkerMarkup('pharmacy'),
        className: 'bg-transparent border-0',
        iconSize: [36, 36],
        iconAnchor: [18, 18],
      }),
    [],
  );

  const hospitalPin = useMemo(
    () =>
      L.divIcon({
        html: buildLeafletMarkerMarkup('hospital'),
        className: 'bg-transparent border-0',
        iconSize: [36, 36],
        iconAnchor: [18, 18],
      }),
    [],
  );

  const handleSelectBodyZone = (zone: BodyZoneMeta) => {
    setBodyPart(zone.id);
    setSymptoms(zone.sampleSymptomsTk);
  };

  const runAnalysis = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!symptoms.trim()) return;
    setLoading(true);
    setError(null);
    setSosSentMessage(null);
    try {
      const data = await apiClient.post<PharmacyAiResponse>('/pharmacy-ai/analyze', {
        symptoms: symptoms.trim(),
        bodyPart,
        questionnaire: {
          painLevel,
          durationTk,
          hasFever,
          ageGroup,
          isPregnant,
          allergies: allergiesNote.trim() || undefined,
        },
        profileId: selectedProfileId || undefined,
      });
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Seljerme wagtynda ýalňyşlyk ýüze çykdy');
    } finally {
      setLoading(false);
    }
  };

  const handleEmergencySosFromAi = async () => {
    const res = await apiClient.post<{ call: { id: string } }>('/emergency/trigger', {
      profileId: selectedProfileId || undefined,
      triggeredBy: EmergencyTrigger.WEB_SOS,
      immediate: true,
      symptoms: `AI Dermanhana gyssagly ugrukdyrma (${bodyPart}): ${symptoms}`,
    });
    setSosSentMessage(`Gyssagly SOS çagyryşy (#${res.call.id.slice(-6)}) dispetçere iberildi!`);
  };

  const openOrderModal = (pharmacy: PharmacyFacilityItem, prefillMed?: string) => {
    if (!isAuthenticated) {
      setAuthPromptReason(
        `"${pharmacy.name}" dermanhanasyndan onlaýn zakaz bermek üçin ulgama giriň ýa-da registrasiýadan geçiň.`,
      );
      return;
    }
    setOrderPharmacy(pharmacy);
    setOrderMedicine(
      prefillMed ??
        result?.medicineAgent?.recommendedMedicines[0]?.nameTk ??
        pharmacy.availableMedicines[0] ??
        'Parasetamol 500 mg',
    );
    setOrderQty(1);
    setOrderConfirmation(null);
  };

  const openPharmacistChat = (pharmacy: PharmacyFacilityItem) => {
    if (!isAuthenticated) {
      setAuthPromptReason(
        `"${pharmacy.name}" aptekaçysy bilen göni çat etmek üçin ulgama giriň ýa-da registrasiýadan geçiň.`,
      );
      return;
    }
    setSelectedChatFacilityId(pharmacy.id);
    setActiveDockTab('chat');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const submitOnlineOrder = async (e: FormEvent) => {
    e.preventDefault();
    if (!orderPharmacy) return;
    setOrderSubmitting(true);
    setOrderConfirmation(null);
    try {
      const res = await apiClient.post<{ order: { orderCode: string } }>('/pharmacy-ai/orders', {
        facilityId: orderPharmacy.id,
        customerName: orderName.trim(),
        customerPhone: orderPhone.trim(),
        deliveryAddress: orderAddress.trim(),
        medicineName: orderMedicine.trim(),
        quantity: orderQty,
        notes: orderNotes.trim() || undefined,
      });
      setOrderConfirmation(
        `Zakazyňyz kabul edildi! Kod: ${res.order.orderCode}. ${orderPharmacy.name} size tiz habarlaşar.`,
      );
      setOrderNotes('');
      loadMyOrders();
    } catch (err) {
      setOrderConfirmation(
        err instanceof Error ? `Ýalňyşlyk: ${err.message}` : 'Zakaz iberilmedi',
      );
    } finally {
      setOrderSubmitting(false);
    }
  };

  const severityBadge =
    result?.triage.severity === 'CRITICAL_SOS'
      ? { tone: 'emergency' as const, label: 'Örän howply — Derrew SOS çagyryň' }
      : result?.triage.severity === 'MODERATE'
        ? { tone: 'amber' as const, label: 'Orta dereje — Üns we lukman maslahaty' }
        : { tone: 'vital' as const, label: 'Ýeňil dereje — Ilkinji kömek we AI derman seljermesi' };

  const handleQuickOrderFromDock = (medicineName: string, preferred?: DockPharmacyItem) => {
    const target = preferred ?? allPharmacies[0];
    if (!target) return;
    openOrderModal(
      {
        ...target,
        gpsLat: 37.9601,
        gpsLng: 58.3261,
        distanceKm: 1.2,
      },
      medicineName || undefined,
    );
  };

  const pendingOrdersCount = myOrders.filter(
    (o) => o.status === 'PENDING' || o.status === 'CONFIRMED' || o.status === 'DELIVERING',
  ).length;

  const dockItems: DockItemData[] = useMemo(
    () => [
      {
        icon: <EcgTelemetryIcon size={22} tone="medical" />,
        label: 'Beden kartasy',
        active: activeDockTab === 'body',
        onClick: () => setActiveDockTab('body'),
      },
      {
        icon: <ConsultationChatIcon size={22} tone="vital" />,
        label: 'AI Çat & Apteka',
        active: activeDockTab === 'chat',
        onClick: () => setActiveDockTab('chat'),
      },
      {
        icon: <MedicationPillIcon size={22} tone="medical" />,
        label: 'Taýýar dermanlar',
        active: activeDockTab === 'medicines',
        onClick: () => setActiveDockTab('medicines'),
      },
      {
        icon: <SosBeaconIcon size={22} tone="emergency" />,
        label: 'Ilkinji kömek serişdeleri',
        active: activeDockTab === 'first_aid',
        onClick: () => setActiveDockTab('first_aid'),
      },
      { separator: true },
      {
        icon: <CheckVerifiedIcon size={22} tone="vital" />,
        label: 'Sargytlarym',
        active: activeDockTab === 'orders',
        badge: pendingOrdersCount > 0 ? pendingOrdersCount : undefined,
        onClick: () => setActiveDockTab('orders'),
      },
    ],
    [activeDockTab, pendingOrdersCount],
  );

  return (
    <div className="space-y-6 pb-28">
      {/* Mandatory Persistent Clinical Safety Disclaimer */}
      <MedicalDisclaimerBanner />

      {activeDockTab !== 'body' ? (
        <PharmacyDockWorkspace
          activeTab={activeDockTab}
          pharmacies={allPharmacies}
          orders={myOrders}
          isAuthenticated={isAuthenticated}
          onRefreshOrders={loadMyOrders}
          onQuickOrder={handleQuickOrderFromDock}
          onRequireAuth={(reason) => setAuthPromptReason(reason)}
          onOpenChatForFacility={(facilityId) => {
            setSelectedChatFacilityId(facilityId);
            setActiveDockTab('chat');
          }}
          selectedChatFacilityId={selectedChatFacilityId}
          onSelectChatFacilityId={setSelectedChatFacilityId}
        />
      ) : (
      <>
      {/* Interactive Body Map + Short Symptom Questionnaire */}
      <BentoCard
        padding="lg"
        eyebrow="AI API Agent · Agyry Kartasy · Takyk Derman Düzümi · Onlaýn Zakaz"
        title="AI Dermanhana: Agyry Ýerini Görkeziň we Takyk Derman Gözläň"
        subtitle="Adamyň beden kartasyndan agyrýan ýeri saýlaň, gysga soraglara jogap beriň — AI Agent dermanyň reseptini, düzümini, kimlere bolýandygyny we peredozirowka howpuny doly görkezer."
        icon={<AiPharmacyIcon size={24} tone="vital" />}
      >
        <form onSubmit={runAnalysis} className="space-y-5">
          <div className="grid gap-5 lg:grid-cols-12">
            {/* Left: Interactive Human Body Pain Map */}
            <div className="lg:col-span-6">
              <BodyPainMap selected={bodyPart} onSelect={handleSelectBodyZone} />
            </div>

            {/* Right: Short Guided Questionnaire */}
            <div className="space-y-3.5 rounded-3xl border border-slate-900/10 bg-canvas p-4 lg:col-span-6">
              <p className="text-[11px] font-bold uppercase tracking-wider text-alada-blue">
                Gysga Simptom Soragnamasy
              </p>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="ai-profile-sel" className="block text-xs font-bold text-ink-primary">
                    Kim üçin barlanylýar?
                  </label>
                  <select
                    id="ai-profile-sel"
                    value={selectedProfileId}
                    onChange={(e) => setSelectedProfileId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-900/14 bg-surface px-3 py-2 text-xs font-semibold"
                  >
                    {profile ? (
                      <option value={profile.id}>
                        Özüm — {profile.firstName} {profile.lastName} ({profile.age}ý)
                      </option>
                    ) : (
                      <option value="">Myhman / Şahsy barlag</option>
                    )}
                    {wardOptions.map((w) => (
                      <option key={w.profileId} value={w.profileId}>
                        Hossarym — {w.labelTk}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="ai-duration" className="block text-xs font-bold text-ink-primary">
                    Näçe wagt bäri dowam edýär?
                  </label>
                  <select
                    id="ai-duration"
                    value={durationTk}
                    onChange={(e) => setDurationTk(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-900/14 bg-surface px-3 py-2 text-xs font-semibold"
                  >
                    <option value="Şu gün başlady">Şu gün başlady</option>
                    <option value="2–3 gün bäri">2–3 gün bäri</option>
                    <option value="4–7 gün bäri">4–7 gün bäri</option>
                    <option value="1 hepdeden köp">1 hepdeden köp</option>
                  </select>
                </div>
              </div>

              {/* Pain level slider 1-10 */}
              <div>
                <div className="flex items-center justify-between text-xs font-bold text-ink-primary">
                  <span>Agyry güýji (1 – 10)</span>
                  <span className="tabular-vitals rounded-full bg-alada-red/10 px-2.5 py-0.5 text-alada-red">
                    {painLevel} / 10
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={10}
                  value={painLevel}
                  onChange={(e) => setPainLevel(Number(e.target.value))}
                  className="mt-1.5 w-full accent-alada-red"
                />
              </div>

              {/* Age group & boolean toggles */}
              <div className="grid gap-2 sm:grid-cols-3">
                {(
                  [
                    { id: 'CHILD', label: 'Çaga (<12ý)' },
                    { id: 'ADULT', label: 'Uly adam' },
                    { id: 'ELDERLY', label: 'Ýaşuly (65+)' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setAgeGroup(item.id)}
                    className={`rounded-xl border px-2.5 py-2 text-xs font-bold transition ${
                      ageGroup === item.id
                        ? 'border-alada-blue bg-alada-blue text-white'
                        : 'border-slate-900/10 bg-surface text-ink-secondary'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap gap-3 text-xs font-semibold text-ink-primary">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-900/10 bg-surface px-3 py-2">
                  <input
                    type="checkbox"
                    checked={hasFever}
                    onChange={(e) => setHasFever(e.target.checked)}
                    className="accent-alada-red"
                  />
                  <span>Gyzgyn bar (37.5°C+)</span>
                </label>

                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-900/10 bg-surface px-3 py-2">
                  <input
                    type="checkbox"
                    checked={isPregnant}
                    onChange={(e) => setIsPregnant(e.target.checked)}
                    className="accent-alada-red"
                  />
                  <span>Göwrelilik / Emizdirmek</span>
                </label>
              </div>

              <div>
                <label htmlFor="ai-allergies" className="block text-xs font-bold text-ink-primary">
                  Allergiýa ýa-da dowamly kesel (bar bolsa)
                </label>
                <input
                  id="ai-allergies"
                  type="text"
                  value={allergiesNote}
                  onChange={(e) => setAllergiesNote(e.target.value)}
                  placeholder="Meselem: Penisillin, aspirin, aşgazan ýarasy..."
                  className="mt-1 w-full rounded-xl border border-slate-900/14 bg-surface px-3 py-2 text-xs text-ink-primary"
                />
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="ai-symptoms-input" className="block text-xs font-bold text-ink-primary">
              Alamatlary we goşmaça maglumaty ýazyň
            </label>
            <textarea
              id="ai-symptoms-input"
              rows={2}
              required
              value={symptoms}
              onChange={(e) => setSymptoms(e.target.value)}
              placeholder="Meselem: Kelläm agyrýar, bokurdagym gyjyndyrýar, gyzgynym bar..."
              className="mt-1.5 w-full rounded-2xl border border-slate-900/14 bg-surface p-3.5 text-sm text-ink-primary focus:border-alada-blue focus:outline-none"
            />
          </div>

          {error ? (
            <p role="alert" className="rounded-xl bg-alada-red-soft px-3.5 py-2 text-xs text-alada-red-dark">
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-full bg-gradient-medical px-6 py-3 font-display text-xs font-bold tracking-wide text-white uppercase shadow-sm transition hover:brightness-105 disabled:opacity-60"
          >
            <AiPharmacyIcon size={18} className="brightness-200" />
            <span>{loading ? 'AI Agent gözleýär...' : 'AI Agent bilen Derman Gözle we Dermanhana Tap'}</span>
          </button>
        </form>
      </BentoCard>

      {/* Results: Triage + Full AI Medicine Cards + Map + Call & Online Order */}
      {result ? (
        <div className="space-y-6">
          {/* Triage Summary Card */}
          <BentoCard
            variant={result.triage.recommendImmediateSos ? 'emergency' : 'default'}
            padding="lg"
            headerAction={
              <StatusPill
                tone={severityBadge.tone}
                pulse={result.triage.recommendImmediateSos}
              >
                {severityBadge.label}
              </StatusPill>
            }
            eyebrow={result.medicineAgent?.bodyPartLabelTk ?? 'AI Ilkinji Kömek Netijesi'}
            title={result.triage.categoryTk}
            subtitle={result.medicineAgent?.clinicalSummaryTk}
            icon={
              <DisclaimerAlertIcon
                size={22}
                tone={severityBadge.tone === 'vital' ? 'vital' : severityBadge.tone}
              />
            }
          >
            {result.triage.recommendImmediateSos ? (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-alada-red/30 bg-alada-red-soft p-4">
                <p className="text-xs font-bold text-alada-red-dark">
                  Bu alamatlar jana howply bolup biler — derrew tiz kömek brigadasyny çagyryň!
                </p>
                <button
                  type="button"
                  onClick={() => void handleEmergencySosFromAi()}
                  className="inline-flex items-center gap-2 rounded-full bg-gradient-emergency px-5 py-2.5 text-xs font-extrabold text-white uppercase shadow-[var(--shadow-sos)]"
                >
                  <SosBeaconIcon size={17} className="brightness-200" animated />
                  <span>Derrew SOS Iber</span>
                </button>
              </div>
            ) : null}

            {sosSentMessage ? (
              <p className="mb-4 rounded-xl bg-alada-emerald-soft px-3.5 py-2 text-xs font-bold text-alada-emerald-dark">
                {sosSentMessage}
              </p>
            ) : null}

            {result.triage.patientSafetyAlertsTk.length > 0 ? (
              <div className="mb-4 space-y-1.5 rounded-2xl border border-alada-amber/35 bg-alada-amber-soft p-3.5">
                {result.triage.patientSafetyAlertsTk.map((alert) => (
                  <p key={alert} className="text-xs font-semibold text-alada-amber-dark">
                    • {alert}
                  </p>
                ))}
              </div>
            ) : null}

            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-2xl border border-slate-900/8 bg-canvas p-4">
                <h4 className="font-display text-xs font-bold text-ink-primary uppercase">
                  Ilkinji kömek ädimleri
                </h4>
                <ul className="mt-2.5 space-y-2 text-xs leading-relaxed text-ink-secondary">
                  {result.triage.firstAidSteps.map((step) => (
                    <li key={step} className="flex items-start gap-2">
                      <CheckVerifiedIcon size={15} tone="vital" className="mt-0.5 shrink-0" />
                      <span>{step}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {result.medicineAgent?.followUpQuestionsTk?.length ? (
                <div className="rounded-2xl border border-slate-900/8 bg-canvas p-4">
                  <h4 className="font-display text-xs font-bold text-ink-primary uppercase">
                    Lukman üçin takyklaýjy soraglar
                  </h4>
                  <ul className="mt-2.5 space-y-2 text-xs leading-relaxed text-ink-secondary">
                    {result.medicineAgent.followUpQuestionsTk.map((q) => (
                      <li key={q} className="flex items-start gap-2">
                        <AiPharmacyIcon size={15} tone="medical" className="mt-0.5 shrink-0" />
                        <span>{q}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          </BentoCard>

          {/* FULL AI MEDICINE INTELLIGENCE CARDS */}
          {result.medicineAgent?.recommendedMedicines?.length ? (
            <BentoCard
              padding="lg"
              eyebrow={`AI Agent Çeşmesi: ${result.medicineAgent.providerUsed}`}
              title="Maslahat Berilýän Dermanlar: Resepti, Düzümi, Garşy Görkezmeler we Peredozirowka"
              icon={<AiPharmacyIcon size={22} tone="medical" />}
              headerAction={
                <StatusPill
                  tone={result.medicineAgent.aiMode === 'LIVE_LLM_AGENT' ? 'vital' : 'medical'}
                >
                  {result.medicineAgent.aiMode === 'LIVE_LLM_AGENT'
                    ? 'Live AI API Agent'
                    : 'Kliniki Farmakopeýa'}
                </StatusPill>
              }
            >
              <div className="space-y-4">
                {result.medicineAgent.recommendedMedicines.map((med) => (
                  <div
                    key={med.nameTk}
                    className="rounded-3xl border border-slate-900/10 bg-canvas p-4 sm:p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-900/8 pb-3">
                      <div>
                        <h4 className="font-display text-base font-extrabold text-ink-primary">
                          {med.nameTk}
                        </h4>
                        <p className="text-xs font-semibold text-alada-blue">
                          {med.genericName} · {med.categoryTk}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusPill tone={med.requiresPrescription ? 'emergency' : 'vital'}>
                          {med.requiresPrescription ? 'Reseptli / Lukman gözegçiligi' : 'Reseptsiz (OTC)'}
                        </StatusPill>
                        {result.nearestPharmacies24x7[0] ? (
                          <button
                            type="button"
                            onClick={() => openOrderModal(result.nearestPharmacies24x7[0], med.nameTk)}
                            className="rounded-full bg-alada-emerald px-3.5 py-1.5 text-[11px] font-bold text-white transition hover:brightness-105"
                          >
                            Onlaýn zakaz et
                          </button>
                        ) : null}
                      </div>
                    </div>

                    <div className="mt-3.5 grid gap-3 md:grid-cols-2">
                      <div className="rounded-2xl border border-alada-blue/25 bg-alada-blue-soft p-3.5 text-xs">
                        <p className="font-display font-extrabold text-alada-blue-dark uppercase">
                          1. Takyk Resepti we Kabul Ediş Düzgüni
                        </p>
                        <p className="mt-1.5 leading-relaxed text-ink-primary">
                          {med.dosageAndRecipeTk}
                        </p>
                      </div>

                      <div className="rounded-2xl border border-alada-emerald/25 bg-alada-emerald-soft p-3.5 text-xs">
                        <p className="font-display font-extrabold text-alada-emerald-dark uppercase">
                          2. Kimlere Ulanmak Bolýar
                        </p>
                        <p className="mt-1.5 leading-relaxed text-ink-primary">{med.whoCanUseTk}</p>
                      </div>

                      <div className="rounded-2xl border border-alada-amber/30 bg-alada-amber-soft p-3.5 text-xs">
                        <p className="font-display font-extrabold text-alada-amber-dark uppercase">
                          3. Garşy Görkezmeler (Kimlere Bolmaýar)
                        </p>
                        <p className="mt-1.5 leading-relaxed text-ink-primary">{med.whoCannotUseTk}</p>
                      </div>

                      <div className="rounded-2xl border border-alada-red/30 bg-alada-red-soft p-3.5 text-xs">
                        <p className="font-display font-extrabold text-alada-red-dark uppercase">
                          4. Peredozirowka (Artykmaç Doza Howpy)
                        </p>
                        <p className="mt-1.5 leading-relaxed text-ink-primary">
                          {med.overdoseWarningTk}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 rounded-2xl border border-slate-900/8 bg-surface p-3.5 text-xs">
                      <span className="font-display font-extrabold text-ink-primary uppercase">
                        5. Içiniň Doly Düzümi:{' '}
                      </span>
                      <span className="text-ink-secondary">{med.compositionTk}</span>
                    </div>
                  </div>
                ))}
              </div>
            </BentoCard>
          ) : null}

          {/* Interactive Leaflet Map + Nearest Pharmacies (Working Hours, Call, Online Order) */}
          <div className="grid gap-5 lg:grid-cols-12">
            <BentoCard
              className="lg:col-span-6"
              padding="sm"
              eyebrow={result.referenceLocation.regionLabelTk}
              title="Dermanhanalar we Hassahanalar Kartasy"
              icon={<AmbulanceBeaconIcon size={20} tone="medical" />}
              headerAction={
                <button
                  type="button"
                  onClick={() => setFullMapOpen(true)}
                  className="rounded-full border border-sky-400/40 bg-sky-500/15 px-3 py-1.5 text-[11px] font-bold text-sky-300 transition hover:bg-sky-500/25"
                >
                  Doly ramkada aç
                </button>
              }
            >
              <div className="h-[420px] w-full overflow-hidden rounded-2xl border border-slate-500/15">
                <MapContainer
                  center={[result.referenceLocation.lat, result.referenceLocation.lng]}
                  zoom={12}
                  scrollWheelZoom={false}
                  className="h-full w-full"
                >
                  <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                  />
                  <FlyToPoint
                    lat={result.referenceLocation.lat}
                    lng={result.referenceLocation.lng}
                  />

                  {result.nearestPharmacies24x7.map((p) => (
                    <Marker key={p.id} position={[p.gpsLat, p.gpsLng]} icon={pharmacyPin}>
                      <Popup>
                        <strong>{p.name}</strong>
                        <br />
                        Iş wagty: {p.workingHours}
                        <br />
                        {p.distanceKm} km · {p.phone ?? ''}
                      </Popup>
                    </Marker>
                  ))}

                  {result.nearestHospitals.map((h) => (
                    <Marker key={h.id} position={[h.gpsLat, h.gpsLng]} icon={hospitalPin}>
                      <Popup>
                        <strong>{h.name}</strong>
                        <br />
                        {h.distanceKm} km · {h.phone ?? ''}
                      </Popup>
                    </Marker>
                  ))}
                </MapContainer>
              </div>
            </BentoCard>

            <div className="space-y-4 lg:col-span-6">
              <BentoCard
                padding="sm"
                title="Ýakyn Dermanhanalar — Iş Wagty, Jaň we Onlaýn Zakaz"
                icon={<AiPharmacyIcon size={20} tone="vital" />}
              >
                <div className="space-y-3">
                  {result.nearestPharmacies24x7.map((p) => (
                    <div
                      key={p.id}
                      className="rounded-2xl border border-alada-emerald/25 bg-alada-emerald-soft/45 p-3.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-display text-sm font-bold text-ink-primary">
                          {p.name}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className="rounded-full bg-alada-blue-soft px-2.5 py-0.5 text-[10px] font-bold text-alada-blue-dark">
                            {p.workingHours}
                          </span>
                          <span className="tabular-vitals rounded-full bg-surface px-2.5 py-0.5 font-extrabold text-alada-emerald-dark">
                            {p.distanceKm} km
                          </span>
                        </div>
                      </div>
                      <p className="mt-1 text-ink-secondary">
                        {p.address} {p.phone ? `· Tel: ${p.phone}` : ''}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1">
                        {p.availableMedicines.slice(0, 5).map((med) => (
                          <span
                            key={med}
                            className="rounded-full bg-surface px-2 py-0.5 text-[10px] font-semibold text-ink-secondary"
                          >
                            {med}
                          </span>
                        ))}
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {p.phone ? (
                          <a
                            href={`tel:${p.phone.replace(/\s+/g, '')}`}
                            className="inline-flex items-center rounded-full border border-alada-emerald/40 bg-surface px-3.5 py-1.5 text-[11px] font-bold text-alada-emerald-dark hover:bg-alada-emerald/10"
                          >
                            Jaň etmek ({p.phone})
                          </a>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => openOrderModal(p)}
                          className="inline-flex items-center rounded-full bg-alada-blue px-3.5 py-1.5 text-[11px] font-bold text-white hover:brightness-105"
                        >
                          Onlaýn zakaz etmek
                        </button>
                        <button
                          type="button"
                          onClick={() => void openPharmacistChat(p)}
                          className="inline-flex items-center rounded-full border border-alada-blue/35 bg-surface px-3.5 py-1.5 text-[11px] font-bold text-alada-blue hover:bg-alada-blue/10"
                        >
                          Aptekaçydan sora (Çat)
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </BentoCard>

              <BentoCard
                padding="sm"
                title="Iň ýakyn Gyssagly Hassahanalar"
                icon={<HospitalBuildingIcon size={20} tone="medical" />}
              >
                <div className="space-y-2.5">
                  {result.nearestHospitals.map((h) => (
                    <div
                      key={h.id}
                      className="rounded-2xl border border-slate-900/8 bg-canvas p-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display font-bold text-ink-primary">{h.name}</span>
                        <span className="tabular-vitals rounded-full bg-alada-blue-soft px-2.5 py-0.5 font-extrabold text-alada-blue-dark">
                          {h.distanceKm} km
                        </span>
                      </div>
                      <p className="mt-1 text-ink-secondary">
                        {h.address} {h.phone ? `· Tel: ${h.phone}` : ''}
                      </p>
                    </div>
                  ))}
                </div>
              </BentoCard>
            </div>
          </div>
        </div>
      ) : null}
      </>
      )}

      {/* Full-Frame Pharmacy & Hospital Map Modal (92vw x 85dvh) */}
      <GlassModal
        open={fullMapOpen && Boolean(result)}
        onClose={() => setFullMapOpen(false)}
        title="Dermanhanalar we Hassahanalar: Doly Karta"
        subtitle={result?.referenceLocation.regionLabelTk ?? ''}
        maxWidth="full"
        flushBody
      >
        {result ? (
          <div className="h-full w-full overflow-hidden rounded-2xl border border-slate-500/15">
            <MapContainer
              center={[result.referenceLocation.lat, result.referenceLocation.lng]}
              zoom={13}
              scrollWheelZoom
              className="h-full w-full"
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              <FlyToPoint
                lat={result.referenceLocation.lat}
                lng={result.referenceLocation.lng}
              />
              {result.nearestPharmacies24x7.map((p) => (
                <Marker key={`full-p-${p.id}`} position={[p.gpsLat, p.gpsLng]} icon={pharmacyPin}>
                  <Popup>
                    <strong>{p.name}</strong>
                    <br />
                    Iş wagty: {p.workingHours}
                    <br />
                    {p.distanceKm} km · {p.phone ?? ''}
                  </Popup>
                </Marker>
              ))}
              {result.nearestHospitals.map((h) => (
                <Marker key={`full-h-${h.id}`} position={[h.gpsLat, h.gpsLng]} icon={hospitalPin}>
                  <Popup>
                    <strong>{h.name}</strong>
                    <br />
                    {h.distanceKm} km · {h.phone ?? ''}
                  </Popup>
                </Marker>
              ))}
            </MapContainer>
          </div>
        ) : null}
      </GlassModal>

      {/* Online Pharmacy Order Modal */}
      <GlassModal
        open={Boolean(orderPharmacy)}
        onClose={() => setOrderPharmacy(null)}
        title={`Onlaýn Zakaz: ${orderPharmacy?.name ?? ''}`}
        subtitle={`Iş wagty: ${orderPharmacy?.workingHours ?? ''} · Tel: ${orderPharmacy?.phone ?? '—'}`}
      >
        <form onSubmit={submitOnlineOrder} className="space-y-3 text-xs">
          <div>
            <label className="block font-bold text-ink-primary">Dermanyň ady</label>
            <input
              type="text"
              required
              value={orderMedicine}
              onChange={(e) => setOrderMedicine(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-900/15 bg-surface px-3 py-2 text-ink-primary"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block font-bold text-ink-primary">Sany (mukdary)</label>
              <input
                type="number"
                min={1}
                max={20}
                required
                value={orderQty}
                onChange={(e) => setOrderQty(Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-slate-900/15 bg-surface px-3 py-2 text-ink-primary"
              />
            </div>
            <div>
              <label className="block font-bold text-ink-primary">Telefon belgiňiz</label>
              <input
                type="tel"
                required
                value={orderPhone}
                onChange={(e) => setOrderPhone(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-900/15 bg-surface px-3 py-2 text-ink-primary"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-ink-primary">Adyňyz we familiýaňyz</label>
            <input
              type="text"
              required
              value={orderName}
              onChange={(e) => setOrderName(e.target.value)}
              placeholder="Meselem: Aman Amanow"
              className="mt-1 w-full rounded-xl border border-slate-900/15 bg-surface px-3 py-2 text-ink-primary"
            />
          </div>

          <div>
            <label className="block font-bold text-ink-primary">Eltip bermek üçin salgy</label>
            <input
              type="text"
              required
              value={orderAddress}
              onChange={(e) => setOrderAddress(e.target.value)}
              placeholder="Aşgabat, Bitarap Türkmenistan şaýoly..."
              className="mt-1 w-full rounded-xl border border-slate-900/15 bg-surface px-3 py-2 text-ink-primary"
            />
          </div>

          <div>
            <label className="block font-bold text-ink-primary">Goşmaça bellik (islege görä)</label>
            <textarea
              rows={2}
              value={orderNotes}
              onChange={(e) => setOrderNotes(e.target.value)}
              placeholder="Meselem: Gyssagly eltip bermek ýa-da özüm baryp alaryn"
              className="mt-1 w-full rounded-xl border border-slate-900/15 bg-surface px-3 py-2 text-ink-primary"
            />
          </div>

          {orderConfirmation ? (
            <p className="rounded-xl bg-alada-emerald-soft px-3 py-2 font-bold text-alada-emerald-dark">
              {orderConfirmation}
            </p>
          ) : null}

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            {orderPharmacy?.phone ? (
              <a
                href={`tel:${orderPharmacy.phone.replace(/\s+/g, '')}`}
                className="rounded-full border border-alada-emerald/40 px-4 py-2 font-bold text-alada-emerald-dark"
              >
                Göni jaň et
              </a>
            ) : null}
            <button
              type="submit"
              disabled={orderSubmitting}
              className="rounded-full bg-gradient-medical px-5 py-2 font-bold text-white disabled:opacity-60"
            >
              {orderSubmitting ? 'Iberilýär...' : 'Zakazy tassykla'}
            </button>
          </div>
        </form>
      </GlassModal>

      {/* Registration / Login Required Gate Modal */}
      <GlassModal
        open={Boolean(authPromptReason)}
        onClose={() => setAuthPromptReason(null)}
        title="Registrasiýa ýa-da Giriş Talap Edilýär"
        subtitle={authPromptReason ?? ''}
      >
        <div className="flex flex-wrap justify-end gap-2 pt-2 text-xs">
          <Link
            to="/auth/login"
            onClick={() => setAuthPromptReason(null)}
            className="rounded-full border border-alada-blue/35 px-4 py-2 font-bold text-alada-blue"
          >
            Ulgama gir
          </Link>
          <Link
            to="/auth/register"
            onClick={() => setAuthPromptReason(null)}
            className="rounded-full bg-gradient-medical px-5 py-2 font-bold text-white"
          >
            Registrasiýadan geç
          </Link>
        </div>
      </GlassModal>

      {/* Floating React Bits <Dock /> pinned cleanly at bottom of Pharmacy AI */}
      <div className="pointer-events-none fixed inset-x-0 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 flex justify-center px-2">
        <div className="pointer-events-auto relative h-18 w-full max-w-md sm:h-20 sm:max-w-xl">
          <Dock
            items={dockItems}
            position="bottom"
            theme={theme === 'light' ? 'light' : 'dark'}
            baseItemSize={44}
            magnification={64}
            panelHeight={60}
            accentColor="#0284c7"
            badgeColor="#e11d48"
          />
        </div>
      </div>
    </div>
  );
}
