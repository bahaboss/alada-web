import { EmergencyStatus, VisionLevel } from './enums.js';

export const BRAND = {
  name: 'ALADA',
  tagline: 'Gyssagly kömek we saglyk sanly ulgamy',
} as const;

/** Mandatory persistent disclaimer for the AI First-Aid & Nearest Facility Guide. */
export const MEDICAL_DISCLAIMER =
  'Bu ulgam lukmançylyk kararlaryna goldaw beriji synag prototipidir; hakyky lukmanyň we kliniki barlagyň ornuny tutmaýar.';

/** Default blood-pressure anomaly thresholds (mmHg) for wards / watch telemetry. */
export const DEFAULT_BP_THRESHOLD = {
  systolic: 155,
  diastolic: 95,
} as const;

/** Server-enforced seconds a user has to cancel an Auto-SOS before it escalates to PENDING. */
export const SOS_COUNTDOWN_SECONDS = 20;

/** Secret, non-linked admin route (web-platform). */
export const ADMIN_PANEL_ROUTE = '/alada-core-admin';

/** Admin secondary security PIN length. */
export const ADMIN_PIN_LENGTH = 6;

/** Statuses considered "active" (an ambulance flow is still in progress). */
export const ACTIVE_EMERGENCY_STATUSES: readonly EmergencyStatus[] = [
  EmergencyStatus.COUNTDOWN,
  EmergencyStatus.PENDING,
  EmergencyStatus.DISPATCHED,
  EmergencyStatus.EN_ROUTE,
  EmergencyStatus.ARRIVED,
];

/**
 * Allowed emergency status transitions (state machine).
 * Backend must reject any transition not listed here.
 */
export const EMERGENCY_STATUS_TRANSITIONS: Record<EmergencyStatus, readonly EmergencyStatus[]> = {
  COUNTDOWN: [EmergencyStatus.CANCELLED, EmergencyStatus.PENDING],
  PENDING: [EmergencyStatus.DISPATCHED, EmergencyStatus.CANCELLED],
  DISPATCHED: [EmergencyStatus.EN_ROUTE, EmergencyStatus.CANCELLED],
  EN_ROUTE: [EmergencyStatus.ARRIVED],
  ARRIVED: [EmergencyStatus.COMPLETED],
  CANCELLED: [],
  COMPLETED: [],
};

export function canTransitionEmergency(from: EmergencyStatus, to: EmergencyStatus): boolean {
  return EMERGENCY_STATUS_TRANSITIONS[from].includes(to);
}

/**
 * Accessibility rule: high-contrast, large-font, simplified mode is enabled
 * automatically for LOW/BLIND vision or any registered disability.
 */
export function isAccessibilityModeRequired(input: {
  visionLevel: VisionLevel;
  hasDisability: boolean;
}): boolean {
  return (
    input.hasDisability ||
    input.visionLevel === VisionLevel.LOW ||
    input.visionLevel === VisionLevel.BLIND
  );
}

/** Returns true when a BP reading breaches the given (or default) thresholds. */
export function isBpAnomaly(
  reading: { systolicBp?: number | null; diastolicBp?: number | null },
  threshold: { systolic: number; diastolic: number } = DEFAULT_BP_THRESHOLD,
): boolean {
  const sys = reading.systolicBp ?? 0;
  const dia = reading.diastolicBp ?? 0;
  return sys >= threshold.systolic || dia >= threshold.diastolic;
}
