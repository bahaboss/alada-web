export interface LatLngPoint {
  lat: number;
  lng: number;
}

export interface DispatchRouteResult {
  source: 'OSRM_LIVE' | 'OFFLINE_HAVERSINE';
  distanceKm: number;
  etaMinutes: number;
  polyline: Array<[number, number]>;
}

const OSRM_BASE_URL = 'https://router.project-osrm.org/route/v1/driving';
const OSRM_TIMEOUT_MS = 3000;
const FALLBACK_AMBULANCE_SPEED_KMH = 42;

/** Great-circle Haversine distance in kilometers between two GPS coordinates. */
export function haversineKm(a: LatLngPoint, b: LatLngPoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Builds a smooth interpolated polyline for offline / timeout fallback. */
function buildOfflinePolyline(
  from: LatLngPoint,
  to: LatLngPoint,
  steps = 28,
): Array<[number, number]> {
  const points: Array<[number, number]> = [];
  // Subtle perpendicular curve offset so offline path reads cleanly on street grids
  const midLat = (from.lat + to.lat) / 2;
  const midLng = (from.lng + to.lng) / 2;
  const dLat = to.lat - from.lat;
  const dLng = to.lng - from.lng;
  const ctrlLat = midLat - dLng * 0.08;
  const ctrlLng = midLng + dLat * 0.08;

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const inv = 1 - t;
    const lat = inv * inv * from.lat + 2 * inv * t * ctrlLat + t * t * to.lat;
    const lng = inv * inv * from.lng + 2 * inv * t * ctrlLng + t * t * to.lng;
    points.push([Number(lat.toFixed(6)), Number(lng.toFixed(6))]);
  }
  return points;
}

/**
 * Computes road route via public OSRM (`router.project-osrm.org`) with a 3-second
 * AbortController timeout. Falls back automatically to offline Haversine polyline + ETA
 * when offline, timed out, or when `forceOffline` is enabled for demo mode.
 */
export async function calculateDispatchRoute(
  from: LatLngPoint,
  to: LatLngPoint,
  options?: { forceOffline?: boolean; timeoutMs?: number },
): Promise<DispatchRouteResult> {
  const buildFallback = (): DispatchRouteResult => {
    const rawKm = haversineKm(from, to);
    const roadEstimateKm = Math.max(0.2, Number((rawKm * 1.22).toFixed(2)));
    const etaMinutes = Math.max(
      1,
      Math.round((roadEstimateKm / FALLBACK_AMBULANCE_SPEED_KMH) * 60),
    );
    return {
      source: 'OFFLINE_HAVERSINE',
      distanceKm: roadEstimateKm,
      etaMinutes,
      polyline: buildOfflinePolyline(from, to),
    };
  };

  if (options?.forceOffline) {
    return buildFallback();
  }

  const controller = new AbortController();
  const timeout = window.setTimeout(
    () => controller.abort(),
    options?.timeoutMs ?? OSRM_TIMEOUT_MS,
  );

  try {
    const url = `${OSRM_BASE_URL}/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`;
    const response = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
    });
    if (!response.ok) {
      return buildFallback();
    }

    const payload = (await response.json()) as {
      code?: string;
      routes?: Array<{
        distance: number;
        duration: number;
        geometry?: { coordinates?: Array<[number, number]> };
      }>;
    };

    const route = payload.routes?.[0];
    const coords = route?.geometry?.coordinates;
    if (payload.code !== 'Ok' || !route || !Array.isArray(coords) || coords.length < 2) {
      return buildFallback();
    }

    const polyline: Array<[number, number]> = coords.map(([lng, lat]) => [lat, lng]);
    const distanceKm = Math.max(0.1, Number((route.distance / 1000).toFixed(2)));
    const etaMinutes = Math.max(1, Math.round(route.duration / 60));

    return {
      source: 'OSRM_LIVE',
      distanceKm,
      etaMinutes,
      polyline,
    };
  } catch {
    return buildFallback();
  } finally {
    window.clearTimeout(timeout);
  }
}

/** Picks a smooth coordinate along a polyline for a given 0-100 progress percentage. */
export function interpolatePolylinePoint(
  polyline: Array<[number, number]>,
  progressPercent: number,
): [number, number] | null {
  if (polyline.length === 0) return null;
  if (polyline.length === 1) return polyline[0];
  const clamped = Math.max(0, Math.min(100, progressPercent)) / 100;
  const exactIndex = clamped * (polyline.length - 1);
  const low = Math.floor(exactIndex);
  const high = Math.min(polyline.length - 1, low + 1);
  const frac = exactIndex - low;
  const lat = polyline[low][0] + (polyline[high][0] - polyline[low][0]) * frac;
  const lng = polyline[low][1] + (polyline[high][1] - polyline[low][1]) * frac;
  return [lat, lng];
}
