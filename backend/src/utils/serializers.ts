import {
  DisabilityLevel,
  VisionLevel,
  isAccessibilityModeRequired,
  type AutoAccessibilityFlags,
  type BrigadeRecommendationSummary,
  type EmergencyCallPayload,
  type PatientProfileSummary,
  type PublicUser,
} from '@alada/shared';
import type { EmergencyCall, PatientProfile, User } from '@prisma/client';

export function serializePublicUser(user: User): PublicUser {
  return {
    id: user.id,
    phone: user.phone,
    email: user.email,
    role: user.role,
    region: user.region,
    specialization: user.specialization,
    isActive: user.isActive,
    createdAt: user.createdAt.toISOString(),
  };
}

export function computeAutoAccessibility(
  profile: Pick<PatientProfile, 'visionLevel' | 'hasDisability' | 'disabilityLevel'> | null,
): AutoAccessibilityFlags {
  if (!profile) {
    return {
      required: false,
      recommendedTier: 'standard',
      visionLevel: VisionLevel.GOOD,
      hasDisability: false,
      disabilityLevel: DisabilityLevel.NONE,
    };
  }
  const required = isAccessibilityModeRequired({
    visionLevel: profile.visionLevel,
    hasDisability: profile.hasDisability,
  });
  const recommendedTier =
    profile.visionLevel === VisionLevel.BLIND
      ? 'maximum'
      : required
        ? 'elevated'
        : 'standard';

  return {
    required,
    recommendedTier,
    visionLevel: profile.visionLevel,
    hasDisability: profile.hasDisability,
    disabilityLevel: profile.disabilityLevel,
  };
}

export function serializeProfileSummary(profile: PatientProfile): PatientProfileSummary {
  return {
    id: profile.id,
    firstName: profile.firstName,
    lastName: profile.lastName,
    age: profile.age,
    bloodType: profile.bloodType,
    region: profile.region,
    visionLevel: profile.visionLevel,
    hasDisability: profile.hasDisability,
    disabilityLevel: profile.disabilityLevel,
    gpsConsent: profile.gpsConsent,
    gpsLat: profile.gpsConsent ? profile.gpsLat : null,
    gpsLng: profile.gpsConsent ? profile.gpsLng : null,
    watchDeviceId: profile.watchDeviceId,
    bpThresholdSys: profile.bpThresholdSys,
    bpThresholdDia: profile.bpThresholdDia,
    allergies: profile.allergies,
    chronicDiseases: profile.chronicDiseases,
    isRegisteredInAladaEmergency: profile.isRegisteredInAladaEmergency,
    passportNumber: profile.passportNumber,
    biometricVerified: profile.biometricVerified,
    passportPhotoUrl: profile.passportPhotoUrl,
    selfiePhotoUrl: profile.selfiePhotoUrl,
  };
}

export function parseJsonStringArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function parseJsonArray<T>(raw: string | null | undefined): T[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

export function serializeEmergencyCallPayload(
  call: EmergencyCall & {
    profile: Pick<
      PatientProfile,
      'firstName' | 'lastName' | 'age' | 'bloodType' | 'allergies' | 'chronicDiseases'
    >;
    assignedBrigade?: { code: string } | null;
  },
  extra?: {
    countdownSeconds?: number;
    recommendedBrigades?: BrigadeRecommendationSummary[];
  },
): EmergencyCallPayload {
  return {
    id: call.id,
    profileId: call.profileId,
    patientName: `${call.profile.firstName} ${call.profile.lastName}`.trim(),
    patientAge: call.profile.age,
    bloodType: call.profile.bloodType,
    allergies: call.profile.allergies,
    chronicDiseases: call.profile.chronicDiseases,
    triggeredBy: call.triggeredBy,
    status: call.status,
    priority: call.priority,
    region: call.region,
    location:
      call.gpsLat !== null && call.gpsLng !== null
        ? { lat: call.gpsLat, lng: call.gpsLng }
        : null,
    symptoms: call.symptoms,
    latestBp: call.latestBp,
    latestHr: call.latestHr,
    dispatcherCalledPatient: call.dispatcherCalledPatient,
    assignedBrigadeId: call.assignedBrigadeId,
    assignedBrigadeCode: call.assignedBrigade?.code ?? null,
    targetHospitalId: call.targetHospitalId,
    countdownExpiresAt: call.countdownExpiresAt ? call.countdownExpiresAt.toISOString() : null,
    ...(extra?.countdownSeconds !== undefined ? { countdownSeconds: extra.countdownSeconds } : {}),
    ...(extra?.recommendedBrigades !== undefined
      ? { recommendedBrigades: extra.recommendedBrigades }
      : {}),
    createdAt: call.createdAt.toISOString(),
    updatedAt: call.updatedAt.toISOString(),
  };
}
