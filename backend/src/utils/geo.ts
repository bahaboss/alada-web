import type { GeoPoint, Region } from '@alada/shared';

const EARTH_RADIUS_KM = 6371;

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Computes great-circle distance in kilometers between two GPS points
 * using the Haversine formula.
 */
export function haversineDistanceKm(a: GeoPoint, b: GeoPoint): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);

  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);

  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));

  return Math.round(EARTH_RADIUS_KM * c * 100) / 100;
}

/** Default geographic centers for Turkmenistan's 5 velayats + Aşgabat & Arkadag. */
export const REGION_CENTERS: Record<Region, GeoPoint> = {
  ASHGABAT: { lat: 37.9601, lng: 58.3261 },
  ARKADAG: { lat: 38.0685, lng: 58.0752 },
  AHAL: { lat: 37.8925, lng: 58.5265 },
  BALKAN: { lat: 39.5108, lng: 54.3671 },
  DASHOGUZ: { lat: 41.8363, lng: 59.9666 },
  LEBAP: { lat: 39.0733, lng: 63.5786 },
  MARY: { lat: 37.5938, lng: 61.8303 },
};

/** Estimates ambulance ETA in minutes assuming ~45 km/h urban emergency transit. */
export function estimateAmbulanceEtaMinutes(distanceKm: number): number {
  return Math.max(3, Math.round((distanceKm / 45) * 60));
}
