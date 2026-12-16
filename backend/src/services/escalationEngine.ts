import {
  BRIGADE_SPECIALIZATION_LABELS,
  BrigadeSpecialization,
  BrigadeStatus,
  EmergencyPriority,
  EmergencyStatus,
  EmergencyTrigger,
  FacilityType,
  SOS_COUNTDOWN_SECONDS,
  canTransitionEmergency,
  type EmergencyCallPayload,
  type Region,
} from '@alada/shared';
import { prisma } from '../lib/prisma.js';
import {
  emitSosCancelled,
  emitSosCountdownStarted,
  emitSosNewAlert,
  emitSosStatusUpdated,
} from '../sockets/index.js';
import {
  REGION_CENTERS,
  estimateAmbulanceEtaMinutes,
  haversineDistanceKm,
} from '../utils/geo.js';
import { HttpError } from '../utils/http-error.js';
import { serializeEmergencyCallPayload } from '../utils/serializers.js';

/** Default server-side countdown duration: 20,000 ms (20 seconds). */
export const SERVER_SOS_COUNTDOWN_MS = SOS_COUNTDOWN_SECONDS * 1000;

/** Active server-side countdown timers keyed by EmergencyCall.id. */
const activeTimers = new Map<string, NodeJS.Timeout>();

function collectSocketTargets(
  profile: {
    userId: string | null;
    watchDeviceId: string | null;
    guardianLinks: Array<{ guardianUserId: string; watchDeviceId: string | null }>;
  },
  extraWatchId?: string | null,
) {
  const watchSet = new Set<string>();
  if (extraWatchId) watchSet.add(extraWatchId);
  if (profile.watchDeviceId) watchSet.add(profile.watchDeviceId);
  for (const g of profile.guardianLinks) {
    if (g.watchDeviceId) watchSet.add(g.watchDeviceId);
  }
  return {
    patientUserId: profile.userId,
    guardianUserIds: profile.guardianLinks.map((g) => g.guardianUserId),
    watchDeviceIds: [...watchSet],
  };
}

export async function pickNearestHospitalId(
  region: Region,
  lat: number | null,
  lng: number | null,
): Promise<string | null> {
  const hospitals = await prisma.facility.findMany({
    where: { type: FacilityType.HOSPITAL },
  });
  if (hospitals.length === 0) return null;

  const ref = lat !== null && lng !== null ? { lat, lng } : REGION_CENTERS[region];
  const regional = hospitals.filter((h) => h.region === region);
  const pool = regional.length > 0 ? regional : hospitals;

  pool.sort(
    (a, b) =>
      haversineDistanceKm(ref, { lat: a.gpsLat, lng: a.gpsLng }) -
      haversineDistanceKm(ref, { lat: b.gpsLat, lng: b.gpsLng }),
  );
  return pool[0]?.id ?? null;
}

export function inferDesiredSpecialization(call: {
  triggeredBy: EmergencyTrigger;
  priority: EmergencyPriority;
  symptoms: string | null;
  chronicDiseases: string | null;
}): BrigadeSpecialization {
  const combined = `${call.symptoms ?? ''} ${call.chronicDiseases ?? ''}`.toLowerCase();

  if (
    call.triggeredBy === EmergencyTrigger.WATCH_FALL &&
    call.priority === EmergencyPriority.CRITICAL
  ) {
    return BrigadeSpecialization.REANIMATION;
  }
  if (
    call.priority === EmergencyPriority.CRITICAL &&
    /(insult|huş|dem\s*gys|reanim|koma|boýul)/i.test(combined)
  ) {
    return BrigadeSpecialization.REANIMATION;
  }
  if (
    call.triggeredBy === EmergencyTrigger.BP_ANOMALY ||
    /(gan\s*basyş|ýürek|döş|kardio|gipertoniýa|aritmiýa|infarkt)/i.test(combined)
  ) {
    return BrigadeSpecialization.CARDIOLOGY;
  }
  if (call.priority === EmergencyPriority.CRITICAL) {
    return BrigadeSpecialization.REANIMATION;
  }
  return BrigadeSpecialization.GENERAL;
}

export async function computeBrigadeRecommendations(callId: string) {
  const call = await prisma.emergencyCall.findUnique({
    where: { id: callId },
    include: { profile: true },
  });
  if (!call) {
    throw HttpError.notFound('SOS çagyryşy tapylmady');
  }

  const desiredSpecialization = inferDesiredSpecialization({
    triggeredBy: call.triggeredBy,
    priority: call.priority,
    symptoms: call.symptoms,
    chronicDiseases: call.profile.chronicDiseases,
  });

  const patientPoint =
    call.gpsLat !== null && call.gpsLng !== null
      ? { lat: call.gpsLat, lng: call.gpsLng }
      : REGION_CENTERS[call.region];

  const availableBrigades = await prisma.brigade.findMany({
    where: { status: BrigadeStatus.AVAILABLE },
    include: {
      facility: { select: { id: true, name: true, gpsLat: true, gpsLng: true, region: true } },
    },
  });

  const scored = availableBrigades
    .map((brigade) => {
      const brigadePoint =
        brigade.currentLat !== null && brigade.currentLng !== null
          ? { lat: brigade.currentLat, lng: brigade.currentLng }
          : { lat: brigade.facility.gpsLat, lng: brigade.facility.gpsLng };

      const distanceKm = haversineDistanceKm(patientPoint, brigadePoint);
      const etaMinutes = estimateAmbulanceEtaMinutes(distanceKm);

      const distanceScore = Math.max(0, Math.round((55 - distanceKm * 3.2) * 10) / 10);

      let specScore = 12;
      if (brigade.specialization === desiredSpecialization) {
        specScore = 30;
      } else if (
        brigade.specialization === BrigadeSpecialization.REANIMATION &&
        call.priority !== EmergencyPriority.NORMAL
      ) {
        specScore = 24;
      } else if (
        brigade.specialization === BrigadeSpecialization.CARDIOLOGY &&
        desiredSpecialization === BrigadeSpecialization.REANIMATION
      ) {
        specScore = 20;
      }

      const sameRegionBonus = brigade.region === call.region ? 10 : 0;
      const criticalBonus =
        call.priority === EmergencyPriority.CRITICAL &&
        (brigade.specialization === BrigadeSpecialization.REANIMATION ||
          brigade.specialization === BrigadeSpecialization.CARDIOLOGY)
          ? 5
          : 0;

      const totalScore =
        Math.round((distanceScore + specScore + sameRegionBonus + criticalBonus) * 10) / 10;

      const reasonsTk: string[] = [
        `Aralyk: ${distanceKm} km (~${etaMinutes} min ýol)`,
        `Ýöriteleşmesi: ${BRIGADE_SPECIALIZATION_LABELS[brigade.specialization]}`,
      ];
      if (brigade.specialization === desiredSpecialization) {
        reasonsTk.push('Näsagyň alamatlaryna doly laýyk gelýän ýöriteleşdirilen topar');
      }
      if (brigade.region === call.region) {
        reasonsTk.push('Şol bir sebitde işjeň nobatçylykda');
      }

      return {
        brigadeId: brigade.id,
        code: brigade.code,
        specialization: brigade.specialization,
        specializationLabelTk: BRIGADE_SPECIALIZATION_LABELS[brigade.specialization],
        region: brigade.region,
        status: brigade.status,
        location: brigadePoint,
        facility: brigade.facility,
        distanceKm,
        etaMinutes,
        score: totalScore,
        scoreBreakdown: {
          distanceScore,
          specializationScore: specScore,
          regionAndPriorityBonus: sameRegionBonus + criticalBonus,
        },
        reasonsTk,
      };
    })
    .sort((a, b) => b.score - a.score || a.distanceKm - b.distanceKm);

  return {
    callId: call.id,
    desiredSpecialization,
    desiredSpecializationLabelTk: BRIGADE_SPECIALIZATION_LABELS[desiredSpecialization],
    patientLocation: patientPoint,
    recommendedBrigade: scored[0] ?? null,
    candidates: scored,
  };
}

function clearTimerForCall(callId: string): void {
  const handle = activeTimers.get(callId);
  if (handle) {
    clearTimeout(handle);
    activeTimers.delete(callId);
  }
}

/**
 * Escalates a COUNTDOWN call to PENDING, finds `targetHospitalId`, computes
 * recommended brigades, and broadcasts `sos:new_alert` to dispatchers, local hospital, and guardian.
 */
export async function escalateEmergencyCallNow(callId: string): Promise<{
  call: EmergencyCallPayload;
  targetHospital: unknown;
}> {
  clearTimerForCall(callId);

  const existing = await prisma.emergencyCall.findUnique({
    where: { id: callId },
    include: {
      profile: { include: { guardianLinks: true } },
      assignedBrigade: { select: { code: true } },
      targetHospital: true,
    },
  });
  if (!existing) {
    throw HttpError.notFound('SOS çagyryşy tapylmady');
  }

  if (existing.status === EmergencyStatus.PENDING) {
    const rec = await computeBrigadeRecommendations(existing.id);
    return {
      call: serializeEmergencyCallPayload(existing, {
        recommendedBrigades: rec.candidates.slice(0, 3).map((c) => ({
          brigadeId: c.brigadeId,
          code: c.code,
          specialization: c.specialization,
          distanceKm: c.distanceKm,
          etaMinutes: c.etaMinutes,
          score: c.score,
        })),
      }),
      targetHospital: existing.targetHospital,
    };
  }

  if (!canTransitionEmergency(existing.status, EmergencyStatus.PENDING)) {
    throw HttpError.badRequest(
      `Çagyryş ýagdaýyny ${existing.status} derejesinden PENDING derejesine geçirip bolmaýar`,
    );
  }

  const targetHospitalId =
    existing.targetHospitalId ??
    (await pickNearestHospitalId(existing.region, existing.gpsLat, existing.gpsLng));

  const updated = await prisma.emergencyCall.update({
    where: { id: existing.id },
    data: {
      status: EmergencyStatus.PENDING,
      targetHospitalId,
    },
    include: {
      profile: true,
      assignedBrigade: { select: { code: true } },
      targetHospital: true,
    },
  });

  const rec = await computeBrigadeRecommendations(updated.id);
  const topRecommendations = rec.candidates.slice(0, 3).map((c) => ({
    brigadeId: c.brigadeId,
    code: c.code,
    specialization: c.specialization,
    distanceKm: c.distanceKm,
    etaMinutes: c.etaMinutes,
    score: c.score,
  }));

  const callPayload = serializeEmergencyCallPayload(updated, {
    recommendedBrigades: topRecommendations,
  });

  const targets = collectSocketTargets(existing.profile);

  emitSosNewAlert(callPayload, targets);
  emitSosStatusUpdated(
    {
      emergencyId: updated.id,
      previousStatus: existing.status,
      status: updated.status,
      dispatcherCalledPatient: updated.dispatcherCalledPatient,
      assignedBrigadeId: updated.assignedBrigadeId,
      assignedBrigadeCode: updated.assignedBrigade?.code ?? null,
      targetHospitalId: updated.targetHospitalId,
      updatedAt: updated.updatedAt.toISOString(),
    },
    callPayload,
    targets,
  );

  return {
    call: callPayload,
    targetHospital: updated.targetHospital,
  };
}

/**
 * Registers a server-side 20-second escalation timer for a COUNTDOWN call.
 * Survives client disconnects / battery loss.
 */
export function scheduleServerEscalationTimer(callId: string, delayMs = SERVER_SOS_COUNTDOWN_MS): void {
  clearTimerForCall(callId);

  const timer = setTimeout(() => {
    activeTimers.delete(callId);
    void prisma.emergencyCall
      .findUnique({ where: { id: callId }, select: { status: true } })
      .then((row) => {
        if (row?.status === EmergencyStatus.COUNTDOWN) {
          return escalateEmergencyCallNow(callId);
        }
        return undefined;
      })
      .catch((err) => {
        console.error(`[escalationEngine] Failed to auto-escalate call ${callId}:`, err);
      });
  }, Math.max(0, delayMs));

  // Allow clean Node exit if tests finish while a non-critical timer exists unless awaited
  activeTimers.set(callId, timer);
}

/**
 * Creates a COUNTDOWN EmergencyCall with `countdownExpiresAt = now + 20s`,
 * emits `sos:countdown_started`, and arms the server-side 20s escalation timer.
 */
export async function startCountdownEmergency(params: {
  profileId: string;
  triggeredBy: EmergencyTrigger;
  priority: EmergencyPriority;
  gpsLat: number | null;
  gpsLng: number | null;
  region: Region;
  symptoms: string;
  latestBp: string | null;
  latestHr: number | null;
  watchDeviceId?: string | null;
  countdownMs?: number;
}): Promise<EmergencyCallPayload> {
  const countdownMs = params.countdownMs ?? SERVER_SOS_COUNTDOWN_MS;
  const countdownExpiresAt = new Date(Date.now() + countdownMs);

  const created = await prisma.emergencyCall.create({
    data: {
      profileId: params.profileId,
      triggeredBy: params.triggeredBy,
      status: EmergencyStatus.COUNTDOWN,
      priority: params.priority,
      gpsLat: params.gpsLat,
      gpsLng: params.gpsLng,
      region: params.region,
      symptoms: params.symptoms,
      latestBp: params.latestBp,
      latestHr: params.latestHr,
      countdownExpiresAt,
    },
    include: {
      profile: { include: { guardianLinks: true } },
      assignedBrigade: { select: { code: true } },
    },
  });

  const payload = serializeEmergencyCallPayload(created, {
    countdownSeconds: Math.round(countdownMs / 1000),
  });

  const targets = collectSocketTargets(created.profile, params.watchDeviceId);
  emitSosCountdownStarted(payload, targets);

  scheduleServerEscalationTimer(created.id, countdownMs);

  return payload;
}

/**
 * Cancels an active COUNTDOWN (or PENDING) call, clears the server-side 20s timer,
 * and broadcasts `sos:cancelled` + `sos:status_updated`.
 */
export async function cancelEmergencyAndClearTimer(callId: string): Promise<EmergencyCallPayload> {
  clearTimerForCall(callId);

  const existing = await prisma.emergencyCall.findUnique({
    where: { id: callId },
    include: {
      profile: { include: { guardianLinks: true } },
      assignedBrigade: { select: { id: true, code: true } },
    },
  });
  if (!existing) {
    throw HttpError.notFound('SOS çagyryşy tapylmady');
  }

  if (existing.status === EmergencyStatus.CANCELLED) {
    return serializeEmergencyCallPayload(existing);
  }

  if (!canTransitionEmergency(existing.status, EmergencyStatus.CANCELLED)) {
    throw HttpError.badRequest(
      `Häzirki ýagdaýdaky (${existing.status}) çagyryşy ýatyryp bolmaýar`,
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    if (existing.assignedBrigadeId) {
      await tx.brigade.update({
        where: { id: existing.assignedBrigadeId },
        data: { status: BrigadeStatus.AVAILABLE },
      });
    }
    return tx.emergencyCall.update({
      where: { id: existing.id },
      data: { status: EmergencyStatus.CANCELLED },
      include: {
        profile: true,
        assignedBrigade: { select: { code: true } },
      },
    });
  });

  const callPayload = serializeEmergencyCallPayload(updated);
  const targets = collectSocketTargets(existing.profile);

  emitSosCancelled(
    {
      emergencyId: updated.id,
      previousStatus: existing.status,
      status: updated.status,
      dispatcherCalledPatient: updated.dispatcherCalledPatient,
      assignedBrigadeId: updated.assignedBrigadeId,
      assignedBrigadeCode: updated.assignedBrigade?.code ?? null,
      targetHospitalId: updated.targetHospitalId,
      updatedAt: updated.updatedAt.toISOString(),
    },
    callPayload,
    targets,
  );

  return callPayload;
}

/** Re-hydrates any unexpired COUNTDOWN calls on server boot. */
export async function recoverPendingCountdowns(): Promise<void> {
  const openCountdowns = await prisma.emergencyCall.findMany({
    where: { status: EmergencyStatus.COUNTDOWN },
    select: { id: true, countdownExpiresAt: true },
  });

  const now = Date.now();
  for (const row of openCountdowns) {
    const expiresMs = row.countdownExpiresAt ? row.countdownExpiresAt.getTime() : now;
    const remaining = expiresMs - now;
    if (remaining <= 0) {
      await escalateEmergencyCallNow(row.id);
    } else {
      scheduleServerEscalationTimer(row.id, remaining);
    }
  }
}

export function clearAllEscalationTimers(): void {
  for (const timer of activeTimers.values()) {
    clearTimeout(timer);
  }
  activeTimers.clear();
}
