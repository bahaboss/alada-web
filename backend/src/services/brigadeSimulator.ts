import {
  BrigadeStatus,
  EmergencyStatus,
  type GeoPoint,
} from '@alada/shared';
import { prisma } from '../lib/prisma.js';
import {
  emitBrigadeLocationUpdate,
  emitSosStatusUpdated,
} from '../sockets/index.js';
import {
  REGION_CENTERS,
  estimateAmbulanceEtaMinutes,
  haversineDistanceKm,
} from '../utils/geo.js';
import { serializeEmergencyCallPayload } from '../utils/serializers.js';

export type DemoSpeed = '1x' | '5x';

export interface CalculatedRoute {
  source: 'OSRM_LIVE' | 'OFFLINE_FALLBACK';
  from: GeoPoint;
  to: GeoPoint;
  distanceKm: number;
  etaMinutes: number;
  polyline: GeoPoint[];
}

interface ActiveSimulation {
  callId: string;
  brigadeId: string;
  timer: NodeJS.Timeout;
  demoSpeed: DemoSpeed;
}

const activeSimulationsByCall = new Map<string, ActiveSimulation>();
const activeSimulationsByBrigade = new Map<string, ActiveSimulation>();

const OSRM_TIMEOUT_MS = 1800;
const SIMULATION_TICK_MS = 1500;

/**
 * Generates a realistic multi-waypoint interpolated urban road polyline when
 * OSRM is unreachable or slow (instant offline fallback for hackathon demos).
 */
export function buildOfflineInterpolatedPolyline(
  from: GeoPoint,
  to: GeoPoint,
  segments = 16,
): GeoPoint[] {
  const dLat = to.lat - from.lat;
  const dLng = to.lng - from.lng;

  // Gentle orthogonal road-grid deflection so the path looks like real streets
  const perpLat = -dLng * 0.08;
  const perpLng = dLat * 0.08;

  const points: GeoPoint[] = [];
  for (let i = 0; i <= segments; i += 1) {
    const t = i / segments;
    const arch = Math.sin(t * Math.PI);
    const lat = Number((from.lat + dLat * t + perpLat * arch).toFixed(6));
    const lng = Number((from.lng + dLng * t + perpLng * arch).toFixed(6));
    points.push({ lat, lng });
  }
  return points;
}

/**
 * Calculates optimal road polyline + distance + ETA via public OpenStreetMap OSRM API,
 * falling back instantaneously to an interpolated multi-point path + Haversine ETA
 * if internet is slow, blocked, or disconnected.
 */
export async function calculateSmartRoute(params: {
  fromLat: number;
  fromLng: number;
  toLat: number;
  toLng: number;
  forceOffline?: boolean;
}): Promise<CalculatedRoute> {
  const from: GeoPoint = { lat: params.fromLat, lng: params.fromLng };
  const to: GeoPoint = { lat: params.toLat, lng: params.toLng };

  if (!params.forceOffline) {
    try {
      const url = `https://router.project-osrm.org/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`;
      const response = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(OSRM_TIMEOUT_MS),
      });

      if (response.ok) {
        const data = (await response.json()) as {
          code?: string;
          routes?: Array<{
            distance?: number;
            duration?: number;
            geometry?: { coordinates?: Array<[number, number]> };
          }>;
        };

        const best = data.routes?.[0];
        const coords = best?.geometry?.coordinates;
        if (data.code === 'Ok' && best && Array.isArray(coords) && coords.length >= 2) {
          const distanceKm = Math.max(0.2, Math.round(((best.distance ?? 0) / 1000) * 100) / 100);
          const etaMinutes = Math.max(
            2,
            Math.round(((best.duration ?? distanceKm * 80) / 60) * 0.85), // emergency siren factor
          );
          const polyline: GeoPoint[] = coords.map(([lng, lat]) => ({
            lat: Number(lat.toFixed(6)),
            lng: Number(lng.toFixed(6)),
          }));

          return {
            source: 'OSRM_LIVE',
            from,
            to,
            distanceKm,
            etaMinutes,
            polyline,
          };
        }
      }
    } catch {
      // Fall through instantaneously to offline fallback
    }
  }

  const straightKm = haversineDistanceKm(from, to);
  const roadDistanceKm = Math.max(0.3, Math.round(straightKm * 1.22 * 100) / 100);
  const etaMinutes = estimateAmbulanceEtaMinutes(roadDistanceKm);
  const polyline = buildOfflineInterpolatedPolyline(from, to, 16);

  return {
    source: 'OFFLINE_FALLBACK',
    from,
    to,
    distanceKm: roadDistanceKm,
    etaMinutes,
    polyline,
  };
}

/** Samples exact `{ lat, lng }` along a multi-point polyline for progress `t` in `[0, 1]`. */
function samplePolylineAtProgress(polyline: GeoPoint[], progress01: number): GeoPoint {
  if (polyline.length === 0) return { lat: 0, lng: 0 };
  if (polyline.length === 1 || progress01 <= 0) return polyline[0];
  if (progress01 >= 1) return polyline[polyline.length - 1];

  const scaled = progress01 * (polyline.length - 1);
  const idx = Math.floor(scaled);
  const frac = scaled - idx;
  const p0 = polyline[idx];
  const p1 = polyline[Math.min(polyline.length - 1, idx + 1)];

  return {
    lat: Number((p0.lat + (p1.lat - p0.lat) * frac).toFixed(6)),
    lng: Number((p0.lng + (p1.lng - p0.lng) * frac).toFixed(6)),
  };
}

export function stopBrigadeSimulationForCall(callId: string): void {
  const existing = activeSimulationsByCall.get(callId);
  if (!existing) return;
  clearInterval(existing.timer);
  activeSimulationsByCall.delete(callId);
  activeSimulationsByBrigade.delete(existing.brigadeId);
}

export function stopBrigadeSimulationForBrigade(brigadeId: string): void {
  const existing = activeSimulationsByBrigade.get(brigadeId);
  if (!existing) return;
  clearInterval(existing.timer);
  activeSimulationsByBrigade.delete(brigadeId);
  activeSimulationsByCall.delete(existing.callId);
}

export function clearAllBrigadeSimulations(): void {
  for (const sim of activeSimulationsByCall.values()) {
    clearInterval(sim.timer);
  }
  activeSimulationsByCall.clear();
  activeSimulationsByBrigade.clear();
}

/**
 * Launches a smooth server-side GPS simulation loop emitting `brigade:location_update`
 * every 1.5 seconds via Socket.IO to the Dispatcher Map, Patient Mobile/Watch, and Guardian Portal
 * until the ambulance reaches `ARRIVED`.
 *
 * - `demoSpeed = '5x'`: completes full ambulance route smoothly in ~15 seconds (10 ticks x 1.5s).
 * - `demoSpeed = '1x'`: completes route in ~60 seconds (40 ticks x 1.5s).
 */
export async function startBrigadeRouteSimulation(params: {
  callId: string;
  brigadeId: string;
  demoSpeed?: DemoSpeed;
}): Promise<{
  route: CalculatedRoute;
  demoSpeed: DemoSpeed;
  totalTicks: number;
  tickIntervalMs: number;
}> {
  const demoSpeed: DemoSpeed = params.demoSpeed === '5x' ? '5x' : '1x';

  stopBrigadeSimulationForCall(params.callId);
  stopBrigadeSimulationForBrigade(params.brigadeId);

  const [call, brigade] = await Promise.all([
    prisma.emergencyCall.findUnique({
      where: { id: params.callId },
      include: {
        profile: { include: { guardianLinks: true } },
        targetHospital: true,
      },
    }),
    prisma.brigade.findUnique({
      where: { id: params.brigadeId },
      include: { facility: true },
    }),
  ]);

  if (!call || !brigade) {
    throw new Error('Simulation target call or brigade not found');
  }

  const regionFallback = REGION_CENTERS[call.region];
  const fromLat = brigade.currentLat ?? brigade.facility?.gpsLat ?? regionFallback.lat;
  const fromLng = brigade.currentLng ?? brigade.facility?.gpsLng ?? regionFallback.lng;
  const toLat =
    call.gpsLat ??
    call.profile.gpsLat ??
    call.targetHospital?.gpsLat ??
    regionFallback.lat + 0.015;
  const toLng =
    call.gpsLng ??
    call.profile.gpsLng ??
    call.targetHospital?.gpsLng ??
    regionFallback.lng + 0.015;

  const route = await calculateSmartRoute({ fromLat, fromLng, toLat, toLng });

  const totalTicks = demoSpeed === '5x' ? 10 : 40;
  let currentTick = 0;

  const patientUserId = call.profile.userId;
  const guardianUserIds = call.profile.guardianLinks.map((g) => g.guardianUserId);
  const watchDeviceIds = [
    ...(call.profile.watchDeviceId ? [call.profile.watchDeviceId] : []),
    ...call.profile.guardianLinks
      .map((g) => g.watchDeviceId)
      .filter((x): x is string => Boolean(x)),
  ];

  // Emit initial 0% waypoint immediately so map snaps onto starting position
  emitBrigadeLocationUpdate(
    {
      brigadeId: brigade.id,
      code: brigade.code,
      region: brigade.region,
      specialization: brigade.specialization,
      status: BrigadeStatus.BUSY,
      location: route.from,
      lat: route.from.lat,
      lng: route.from.lng,
      remainingEtaMin: route.etaMinutes,
      progressPercent: 0,
      demoSpeed,
      emergencyId: call.id,
      updatedAt: new Date().toISOString(),
    },
    { patientUserId, guardianUserIds, watchDeviceIds },
  );

  const timer = setInterval(() => {
    currentTick += 1;
    const progress01 = Math.min(1, currentTick / totalTicks);
    const progressPercent = Math.round(progress01 * 100);
    const point = samplePolylineAtProgress(route.polyline, progress01);
    const remainingEtaMin =
      progress01 >= 1 ? 0 : Math.max(1, Math.ceil(route.etaMinutes * (1 - progress01)));

    void (async () => {
      try {
        const freshCall = await prisma.emergencyCall.findUnique({
          where: { id: call.id },
          select: { id: true, status: true, assignedBrigadeId: true },
        });

        // Stop gracefully if call was cancelled, completed, or reassigned
        if (
          !freshCall ||
          freshCall.assignedBrigadeId !== brigade.id ||
          freshCall.status === EmergencyStatus.CANCELLED ||
          freshCall.status === EmergencyStatus.COMPLETED ||
          freshCall.status === EmergencyStatus.ARRIVED
        ) {
          stopBrigadeSimulationForCall(call.id);
          return;
        }

        const updatedBrigade = await prisma.brigade.update({
          where: { id: brigade.id },
          data: {
            currentLat: point.lat,
            currentLng: point.lng,
          },
        });

        emitBrigadeLocationUpdate(
          {
            brigadeId: updatedBrigade.id,
            code: updatedBrigade.code,
            region: updatedBrigade.region,
            specialization: updatedBrigade.specialization,
            status: updatedBrigade.status,
            location: point,
            lat: point.lat,
            lng: point.lng,
            remainingEtaMin,
            progressPercent,
            demoSpeed,
            emergencyId: call.id,
            updatedAt: updatedBrigade.updatedAt.toISOString(),
          },
          { patientUserId, guardianUserIds, watchDeviceIds },
        );

        if (progress01 >= 1) {
          stopBrigadeSimulationForCall(call.id);

          const arrivedCall = await prisma.emergencyCall.update({
            where: { id: call.id },
            data: { status: EmergencyStatus.ARRIVED },
            include: {
              profile: true,
              assignedBrigade: { select: { code: true } },
            },
          });

          const callPayload = serializeEmergencyCallPayload(arrivedCall);
          emitSosStatusUpdated(
            {
              emergencyId: arrivedCall.id,
              previousStatus: freshCall.status,
              status: EmergencyStatus.ARRIVED,
              dispatcherCalledPatient: arrivedCall.dispatcherCalledPatient,
              assignedBrigadeId: arrivedCall.assignedBrigadeId,
              assignedBrigadeCode: arrivedCall.assignedBrigade?.code ?? null,
              targetHospitalId: arrivedCall.targetHospitalId,
              updatedAt: arrivedCall.updatedAt.toISOString(),
            },
            callPayload,
            { patientUserId, guardianUserIds, watchDeviceIds },
          );
        }
      } catch (err) {
        console.error('[brigadeSimulator] Simulation tick error:', err);
        stopBrigadeSimulationForCall(call.id);
      }
    })();
  }, SIMULATION_TICK_MS);

  const simRecord: ActiveSimulation = {
    callId: call.id,
    brigadeId: brigade.id,
    timer,
    demoSpeed,
  };
  activeSimulationsByCall.set(call.id, simRecord);
  activeSimulationsByBrigade.set(brigade.id, simRecord);

  return {
    route,
    demoSpeed,
    totalTicks,
    tickIntervalMs: SIMULATION_TICK_MS,
  };
}
