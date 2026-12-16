import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from 'react-leaflet';
import {
  BLOOD_TYPE_LABELS,
  BRIGADE_SPECIALIZATION_LABELS,
  EmergencyPriority,
  EmergencyStatus,
  REGION_LABELS,
  Region,
  SocketEvents,
  VISION_LEVEL_LABELS,
  type BloodType,
  type BrigadeSpecialization,
  type BrigadeStatus,
  type VisionLevel,
} from '@alada/shared';
import {
  AladaLogoIcon,
  AmbulanceBeaconIcon,
  CheckVerifiedIcon,
  EcgTelemetryIcon,
  HospitalBuildingIcon,
  PhoneCallIcon,
  ShiftCalendarIcon,
  SosBeaconIcon,
  SoundWaveBellIcon,
  WardElderlyIcon,
} from '../../components/icons/AladaIcons';
import {
  BloodDonorMapExplorer,
  type BloodDonorRichItem,
} from '../../components/blood/BloodDonorMapExplorer';
import { BentoCard } from '../../components/ui/BentoCard';
import {
  BrigadeStatusPill,
  EmergencyStatusPill,
  StatusPill,
} from '../../components/ui/StatusPill';
import { useAuth } from '../../context/AuthContext';
import { useSocket, useSocketEvent } from '../../context/SocketContext';
import { apiClient } from '../../lib/api-client';
import { REGION_CENTERS_WEB } from '../../lib/regions';
import {
  calculateDispatchRoute,
  interpolatePolylinePoint,
  type DispatchRouteResult,
} from '../../utils/routing';

interface DispatcherCall {
  id: string;
  profileId: string;
  patientName: string;
  triggeredBy: string;
  status: EmergencyStatus;
  priority: EmergencyPriority;
  region: Region;
  location: { lat: number; lng: number } | null;
  symptoms: string | null;
  latestBp: string | null;
  latestHr: number | null;
  dispatcherCalledPatient: boolean;
  assignedBrigadeId: string | null;
  assignedBrigadeCode: string | null;
  targetHospitalId: string | null;
  createdAt: string;
  patient: {
    id: string;
    firstName: string;
    lastName: string;
    age: number;
    bloodType: BloodType;
    address: string | null;
    visionLevel: VisionLevel;
    hasDisability: boolean;
    allergies: string | null;
    chronicDiseases: string | null;
    phone: string | null;
    guardians: Array<{ guardianUserId: string; relation: string; phone: string; name: string }>;
  };
  assignedBrigade: {
    id: string;
    code: string;
    specialization: BrigadeSpecialization;
    currentLat: number | null;
    currentLng: number | null;
  } | null;
  targetHospital: {
    id: string;
    name: string;
    gpsLat: number;
    gpsLng: number;
  } | null;
}

interface BrigadeItem {
  id: string;
  code: string;
  specialization: BrigadeSpecialization;
  region: Region;
  currentLat: number | null;
  currentLng: number | null;
  status: BrigadeStatus;
  facility: { id: string; name: string; gpsLat: number; gpsLng: number };
}

interface MonitoredWard {
  profileId: string;
  firstName: string;
  lastName: string;
  age: number;
  bloodType: BloodType;
  region: Region;
  gpsLat: number;
  gpsLng: number;
  isElderlyPriority: boolean;
  watchDeviceId: string | null;
  guardianPhone: string | null;
  latestTelemetry: {
    systolicBp: number | null;
    diastolicBp: number | null;
    heartRate: number | null;
    isAnomaly: boolean;
  } | null;
}

interface RecommendationCandidate {
  brigadeId: string;
  code: string;
  specialization: BrigadeSpecialization;
  specializationLabelTk: string;
  region: Region;
  distanceKm: number;
  etaMinutes: number;
  score: number;
  reasonsTk: string[];
  location: { lat: number; lng: number };
}

interface ShiftItem {
  id: string;
  shiftDate: string;
  shiftStart: string;
  shiftEnd: string;
  roleLabel: string;
  region: Region;
  brigade: { id: string; code: string; specialization: BrigadeSpecialization; status: BrigadeStatus } | null;
  staffUser: { id: string; phone: string; email: string | null; role: string; specialization: string | null };
}

const PRIORITY_RANK: Record<EmergencyPriority, number> = {
  CRITICAL: 0,
  HIGH: 1,
  NORMAL: 2,
};

const PRIORITY_BADGE_TK: Record<EmergencyPriority, { label: string; tone: 'emergency' | 'amber' | 'medical' }> = {
  CRITICAL: { label: 'KRITIK', tone: 'emergency' },
  HIGH: { label: 'GYSSAGLY', tone: 'amber' },
  NORMAL: { label: 'ADATY', tone: 'medical' },
};

function playAlertChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.setValueAtTime(1174, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.36);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.38);
  } catch {
    // Ignore autoplay restriction if user has not interacted yet
  }
}

function FocusMap({ center, zoom = 13 }: { center: { lat: number; lng: number }; zoom?: number }) {
  const map = useMap();
  useEffect(() => {
    map.flyTo([center.lat, center.lng], zoom, { duration: 1.05 });
  }, [center.lat, center.lng, zoom, map]);
  return null;
}

type TileLayerStyle = 'positron' | 'osm' | 'dark';

const TILE_LAYERS: Record<TileLayerStyle, { labelTk: string; url: string; attribution: string }> = {
  positron: {
    labelTk: 'Positron (Ýagty)',
    url: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',
    attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
  },
  osm: {
    labelTk: 'OpenStreetMap',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
  },
  dark: {
    labelTk: 'Gijeki',
    url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
    attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
  },
};

function createSosDivIcon(): L.DivIcon {
  return L.divIcon({
    className: 'bg-transparent border-0',
    iconSize: [44, 44],
    iconAnchor: [22, 22],
    html: `
      <div style="position:relative;width:44px;height:44px;display:flex;align-items:center;justify-content:center;">
        <span class="alada-sos-pulse-ring" style="position:absolute;inset:2px;border-radius:9999px;background:rgba(225,29,72,0.42);"></span>
        <div style="position:relative;width:34px;height:34px;border-radius:9999px;background:#E11D48;border:2.5px solid #FFFFFF;box-shadow:0 6px 18px rgba(225,29,72,0.45);display:flex;align-items:center;justify-content:center;">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
            <path d="M12 4v16M4 12h16" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round"/>
          </svg>
        </div>
      </div>
    `,
  });
}

function createBrigadePillIcon(code: string, status: BrigadeStatus): L.DivIcon {
  const bg =
    status === 'AVAILABLE' ? '#059669' : status === 'BUSY' ? '#004AAD' : '#475569';
  const ring =
    status === 'AVAILABLE'
      ? 'rgba(5,150,105,0.28)'
      : status === 'BUSY'
        ? 'rgba(0,74,173,0.34)'
        : 'rgba(71,85,105,0.28)';
  return L.divIcon({
    className: 'alada-brigade-marker bg-transparent border-0',
    iconSize: [74, 30],
    iconAnchor: [37, 15],
    html: `
      <div style="display:inline-flex;align-items:center;gap:5px;padding:4px 10px;border-radius:9999px;background:${bg};color:#FFFFFF;border:2px solid #FFFFFF;box-shadow:0 4px 14px ${ring};font-family:system-ui,-apple-system,sans-serif;font-size:11px;font-weight:800;letter-spacing:0.3px;white-space:nowrap;">
        <span style="width:7px;height:7px;border-radius:9999px;background:#FFFFFF;display:inline-block;"></span>
        <span>${code}</span>
      </div>
    `,
  });
}

function createElderlyWardIcon(isAnomaly: boolean): L.DivIcon {
  const bg = isAnomaly ? '#E11D48' : '#0284C7';
  return L.divIcon({
    className: 'bg-transparent border-0',
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    html: `
      <div style="width:32px;height:32px;border-radius:9999px;background:${bg};border:2px solid #FFFFFF;box-shadow:0 4px 12px rgba(2,132,199,0.38);display:flex;align-items:center;justify-content:center;">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="8.5" r="3.2" fill="#FFFFFF"/>
          <path d="M6.5 18.5c1-3 3-4.5 5.5-4.5s4.5 1.5 5.5 4.5" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"/>
        </svg>
      </div>
    `,
  });
}

export function DispatcherCrmPage() {
  const { user, logout } = useAuth();
  const { connected } = useSocket();

  const [tab, setTab] = useState<'operations' | 'donors' | 'shifts'>('operations');
  const [bloodDonors, setBloodDonors] = useState<BloodDonorRichItem[]>([]);
  const [donorBloodFilter, setDonorBloodFilter] = useState<string>('');
  const [regionFilter, setRegionFilter] = useState<string>('');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  // Map Layer Toggles & Open-Source Tile/Routing Controls
  const [showSosLayer, setShowSosLayer] = useState(true);
  const [showBrigadesLayer, setShowBrigadesLayer] = useState(true);
  const [showElderlyLayer, setShowElderlyLayer] = useState(true);
  const [tileStyle, setTileStyle] = useState<TileLayerStyle>('positron');
  const [forceOfflineRoute, setForceOfflineRoute] = useState(false);
  const [flyTarget, setFlyTarget] = useState<{ lat: number; lng: number; zoom: number } | null>(
    null,
  );

  const [calls, setCalls] = useState<DispatcherCall[]>([]);
  const [brigades, setBrigades] = useState<BrigadeItem[]>([]);
  const [monitoredWards, setMonitoredWards] = useState<MonitoredWard[]>([]);
  const [shifts, setShifts] = useState<ShiftItem[]>([]);
  const [selectedCallId, setSelectedCallId] = useState<string | null>(null);
  const [recommendations, setRecommendations] = useState<RecommendationCandidate[]>([]);
  const [recLoading, setRecLoading] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [liveRoute, setLiveRoute] = useState<DispatchRouteResult | null>(null);
  const [liveBrigadeTelemetry, setLiveBrigadeTelemetry] = useState<{
    code: string;
    progressPercent: number;
    remainingEtaMin: number;
  } | null>(null);

  const loadAll = useCallback(() => {
    const query = regionFilter ? { region: regionFilter } : undefined;
    setLoadError(null);
    Promise.all([
      apiClient
        .get<{ calls: DispatcherCall[] }>('/crm/dispatcher/alerts', query)
        .then((res) => {
          const sorted = [...res.calls].sort(
            (a, b) =>
              PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] ||
              new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
          );
          setCalls(sorted);
          setSelectedCallId((prev) =>
            prev && sorted.some((c) => c.id === prev) ? prev : (sorted[0]?.id ?? null),
          );
        }),
      apiClient
        .get<{ brigades: BrigadeItem[] }>('/crm/dispatcher/brigades', query)
        .then((res) => setBrigades(res.brigades)),
      apiClient
        .get<{ monitoredPeople: MonitoredWard[] }>('/crm/dispatcher/map-wards', query)
        .then((res) => setMonitoredWards(res.monitoredPeople)),
      apiClient
        .get<{ shifts: ShiftItem[] }>('/crm/dispatcher/shifts', query)
        .then((res) => setShifts(res.shifts)),
      apiClient
        .get<{ donors: BloodDonorRichItem[] }>('/crm/dispatcher/blood-donors', query)
        .then((res) => setBloodDonors(res.donors)),
    ]).catch(() => {
      setLoadError('Dispetçer maglumatlaryny ýükläp bolmady. Serwer baglanyşygyny barlaň.');
    });
  }, [regionFilter]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Real-time Socket.IO subscriptions
  useSocketEvent(SocketEvents.SOS_NEW_ALERT, (alert) => {
    if (soundEnabledRef.current) playAlertChime();
    setBannerMessage(`TÄZE SOS DUÝDURYŞY: ${alert.patientName} (${REGION_LABELS[alert.region]})`);
    if (alert.location?.lat != null && alert.location?.lng != null) {
      setFlyTarget({ lat: alert.location.lat, lng: alert.location.lng, zoom: 14 });
    }
    setSelectedCallId(alert.id);
    loadAll();
  });

  useSocketEvent(SocketEvents.SOS_STATUS_UPDATED, () => {
    loadAll();
  });

  useSocketEvent(SocketEvents.BRIGADE_LOCATION_UPDATE, (update) => {
    const snapped =
      update.progressPercent !== undefined && liveRoute?.polyline?.length
        ? interpolatePolylinePoint(liveRoute.polyline, update.progressPercent)
        : null;
    const nextLat = snapped ? snapped[0] : update.location.lat;
    const nextLng = snapped ? snapped[1] : update.location.lng;

    setBrigades((prev) =>
      prev.map((b) =>
        b.id === update.brigadeId
          ? { ...b, currentLat: nextLat, currentLng: nextLng, status: update.status }
          : b,
      ),
    );
    if (update.progressPercent !== undefined) {
      setLiveBrigadeTelemetry({
        code: update.code,
        progressPercent: update.progressPercent,
        remainingEtaMin: update.remainingEtaMin ?? 0,
      });
    }
  });

  useSocketEvent(SocketEvents.SHIFT_UPDATED, () => {
    loadAll();
  });

  const selectedCall = useMemo(
    () => calls.find((c) => c.id === selectedCallId) ?? null,
    [calls, selectedCallId],
  );

  // Clear stale recommendations when switching call
  useEffect(() => {
    setRecommendations([]);
  }, [selectedCallId]);

  const handleMarkCalled = async (callId: string) => {
    setActionBusy(true);
    try {
      await apiClient.patch(`/crm/dispatcher/calls/${callId}/called`);
      setBannerMessage('Hassa/Hossar bilen telefon arkaly habarlaşyldy diýip bellik edildi.');
      loadAll();
    } finally {
      setActionBusy(false);
    }
  };

  const handleSmartMatch = async (callId: string) => {
    setRecLoading(true);
    try {
      const res = await apiClient.get<{ candidates: RecommendationCandidate[] }>(
        `/emergency/recommend/${callId}`,
      );
      setRecommendations(res.candidates);
    } finally {
      setRecLoading(false);
    }
  };

  const handleAssignBrigade = async (callId: string, brigadeId: string) => {
    setActionBusy(true);
    try {
      const res = await apiClient.patch<{
        route?: {
          source: 'OSRM_LIVE' | 'OFFLINE_FALLBACK';
          distanceKm: number;
          etaMinutes: number;
          polyline: Array<{ lat: number; lng: number }>;
        } | null;
      }>(`/crm/dispatcher/calls/${callId}/assign`, {
        brigadeId,
        status: EmergencyStatus.EN_ROUTE,
        demoSpeed: '5x',
      });
      if (res.route && res.route.polyline.length >= 2) {
        setLiveRoute({
          source: res.route.source === 'OSRM_LIVE' ? 'OSRM_LIVE' : 'OFFLINE_HAVERSINE',
          distanceKm: res.route.distanceKm,
          etaMinutes: res.route.etaMinutes,
          polyline: res.route.polyline.map((p) => [p.lat, p.lng]),
        });
      }
      setBannerMessage('Brigada ugradyldy! Real köçe marşruty boýunça hereket başlady.');
      setRecommendations([]);
      loadAll();
    } finally {
      setActionBusy(false);
    }
  };

  const handleUpdateCallStatus = async (callId: string, status: EmergencyStatus) => {
    setActionBusy(true);
    try {
      await apiClient.patch(`/crm/dispatcher/calls/${callId}/status`, { status });
      loadAll();
    } finally {
      setActionBusy(false);
    }
  };

  const handleStepBrigadeTowardCall = async (call: DispatcherCall) => {
    if (!call.assignedBrigade || !call.location) return;
    const curLat = call.assignedBrigade.currentLat ?? call.location.lat;
    const curLng = call.assignedBrigade.currentLng ?? call.location.lng;
    const nextLat = Math.round((curLat + (call.location.lat - curLat) * 0.45) * 10000) / 10000;
    const nextLng = Math.round((curLng + (call.location.lng - curLng) * 0.45) * 10000) / 10000;
    await apiClient.patch(`/crm/dispatcher/brigades/${call.assignedBrigade.id}/location`, {
      currentLat: nextLat,
      currentLng: nextLng,
    });
    loadAll();
  };

  const mapCenter = useMemo(() => {
    if (selectedCall?.location) return selectedCall.location;
    if (regionFilter && regionFilter in REGION_CENTERS_WEB) {
      return REGION_CENTERS_WEB[regionFilter as Region];
    }
    return REGION_CENTERS_WEB.ASHGABAT;
  }, [selectedCall, regionFilter]);

  const sosIcon = useMemo(() => createSosDivIcon(), []);
  const wardIconNormal = useMemo(() => createElderlyWardIcon(false), []);
  const wardIconAnomaly = useMemo(() => createElderlyWardIcon(true), []);

  // Fetch real OSRM road polyline via /src/utils/routing.ts (3s timeout + offline Haversine fallback)
  useEffect(() => {
    if (!selectedCall?.location) {
      setLiveRoute(null);
      return;
    }

    let fromPoint: { lat: number; lng: number } | null = null;
    if (
      selectedCall.assignedBrigade?.currentLat != null &&
      selectedCall.assignedBrigade?.currentLng != null
    ) {
      fromPoint = {
        lat: selectedCall.assignedBrigade.currentLat,
        lng: selectedCall.assignedBrigade.currentLng,
      };
    } else if (recommendations[0]) {
      fromPoint = recommendations[0].location;
    } else {
      const nearestInRegion = brigades.find(
        (b) => b.region === selectedCall.region && b.currentLat != null && b.currentLng != null,
      );
      if (nearestInRegion?.currentLat != null && nearestInRegion?.currentLng != null) {
        fromPoint = { lat: nearestInRegion.currentLat, lng: nearestInRegion.currentLng };
      }
    }

    if (!fromPoint) return;

    let active = true;
    void calculateDispatchRoute(fromPoint, selectedCall.location, {
      forceOffline: forceOfflineRoute,
    }).then((route) => {
      if (!active) return;
      setLiveRoute(route);
    });

    return () => {
      active = false;
    };
  }, [
    selectedCall?.id,
    selectedCall?.location?.lat,
    selectedCall?.location?.lng,
    selectedCall?.assignedBrigade?.id,
    recommendations,
    brigades.length,
    forceOfflineRoute,
  ]);

  const routePositions: Array<[number, number]> = useMemo(() => {
    if (liveRoute && liveRoute.polyline.length >= 2) {
      return liveRoute.polyline;
    }
    if (!selectedCall?.location) return [];
    const pts: Array<[number, number]> = [];
    const topRec = recommendations[0];
    if (
      selectedCall.assignedBrigade?.currentLat != null &&
      selectedCall.assignedBrigade?.currentLng != null
    ) {
      pts.push([selectedCall.assignedBrigade.currentLat, selectedCall.assignedBrigade.currentLng]);
    } else if (topRec) {
      pts.push([topRec.location.lat, topRec.location.lng]);
    }
    pts.push([selectedCall.location.lat, selectedCall.location.lng]);
    return pts;
  }, [liveRoute, selectedCall, recommendations]);

  return (
    <div className="min-h-dvh bg-transparent text-ink-primary">
      {/* Command Center Header (iPhone 18 Liquid Glass) */}
      <header className="alada-liquid-header sticky top-0 z-30">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <AladaLogoIcon size={36} className="bg-transparent" />
            <div className="bg-transparent">
              <h1 className="font-display text-base font-extrabold tracking-tight text-ink-primary">
                ALADA Dispetçer Merkezi
              </h1>
              <p className="text-[11px] text-ink-muted">
                {user?.email ?? user?.phone} · {user ? REGION_LABELS[user.region] : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <StatusPill tone={connected ? 'vital' : 'amber'} pulse={connected}>
              {connected ? 'Socket.IO Janly' : 'Birikdirilýär...'}
            </StatusPill>

            <select
              aria-label="Sebit boýunça süzgüç"
              value={regionFilter}
              onChange={(e) => setRegionFilter(e.target.value)}
              className="rounded-full border border-white/15 bg-white/6 px-3.5 py-1.5 text-xs font-semibold text-white"
            >
              <option value="" className="text-slate-900">
                Ähli 7 sebit
              </option>
              {(Object.values(Region) as Region[]).map((r) => (
                <option key={r} value={r} className="text-slate-900">
                  {REGION_LABELS[r]}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setSoundEnabled((s) => !s)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition ${
                soundEnabled
                  ? 'border-sky-400/40 bg-sky-400/15 text-sky-200'
                  : 'border-white/15 bg-white/5 text-slate-400'
              }`}
            >
              <SoundWaveBellIcon size={16} tone="medical" />
              <span>{soundEnabled ? 'Ses: Açyk' : 'Ses: Ýapyk'}</span>
            </button>

            <div className="inline-flex flex-wrap rounded-full border border-white/15 bg-white/5 p-0.5">
              <button
                type="button"
                onClick={() => setTab('operations')}
                className={`rounded-full px-3.5 py-1.5 text-xs font-bold ${
                  tab === 'operations' ? 'bg-alada-blue text-white' : 'text-slate-300'
                }`}
              >
                SOS we GPS Karta
              </button>
              <button
                type="button"
                onClick={() => {
                  if (selectedCall?.patient?.bloodType) {
                    setDonorBloodFilter(selectedCall.patient.bloodType);
                  }
                  setTab('donors');
                }}
                className={`rounded-full px-3.5 py-1.5 text-xs font-bold ${
                  tab === 'donors' ? 'bg-rose-600 text-white' : 'text-slate-300'
                }`}
              >
                Gan Donorlary ({bloodDonors.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('shifts')}
                className={`rounded-full px-3.5 py-1.5 text-xs font-bold ${
                  tab === 'shifts' ? 'bg-alada-blue text-white' : 'text-slate-300'
                }`}
              >
                Nobatçylyk grafigi
              </button>
            </div>

            <button
              type="button"
              onClick={logout}
              className="rounded-full border border-white/15 bg-white/6 px-3.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-rose-500/20"
            >
              Çyk
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] space-y-5 px-4 py-5 sm:px-6">
        {loadError ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-500/40 bg-rose-500/15 px-4 py-2.5 text-xs font-bold text-ink-primary"
          >
            <span>{loadError}</span>
            <button
              type="button"
              onClick={loadAll}
              className="rounded-full bg-gradient-medical px-4 py-1.5 text-xs font-bold text-white"
            >
              Gaýtadan synan
            </button>
          </div>
        ) : null}

        {bannerMessage ? (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-rose-500/40 bg-rose-500/15 px-4 py-2.5 text-xs font-bold text-rose-100">
            <span className="flex items-center gap-2">
              <SosBeaconIcon size={18} animated />
              {bannerMessage}
            </span>
            <button
              type="button"
              onClick={() => setBannerMessage(null)}
              className="text-rose-200 underline"
            >
              Ýap
            </button>
          </div>
        ) : null}

        {tab === 'operations' ? (
          <div className="grid gap-5 xl:grid-cols-12">
            {/* LEFT COLUMN (4 cols): Live Incoming Alerts Queue + Call-Center Action Card */}
            <div className="space-y-4 xl:col-span-5">
              <BentoCard
                variant="command"
                padding="sm"
                eyebrow={`Işjeň nobat (${calls.length})`}
                title="Gelýän SOS we Gan Basyşy Duýduryşlary"
                icon={<SosBeaconIcon size={20} animated />}
              >
                <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                  {calls.length === 0 ? (
                    <p className="py-6 text-center text-xs text-slate-400">
                      Häzirki wagtda işjeň gyssagly çagyryş ýok.
                    </p>
                  ) : (
                    calls.map((c) => {
                      const pBadge = PRIORITY_BADGE_TK[c.priority];
                      const active = c.id === selectedCallId;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setSelectedCallId(c.id)}
                          className={`w-full rounded-2xl border p-3 text-left transition ${
                            active
                              ? 'border-rose-400 bg-rose-500/18'
                              : 'border-white/10 bg-white/4 hover:border-white/25'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-display text-xs font-extrabold text-white">
                              {c.patientName} ({c.patient.age}ý)
                            </span>
                            <div className="flex items-center gap-1.5">
                              <StatusPill
                                tone={pBadge.tone}
                                pulse={c.priority === EmergencyPriority.CRITICAL}
                              >
                                {pBadge.label}
                              </StatusPill>
                              <EmergencyStatusPill status={c.status} />
                            </div>
                          </div>
                          <p className="mt-1 line-clamp-1 text-[11px] text-slate-300">
                            {c.symptoms ?? 'Gyssagly SOS çagyryşy'}
                          </p>
                          <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
                            <span>{REGION_LABELS[c.region]}</span>
                            <span className="tabular-vitals font-bold text-rose-300">
                              {c.latestBp ? `${c.latestBp} mmHg` : ''}{' '}
                              {c.latestHr ? `· ${c.latestHr} bpm` : ''}
                            </span>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </BentoCard>

              {/* Call-Center Action Card for Selected Alert */}
              {selectedCall ? (
                <BentoCard
                  variant="command"
                  padding="md"
                  eyebrow={`Çagyryş #${selectedCall.id.slice(-6)} · ${selectedCall.triggeredBy}`}
                  title={`${selectedCall.patient.firstName} ${selectedCall.patient.lastName}`}
                  subtitle={`${REGION_LABELS[selectedCall.region]} · ${selectedCall.patient.address ?? 'GPS nokady'}`}
                  icon={<EcgTelemetryIcon size={22} tone="emergency" animated />}
                  headerAction={
                    <span className="tabular-vitals rounded-full bg-rose-500/20 px-3 py-1 text-xs font-extrabold text-rose-200">
                      {BLOOD_TYPE_LABELS[selectedCall.patient.bloodType]}
                    </span>
                  }
                >
                  <div className="space-y-3.5 text-xs">
                    {/* Clinical Highlights */}
                    <div className="grid grid-cols-2 gap-2 rounded-2xl border border-white/10 bg-white/5 p-3">
                      <div>
                        <span className="text-[10px] text-slate-400">Soňky BP / HR</span>
                        <p className="tabular-vitals font-bold text-rose-300">
                          {selectedCall.latestBp ?? '—'} mmHg · {selectedCall.latestHr ?? '—'} bpm
                        </p>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400">Görüş / Maýyplyk</span>
                        <p className="font-bold text-white">
                          {VISION_LEVEL_LABELS[selectedCall.patient.visionLevel]}{' '}
                          {selectedCall.patient.hasDisability ? '· Maýyplyk bar' : ''}
                        </p>
                      </div>
                      <div className="col-span-2">
                        <span className="text-[10px] text-amber-300">Allergiýalar we keseller:</span>
                        <p className="font-semibold text-amber-100">
                          {selectedCall.patient.allergies ?? 'Allergiýa ýok'} ·{' '}
                          {selectedCall.patient.chronicDiseases ?? 'Dowamly kesel bellenmedik'}
                        </p>
                      </div>
                      <div className="col-span-2">
                        <span className="text-[10px] text-slate-400">Telefon / Hossar:</span>
                        <p className="tabular-vitals font-semibold text-sky-200">
                          Näsag: {selectedCall.patient.phone ?? '—'}
                          {selectedCall.patient.guardians[0]
                            ? ` · ${selectedCall.patient.guardians[0].relation}: ${selectedCall.patient.guardians[0].phone}`
                            : ''}
                        </p>
                      </div>
                    </div>

                    {/* Step 1: Prominent "Hassa/Hossara jaň edildi" Button */}
                    <button
                      type="button"
                      disabled={actionBusy || selectedCall.dispatcherCalledPatient}
                      onClick={() => void handleMarkCalled(selectedCall.id)}
                      className={`flex w-full items-center justify-center gap-2 rounded-2xl py-2.5 font-display text-xs font-extrabold transition ${
                        selectedCall.dispatcherCalledPatient
                          ? 'border border-emerald-400/40 bg-emerald-500/20 text-emerald-200'
                          : 'bg-alada-emerald text-white hover:bg-alada-emerald-dark'
                      }`}
                    >
                      {selectedCall.dispatcherCalledPatient ? (
                        <CheckVerifiedIcon size={17} tone="vital" />
                      ) : (
                        <PhoneCallIcon size={17} className="brightness-200" />
                      )}
                      <span>
                        {selectedCall.dispatcherCalledPatient
                          ? 'Hassa/Hossara jaň edildi ✓'
                          : 'Hassa/Hossara jaň edildi'}
                      </span>
                    </button>

                    {/* Step 2: Smart Brigade Matching or Active Dispatch Progression */}
                    {selectedCall.status === EmergencyStatus.PENDING ||
                    selectedCall.status === EmergencyStatus.COUNTDOWN ? (
                      <div className="space-y-2.5">
                        <button
                          type="button"
                          disabled={recLoading}
                          onClick={() => void handleSmartMatch(selectedCall.id)}
                          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-medical py-2.5 font-display text-xs font-extrabold text-white shadow-sm"
                        >
                          <AmbulanceBeaconIcon size={17} className="brightness-200" />
                          <span>
                            {recLoading
                              ? 'Hasaplanylýar...'
                              : 'Akylly Brigada Saýlaýjy (Haversine)'}
                          </span>
                        </button>

                        {recommendations.length > 0 ? (
                          <div className="space-y-2">
                            {recommendations.slice(0, 3).map((rec, i) => (
                              <div
                                key={rec.brigadeId}
                                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-sky-400/30 bg-sky-500/12 p-3"
                              >
                                <div>
                                  <p className="font-display text-xs font-extrabold text-white">
                                    #{i + 1} Brigada {rec.code} · {rec.specializationLabelTk}
                                  </p>
                                  <p className="tabular-vitals text-[11px] text-sky-200">
                                    {rec.distanceKm} km (~{rec.etaMinutes} min) · Bal: {rec.score}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  disabled={actionBusy}
                                  onClick={() =>
                                    void handleAssignBrigade(selectedCall.id, rec.brigadeId)
                                  }
                                  className="rounded-full bg-gradient-emergency px-4 py-1.5 text-[11px] font-extrabold text-white uppercase shadow-xs"
                                >
                                  Brigadany ugrat
                                </button>
                              </div>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    ) : (
                      <div className="space-y-2 rounded-2xl border border-sky-400/25 bg-sky-500/10 p-3">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-sky-200">
                            Brigada {selectedCall.assignedBrigadeCode ?? '—'}
                          </span>
                          <EmergencyStatusPill status={selectedCall.status} />
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {selectedCall.status === EmergencyStatus.DISPATCHED ? (
                            <button
                              type="button"
                              disabled={actionBusy}
                              onClick={() =>
                                void handleUpdateCallStatus(
                                  selectedCall.id,
                                  EmergencyStatus.EN_ROUTE,
                                )
                              }
                              className="flex-1 rounded-xl bg-alada-blue py-2 text-[11px] font-bold text-white"
                            >
                              Ýola düşdi (EN_ROUTE)
                            </button>
                          ) : null}
                          {selectedCall.status === EmergencyStatus.EN_ROUTE ? (
                            <button
                              type="button"
                              disabled={actionBusy}
                              onClick={() =>
                                void handleUpdateCallStatus(
                                  selectedCall.id,
                                  EmergencyStatus.ARRIVED,
                                )
                              }
                              className="flex-1 rounded-xl bg-alada-amber py-2 text-[11px] font-bold text-white"
                            >
                              Ýetip geldi (ARRIVED)
                            </button>
                          ) : null}
                          {selectedCall.status === EmergencyStatus.ARRIVED ? (
                            <button
                              type="button"
                              disabled={actionBusy}
                              onClick={() =>
                                void handleUpdateCallStatus(
                                  selectedCall.id,
                                  EmergencyStatus.COMPLETED,
                                )
                              }
                              className="flex-1 rounded-xl bg-alada-emerald py-2 text-[11px] font-bold text-white"
                            >
                              Tamamlandy (COMPLETED)
                            </button>
                          ) : null}
                          {selectedCall.assignedBrigade && selectedCall.location ? (
                            <button
                              type="button"
                              onClick={() => void handleStepBrigadeTowardCall(selectedCall)}
                              className="rounded-xl border border-white/20 bg-white/8 px-3 py-2 text-[11px] font-bold text-white"
                            >
                              GPS süýşür
                            </button>
                          ) : null}
                        </div>
                      </div>
                    )}
                  </div>
                </BentoCard>
              ) : null}
            </div>

            {/* RIGHT COLUMN (7 cols): Full Interactive GPS Operations Map with Toggleable Layers */}
            <div className="xl:col-span-7">
              <BentoCard
                variant="command"
                padding="sm"
                className="flex h-full flex-col"
                eyebrow="Hakyky Wagt GPS Operatiw Kartasy"
                title="Işjeň SOS, Brigadalar we Garry-Ýaşuly Gatlaklary"
                icon={<AmbulanceBeaconIcon size={20} tone="medical" />}
              >
                {/* Toggleable Map Layer Chips */}
                <div className="mb-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setShowSosLayer((v) => !v)}
                    className={`rounded-full border px-3 py-1.5 text-[11px] font-bold transition ${
                      showSosLayer
                        ? 'border-rose-400 bg-rose-500/25 text-rose-100'
                        : 'border-white/15 bg-white/5 text-slate-400'
                    }`}
                  >
                    Işjeň SOS we marşrutlar ({calls.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowBrigadesLayer((v) => !v)}
                    className={`rounded-full border px-3 py-1.5 text-[11px] font-bold transition ${
                      showBrigadesLayer
                        ? 'border-sky-400 bg-sky-500/25 text-sky-100'
                        : 'border-white/15 bg-white/5 text-slate-400'
                    }`}
                  >
                    Tiz kömek brigadalary ({brigades.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowElderlyLayer((v) => !v)}
                    className={`rounded-full border px-3 py-1.5 text-[11px] font-bold transition ${
                      showElderlyLayer
                        ? 'border-sky-400 bg-sky-500/25 text-sky-100'
                        : 'border-white/15 bg-white/5 text-slate-400'
                    }`}
                  >
                    Garry-ýaşulular gatlagy ({monitoredWards.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setForceOfflineRoute((v) => !v)}
                    className={`rounded-full border px-3 py-1.5 text-[11px] font-bold transition ${
                      forceOfflineRoute
                        ? 'border-amber-400 bg-amber-500/25 text-amber-100'
                        : 'border-white/15 bg-white/5 text-slate-300'
                    }`}
                  >
                    {forceOfflineRoute ? 'Oflaýn marşrut: Işjeň' : 'OSRM / Oflaýn synag'}
                  </button>
                </div>

                {/* Open-Source Tile Switcher (CartoDB Positron / OSM / Dark) */}
                <div className="mb-3 flex flex-wrap items-center gap-1.5">
                  {(Object.keys(TILE_LAYERS) as TileLayerStyle[]).map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setTileStyle(key)}
                      className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
                        tileStyle === key
                          ? 'border-sky-400 bg-sky-500/25 text-white'
                          : 'border-white/12 bg-white/5 text-slate-400 hover:text-white'
                      }`}
                    >
                      {TILE_LAYERS[key].labelTk}
                    </button>
                  ))}
                </div>

                <div className="relative h-[calc(100vh-140px)] min-h-[480px] w-full overflow-hidden rounded-2xl border border-white/12">
                  {/* Live OSRM Road Route HUD */}
                  {liveRoute ? (
                    <div className="pointer-events-none absolute top-3 right-3 z-[400] flex flex-wrap items-center gap-2 rounded-2xl border border-sky-400/35 bg-[#040a17]/88 px-3.5 py-2 text-xs text-white shadow-xl backdrop-blur-xl">
                      <span className="size-2 animate-pulse rounded-full bg-sky-400" />
                      <span className="font-display font-bold text-sky-300">
                        {liveRoute.source === 'OSRM_LIVE'
                          ? 'OSRM Real Köçe Ugry'
                          : 'Oflaýn Haversine Ugur'}
                      </span>
                      <span className="tabular-vitals font-extrabold">
                        {liveRoute.distanceKm} km · ~{liveBrigadeTelemetry?.remainingEtaMin ?? liveRoute.etaMinutes} min
                      </span>
                      {liveBrigadeTelemetry ? (
                        <span className="tabular-vitals rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                          {liveBrigadeTelemetry.code}: {liveBrigadeTelemetry.progressPercent}%
                        </span>
                      ) : null}
                    </div>
                  ) : null}

                  <MapContainer
                    center={[mapCenter.lat, mapCenter.lng]}
                    zoom={13}
                    scrollWheelZoom
                    className="h-full w-full"
                  >
                    <TileLayer
                      key={tileStyle}
                      attribution={TILE_LAYERS[tileStyle].attribution}
                      url={TILE_LAYERS[tileStyle].url}
                    />
                    <FocusMap
                      center={flyTarget ? { lat: flyTarget.lat, lng: flyTarget.lng } : mapCenter}
                      zoom={flyTarget?.zoom ?? 13}
                    />

                    {/* Layer 1: Live OSRM Road Route Polyline */}
                    {showSosLayer && routePositions.length >= 2 ? (
                      <>
                        <Polyline
                          positions={routePositions}
                          pathOptions={{ color: '#004AAD', weight: 8, opacity: 0.24 }}
                        />
                        <Polyline
                          positions={routePositions}
                          pathOptions={{ color: '#0284C7', weight: 4, opacity: 0.96 }}
                        />
                      </>
                    ) : null}

                    {showSosLayer
                      ? calls
                          .filter((c) => c.location !== null)
                          .map((c) => (
                            <Marker
                              key={`sos-${c.id}`}
                              position={[c.location!.lat, c.location!.lng]}
                              icon={sosIcon}
                              eventHandlers={{
                                click: () => {
                                  setSelectedCallId(c.id);
                                  setFlyTarget({ lat: c.location!.lat, lng: c.location!.lng, zoom: 14 });
                                },
                              }}
                            >
                              <Popup>
                                <strong>SOS: {c.patientName}</strong>
                                <br />
                                {c.latestBp ? `Basyş: ${c.latestBp} mmHg` : ''}{' '}
                                {c.symptoms ? `· ${c.symptoms}` : ''}
                              </Popup>
                            </Marker>
                          ))
                      : null}

                    {/* Layer 2: Pill-Shaped Ambulance Brigades (#059669 available, #004AAD busy) */}
                    {showBrigadesLayer
                      ? brigades
                          .filter((b) => b.currentLat != null && b.currentLng != null)
                          .map((b) => (
                            <Marker
                              key={`brig-${b.id}`}
                              position={[b.currentLat!, b.currentLng!]}
                              icon={createBrigadePillIcon(b.code, b.status)}
                            >
                              <Popup>
                                <strong>Brigada {b.code}</strong> (
                                {BRIGADE_SPECIALIZATION_LABELS[b.specialization]})
                                <br />
                                {b.facility.name} ·{' '}
                                {b.status === 'AVAILABLE'
                                  ? 'Boş (Taýýar)'
                                  : b.status === 'BUSY'
                                    ? 'Ýolda / Meşgul'
                                    : 'Oflaýn'}
                              </Popup>
                            </Marker>
                          ))
                      : null}

                    {/* Layer 3: Consented Elderly & Wards Priority Layer (#0284C7) */}
                    {showElderlyLayer
                      ? monitoredWards.map((w) => (
                          <Marker
                            key={`ward-${w.profileId}`}
                            position={[w.gpsLat, w.gpsLng]}
                            icon={w.latestTelemetry?.isAnomaly ? wardIconAnomaly : wardIconNormal}
                          >
                            <Popup>
                              <div className="space-y-1 text-xs">
                                <p className="font-bold text-slate-900">
                                  {w.firstName} {w.lastName} ({w.age} ýaş)
                                </p>
                                <p className="text-slate-600">
                                  Gan topary: <strong>{BLOOD_TYPE_LABELS[w.bloodType]}</strong> ·{' '}
                                  {REGION_LABELS[w.region]}
                                </p>
                                <p className="text-slate-700">
                                  {w.latestTelemetry?.systolicBp
                                    ? `Soňky basyş: ${w.latestTelemetry.systolicBp}/${w.latestTelemetry.diastolicBp} mmHg · ${w.latestTelemetry.heartRate ?? '--'} BPM`
                                    : 'Telemetriýa garaşylýar'}
                                </p>
                                {w.guardianPhone ? (
                                  <p>
                                    <a
                                      href={`tel:${w.guardianPhone.replace(/\s+/g, '')}`}
                                      className="font-bold text-sky-700 underline"
                                    >
                                      Hossara jaň: {w.guardianPhone}
                                    </a>
                                  </p>
                                ) : null}
                              </div>
                            </Popup>
                          </Marker>
                        ))
                      : null}
                  </MapContainer>
                </div>
              </BentoCard>
            </div>
          </div>
        ) : tab === 'shifts' ? (
          /* TAB 2: Brigade Duty Schedule ("Nobatçylyk grafigi") */
          <BentoCard
            variant="command"
            padding="lg"
            eyebrow="Hakyky Wagt Nobatçylyk Tertibi"
            title="Nobatçylyk grafigi — Brigadalar we Işgärler"
            subtitle="Sebitler boýunça işjeň smenler (Admin panelinden täzelenende awtomatik sinhronlanýar)."
            icon={<ShiftCalendarIcon size={24} tone="medical" />}
          >
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {shifts.map((s) => (
                <div
                  key={s.id}
                  className="rounded-2xl border border-white/12 bg-white/5 p-4 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm font-bold text-white">
                      {s.brigade ? `Brigada ${s.brigade.code}` : 'Onlaýn / Merkez'}
                    </span>
                    {s.brigade ? (
                      <BrigadeStatusPill status={s.brigade.status} />
                    ) : (
                      <StatusPill tone="medical">{REGION_LABELS[s.region]}</StatusPill>
                    )}
                  </div>
                  <p className="mt-1.5 font-semibold text-sky-200">{s.roleLabel}</p>
                  <p className="mt-1 text-slate-300">
                    Işgär: {s.staffUser.email ?? s.staffUser.phone} (
                    {s.staffUser.specialization ?? s.staffUser.role})
                  </p>
                  <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-2 text-[11px] text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <HospitalBuildingIcon size={14} tone="medical" />
                      {REGION_LABELS[s.region]}
                    </span>
                    <span className="tabular-vitals font-bold text-white">
                      {new Date(s.shiftStart).toLocaleTimeString('tk-TM', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}{' '}
                      –{' '}
                      {new Date(s.shiftEnd).toLocaleTimeString('tk-TM', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </BentoCard>
        ) : tab === 'donors' ? (
          <BentoCard
            variant="command"
            padding="lg"
            eyebrow="Gyssagly Gan Üpjünçiligi · Rim Sifri Boýunça Süzgüç"
            title={
              selectedCall?.patient
                ? `Gan Donorlary — Hassa: ${selectedCall.patient.firstName} ${selectedCall.patient.lastName} (${BLOOD_TYPE_LABELS[selectedCall.patient.bloodType]})`
                : 'Gyssagly Gan Donorlary (Kartada we Göni Jaň)'
            }
            subtitle="Gan toparyny saýlaň, kartadan iň ýakyn donora jaň ediň ýa-da üstüne basyp saglyk kartyny görüň."
          >
            <BloodDonorMapExplorer
              donors={bloodDonors}
              selectedBlood={donorBloodFilter}
              onSelectBlood={setDonorBloodFilter}
              darkSurface
            />
          </BentoCard>
        ) : null}
      </main>
    </div>
  );
}
