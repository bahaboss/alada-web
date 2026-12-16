/**
 * Transport-level DTOs shared between backend and clients.
 * Dates travel over JSON/Socket.IO as ISO-8601 strings.
 */
import type {
  BloodType,
  BrigadeSpecialization,
  BrigadeStatus,
  ChatType,
  DisabilityLevel,
  EmergencyPriority,
  EmergencyStatus,
  EmergencyTrigger,
  Region,
  TelemetrySource,
  UserRole,
  VisionLevel,
} from './enums.js';

export type ISODateString = string;

// ---------------------------------------------------------------------------
// API envelope
// ---------------------------------------------------------------------------

export interface ApiSuccess<T> {
  success: true;
  data: T;
}

export interface ApiFailure {
  success: false;
  error: {
    code: string;
    /** User-facing message (Turkmen). */
    message: string;
    details?: unknown;
  };
}

export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;

// ---------------------------------------------------------------------------
// Auth & Accessibility
// ---------------------------------------------------------------------------

/** JWT claims issued by the backend. */
export interface AuthTokenPayload {
  /** User id. */
  sub: string;
  role: UserRole;
  region: Region;
  /** Set to true only after an ADMIN passes the secondary 6-digit PIN check. */
  adminPinVerified?: boolean;
}

export interface AutoAccessibilityFlags {
  required: boolean;
  recommendedTier: 'standard' | 'elevated' | 'maximum';
  visionLevel: VisionLevel;
  hasDisability: boolean;
  disabilityLevel: DisabilityLevel;
}

export interface PublicUser {
  id: string;
  phone: string;
  email: string | null;
  role: UserRole;
  region: Region;
  specialization: string | null;
  isActive: boolean;
  createdAt: ISODateString;
}

export interface PatientProfileSummary {
  id: string;
  firstName: string;
  lastName: string;
  age: number;
  bloodType: BloodType;
  region: Region;
  visionLevel: VisionLevel;
  hasDisability: boolean;
  disabilityLevel?: DisabilityLevel;
  gpsConsent: boolean;
  gpsLat?: number | null;
  gpsLng?: number | null;
  watchDeviceId?: string | null;
  bpThresholdSys?: number;
  bpThresholdDia?: number;
  allergies?: string | null;
  chronicDiseases?: string | null;
  isRegisteredInAladaEmergency?: boolean;
  passportNumber?: string | null;
  biometricVerified?: boolean;
  passportPhotoUrl?: string | null;
  selfiePhotoUrl?: string | null;
}

export interface BiometricVerifyResponse {
  verified: boolean;
  verificationCode: string;
  passportNumber: string;
  biometricMethod: 'FACE_ID' | 'FINGERPRINT' | 'PASSPORT_SCAN';
  passportPhotoUrl: string | null;
  selfiePhotoUrl: string | null;
  verifiedAt: ISODateString;
  messageTk: string;
}

// ---------------------------------------------------------------------------
// Real-time payloads
// ---------------------------------------------------------------------------

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface BrigadeRecommendationSummary {
  brigadeId: string;
  code: string;
  specialization: BrigadeSpecialization;
  distanceKm: number;
  etaMinutes: number;
  score: number;
}

export interface EmergencyCallPayload {
  id: string;
  profileId: string;
  patientName: string;
  patientAge?: number;
  bloodType?: BloodType;
  allergies?: string | null;
  chronicDiseases?: string | null;
  triggeredBy: EmergencyTrigger;
  status: EmergencyStatus;
  priority: EmergencyPriority;
  region: Region;
  location: GeoPoint | null;
  symptoms: string | null;
  latestBp: string | null;
  latestHr: number | null;
  dispatcherCalledPatient?: boolean;
  assignedBrigadeId: string | null;
  assignedBrigadeCode?: string | null;
  targetHospitalId: string | null;
  countdownSeconds?: number;
  countdownExpiresAt?: ISODateString | null;
  recommendedBrigades?: BrigadeRecommendationSummary[];
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export interface EmergencyStatusChangePayload {
  emergencyId: string;
  previousStatus: EmergencyStatus;
  status: EmergencyStatus;
  dispatcherCalledPatient?: boolean;
  assignedBrigadeId: string | null;
  assignedBrigadeCode?: string | null;
  targetHospitalId?: string | null;
  updatedAt: ISODateString;
}

export interface TelemetryPayload {
  id: string;
  profileId: string;
  patientName?: string;
  source: TelemetrySource;
  systolicBp: number | null;
  diastolicBp: number | null;
  heartRate: number | null;
  spo2: number | null;
  location: GeoPoint | null;
  isAnomaly: boolean;
  autoSosCallId?: string | null;
  recordedAt: ISODateString;
}

export interface BrigadeLocationPayload {
  brigadeId: string;
  code: string;
  region: Region;
  specialization: BrigadeSpecialization;
  status: BrigadeStatus;
  location: GeoPoint;
  lat?: number;
  lng?: number;
  remainingEtaMin?: number;
  progressPercent?: number;
  demoSpeed?: '1x' | '5x';
  emergencyId: string | null;
  updatedAt: ISODateString;
}

export interface BrigadeStatusPayload {
  brigadeId: string;
  status: BrigadeStatus;
  updatedAt: ISODateString;
}

export interface AnonymizedPatientSnapshot {
  anonymizedCode: string;
  age: number;
  gender: string;
  bloodType: BloodType;
  region: Region;
  visionLevel: VisionLevel;
  hasDisability: boolean;
  allergies: string | null;
  chronicDiseases: string | null;
  latestBp: string | null;
  latestHr: number | null;
  latestSpo2: number | null;
  recordedAt: ISODateString | null;
}

export interface ChatMessagePayload {
  id: string;
  senderId: string;
  receiverId: string;
  chatType: ChatType;
  message: string;
  isRead: boolean;
  patientSnapshot?: AnonymizedPatientSnapshot | null;
  createdAt: ISODateString;
}

export interface DoctorNotificationPayload {
  id: string;
  doctorId: string;
  doctorName: string;
  specialization: string | null;
  patientProfileId: string;
  notificationType: 'APPOINTMENT_REMINDER' | 'MEDICATION_UPDATE' | 'CLINICAL_NOTE';
  titleTk: string;
  messageTk: string;
  createdAt: ISODateString;
}

export interface ChatReadPayload {
  messageIds: string[];
  readerId: string;
}

export interface ChatTypingPayload {
  senderId: string;
  receiverId: string;
  isTyping: boolean;
}

export interface ReminderDuePayload {
  reminderId: string;
  profileId: string;
  patientName: string;
  medicineName: string;
  dosage: string;
  scheduledTime: string;
  triggeredAt: ISODateString;
}

export interface ReminderMissedGuardianPayload {
  reminderId: string;
  profileId: string;
  wardName: string;
  relation: string;
  medicineName: string;
  dosage: string;
  scheduledTime: string;
  escalatedAt: ISODateString;
  messageTk: string;
}

export interface EntityChangedPayload {
  id: string;
  region: Region;
  updatedAt: ISODateString;
}

export interface SocketErrorPayload {
  code: string;
  message: string;
}

export interface JoinRegionPayload {
  region: Region;
}

export interface JoinWatchPayload {
  watchDeviceId: string;
}
