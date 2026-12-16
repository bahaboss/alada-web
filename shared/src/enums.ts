/**
 * Domain enums shared by backend, web, mobile and watch apps.
 *
 * Pattern: a frozen `const` object (usable at runtime) + a string-literal union type
 * with the same name. Values MUST stay identical to the Prisma enums in
 * `backend/prisma/schema.prisma` (enforced at compile time by
 * `backend/src/types/enum-parity.ts`).
 */

type ValueOf<T> = T[keyof T];

// ---------------------------------------------------------------------------
// Identity & RBAC
// ---------------------------------------------------------------------------

export const UserRole = {
  CITIZEN: 'CITIZEN',
  DISPATCHER: 'DISPATCHER',
  DOCTOR: 'DOCTOR',
  PHARMACIST: 'PHARMACIST',
  ADMIN: 'ADMIN',
} as const;
export type UserRole = ValueOf<typeof UserRole>;

/** Staff roles that operate CRM panels (non-citizen). */
export const STAFF_ROLES: readonly UserRole[] = [
  UserRole.DISPATCHER,
  UserRole.DOCTOR,
  UserRole.PHARMACIST,
  UserRole.ADMIN,
];

// ---------------------------------------------------------------------------
// Geography — 5 velayats + Aşgabat and Arkadag cities
// ---------------------------------------------------------------------------

export const Region = {
  AHAL: 'AHAL',
  BALKAN: 'BALKAN',
  DASHOGUZ: 'DASHOGUZ',
  LEBAP: 'LEBAP',
  MARY: 'MARY',
  ASHGABAT: 'ASHGABAT',
  ARKADAG: 'ARKADAG',
} as const;
export type Region = ValueOf<typeof Region>;

// ---------------------------------------------------------------------------
// Patient profile
// ---------------------------------------------------------------------------

export const Gender = {
  MALE: 'MALE',
  FEMALE: 'FEMALE',
} as const;
export type Gender = ValueOf<typeof Gender>;

/**
 * Blood types. Identifiers avoid `+`/`-` (not valid in Prisma enum identifiers);
 * the human-readable form is available via `BLOOD_TYPE_LABELS`.
 * In the database they are stored as `A+`, `A-`, ... via Prisma `@map`.
 */
export const BloodType = {
  A_POS: 'A_POS',
  A_NEG: 'A_NEG',
  B_POS: 'B_POS',
  B_NEG: 'B_NEG',
  AB_POS: 'AB_POS',
  AB_NEG: 'AB_NEG',
  O_POS: 'O_POS',
  O_NEG: 'O_NEG',
} as const;
export type BloodType = ValueOf<typeof BloodType>;

export const VisionLevel = {
  GOOD: 'GOOD',
  MODERATE: 'MODERATE',
  LOW: 'LOW',
  BLIND: 'BLIND',
} as const;
export type VisionLevel = ValueOf<typeof VisionLevel>;

/** Officially recognised disability groups (I–III). */
export const DisabilityLevel = {
  NONE: 'NONE',
  GROUP_1: 'GROUP_1',
  GROUP_2: 'GROUP_2',
  GROUP_3: 'GROUP_3',
} as const;
export type DisabilityLevel = ValueOf<typeof DisabilityLevel>;

// ---------------------------------------------------------------------------
// Telemetry & Health Integrations
// ---------------------------------------------------------------------------

export const TelemetrySource = {
  WATCH: 'WATCH',
  ALADA_WATCH: 'ALADA_WATCH',
  HEALTH_CONNECT: 'HEALTH_CONNECT',
  GOOGLE_HEALTH_CONNECT: 'GOOGLE_HEALTH_CONNECT',
  APPLE_HEALTH: 'APPLE_HEALTH',
  APPLE_HEALTHKIT: 'APPLE_HEALTHKIT',
  MANUAL_DEMO: 'MANUAL_DEMO',
} as const;
export type TelemetrySource = ValueOf<typeof TelemetrySource>;

// ---------------------------------------------------------------------------
// Emergency
// ---------------------------------------------------------------------------

export const EmergencyTrigger = {
  WATCH_SOS: 'WATCH_SOS',
  WATCH_FALL: 'WATCH_FALL',
  MOBILE_SOS: 'MOBILE_SOS',
  BP_ANOMALY: 'BP_ANOMALY',
  GUARDIAN: 'GUARDIAN',
  WEB_SOS: 'WEB_SOS',
  SMS_FALLBACK: 'SMS_FALLBACK',
} as const;
export type EmergencyTrigger = ValueOf<typeof EmergencyTrigger>;

export const EmergencyStatus = {
  COUNTDOWN: 'COUNTDOWN',
  CANCELLED: 'CANCELLED',
  PENDING: 'PENDING',
  DISPATCHED: 'DISPATCHED',
  EN_ROUTE: 'EN_ROUTE',
  ARRIVED: 'ARRIVED',
  COMPLETED: 'COMPLETED',
} as const;
export type EmergencyStatus = ValueOf<typeof EmergencyStatus>;

export const EmergencyPriority = {
  CRITICAL: 'CRITICAL',
  HIGH: 'HIGH',
  NORMAL: 'NORMAL',
} as const;
export type EmergencyPriority = ValueOf<typeof EmergencyPriority>;

// ---------------------------------------------------------------------------
// Facilities & brigades
// ---------------------------------------------------------------------------

export const FacilityType = {
  HOSPITAL: 'HOSPITAL',
  PHARMACY: 'PHARMACY',
} as const;
export type FacilityType = ValueOf<typeof FacilityType>;

export const BrigadeSpecialization = {
  CARDIOLOGY: 'CARDIOLOGY',
  REANIMATION: 'REANIMATION',
  GENERAL: 'GENERAL',
} as const;
export type BrigadeSpecialization = ValueOf<typeof BrigadeSpecialization>;

export const BrigadeStatus = {
  AVAILABLE: 'AVAILABLE',
  BUSY: 'BUSY',
  OFFLINE: 'OFFLINE',
} as const;
export type BrigadeStatus = ValueOf<typeof BrigadeStatus>;

// ---------------------------------------------------------------------------
// Appointments, donations, chat
// ---------------------------------------------------------------------------

export const AppointmentType = {
  IN_PERSON: 'IN_PERSON',
  ONLINE: 'ONLINE',
} as const;
export type AppointmentType = ValueOf<typeof AppointmentType>;

export const AppointmentStatus = {
  SCHEDULED: 'SCHEDULED',
  CONFIRMED: 'CONFIRMED',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
} as const;
export type AppointmentStatus = ValueOf<typeof AppointmentStatus>;

export const DonationStatus = {
  ACTIVE: 'ACTIVE',
  PAUSED: 'PAUSED',
} as const;
export type DonationStatus = ValueOf<typeof DonationStatus>;

export const ChatType = {
  PERSONAL_DOCTOR: 'PERSONAL_DOCTOR',
  DUTY_DOCTOR: 'DUTY_DOCTOR',
  DISPATCHER: 'DISPATCHER',
} as const;
export type ChatType = ValueOf<typeof ChatType>;
