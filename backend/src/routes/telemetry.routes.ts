import { Router } from 'express';
import { z } from 'zod';
import {
  ACTIVE_EMERGENCY_STATUSES,
  DEFAULT_BP_THRESHOLD,
  EmergencyPriority,
  EmergencyTrigger,
  SOS_COUNTDOWN_SECONDS,
  TelemetrySource,
  type EmergencyCallPayload,
  type TelemetryPayload,
} from '@alada/shared';
import { prisma } from '../lib/prisma.js';
import { authenticateJWT, optionalAuthenticateJWT } from '../middleware/auth.js';
import {
  SERVER_SOS_COUNTDOWN_MS,
  startCountdownEmergency,
} from '../services/escalationEngine.js';
import { emitTelemetryUpdate } from '../sockets/index.js';
import { HttpError } from '../utils/http-error.js';
import { serializeEmergencyCallPayload } from '../utils/serializers.js';
import { validate } from '../middleware/validate.js';

export const telemetryRouter = Router();

const TelemetrySourceEnum = z.enum(
  Object.values(TelemetrySource) as [TelemetrySource, ...TelemetrySource[]],
);

const CreateTelemetrySchema = z.object({
  profileId: z.string().trim().optional(),
  watchDeviceId: z.string().trim().optional(),
  source: TelemetrySourceEnum.default(TelemetrySource.WATCH),
  systolicBp: z.coerce.number().int().min(40).max(300).optional().nullable(),
  diastolicBp: z.coerce.number().int().min(25).max(200).optional().nullable(),
  heartRate: z.coerce.number().int().min(20).max(260).optional().nullable(),
  spo2: z.coerce.number().int().min(50).max(100).optional().nullable(),
  gpsLat: z.coerce.number().min(-90).max(90).optional().nullable(),
  gpsLng: z.coerce.number().min(-180).max(180).optional().nullable(),
  fallDetected: z.boolean().optional().default(false),
  recordedAt: z.string().datetime().optional(),
  countdownMs: z.coerce.number().int().min(1000).max(120000).optional(),
});

export async function resolveProfileIdForTelemetry(params: {
  profileId?: string | null;
  watchDeviceId?: string | null;
  actorUserId?: string | null;
}): Promise<string> {
  if (params.profileId) return params.profileId;

  if (params.watchDeviceId) {
    const wardByWatch = await prisma.wardDependent.findUnique({
      where: { watchDeviceId: params.watchDeviceId },
      select: { wardProfileId: true },
    });
    if (wardByWatch) return wardByWatch.wardProfileId;

    const selfByWatch = await prisma.patientProfile.findUnique({
      where: { watchDeviceId: params.watchDeviceId },
      select: { id: true },
    });
    if (selfByWatch) return selfByWatch.id;

    throw HttpError.notFound('Görkezilen Alada Watch enjamy tapylmady');
  }

  if (params.actorUserId) {
    const ownProfile = await prisma.patientProfile.findUnique({
      where: { userId: params.actorUserId },
      select: { id: true },
    });
    if (ownProfile) return ownProfile.id;
  }

  throw HttpError.badRequest(
    'Telemetriýa üçin lukmançylyk kartasy (profileId ýa-da watchDeviceId) görkezilmeli',
  );
}

export async function ingestTelemetryReading(params: {
  profileId: string;
  watchDeviceId?: string | null;
  source: TelemetrySource;
  systolicBp?: number | null;
  diastolicBp?: number | null;
  heartRate?: number | null;
  spo2?: number | null;
  gpsLat?: number | null;
  gpsLng?: number | null;
  fallDetected?: boolean;
  recordedAt?: Date;
  evaluateAutoSos?: boolean;
  countdownMs?: number;
}): Promise<{
  telemetry: TelemetryPayload;
  thresholds: { systolic: number; diastolic: number; heartRateMax: number };
  autoSosTriggered: boolean;
  emergencyCall: EmergencyCallPayload | null;
}> {
  const profile = await prisma.patientProfile.findUnique({
    where: { id: params.profileId },
    include: { guardianLinks: true },
  });
  if (!profile) {
    throw HttpError.notFound('Näsagyň lukmançylyk kartasy tapylmady');
  }

  const thresholdSys =
    profile.guardianLinks.length > 0
      ? Math.min(profile.bpThresholdSys, ...profile.guardianLinks.map((w) => w.bpThresholdSys))
      : (profile.bpThresholdSys ?? DEFAULT_BP_THRESHOLD.systolic);
  const thresholdDia =
    profile.guardianLinks.length > 0
      ? Math.min(profile.bpThresholdDia, ...profile.guardianLinks.map((w) => w.bpThresholdDia))
      : (profile.bpThresholdDia ?? DEFAULT_BP_THRESHOLD.diastolic);

  const sys = params.systolicBp ?? null;
  const dia = params.diastolicBp ?? null;
  const hr = params.heartRate ?? null;
  const spo2 = params.spo2 ?? null;
  const fallDetected = Boolean(params.fallDetected);

  const isBpHigh = sys !== null && sys >= thresholdSys;
  const isBpHypotension = sys !== null && sys <= 85;
  const isDiaHigh = dia !== null && dia >= thresholdDia;
  const isHrCritical = hr !== null && hr >= 140;
  const isSpo2Low = spo2 !== null && spo2 <= 89;

  const shouldTriggerAutoSos =
    fallDetected || isBpHigh || isBpHypotension || isDiaHigh || isHrCritical;
  const isAnomaly = shouldTriggerAutoSos || isSpo2Low;

  const effectiveLat = profile.gpsConsent ? (params.gpsLat ?? profile.gpsLat ?? null) : null;
  const effectiveLng = profile.gpsConsent ? (params.gpsLng ?? profile.gpsLng ?? null) : null;

  if (profile.gpsConsent && params.gpsLat != null && params.gpsLng != null) {
    await prisma.patientProfile.update({
      where: { id: profile.id },
      data: { gpsLat: params.gpsLat, gpsLng: params.gpsLng },
    });
  }

  const telemetry = await prisma.healthTelemetry.create({
    data: {
      profileId: profile.id,
      source: params.source,
      systolicBp: sys,
      diastolicBp: dia,
      heartRate: hr,
      spo2,
      gpsLat: effectiveLat,
      gpsLng: effectiveLng,
      isAnomaly,
      ...(params.recordedAt ? { recordedAt: params.recordedAt } : {}),
    },
  });

  const guardianUserIds = profile.guardianLinks.map((g) => g.guardianUserId);
  const watchSet = new Set<string>();
  if (params.watchDeviceId) watchSet.add(params.watchDeviceId);
  if (profile.watchDeviceId) watchSet.add(profile.watchDeviceId);
  for (const g of profile.guardianLinks) {
    if (g.watchDeviceId) watchSet.add(g.watchDeviceId);
  }
  const watchDeviceIds = [...watchSet];

  let autoSosCallPayload: EmergencyCallPayload | null = null;

  if (shouldTriggerAutoSos && (params.evaluateAutoSos ?? true)) {
    const existingActive = await prisma.emergencyCall.findFirst({
      where: {
        profileId: profile.id,
        status: { in: [...ACTIVE_EMERGENCY_STATUSES] },
      },
      include: {
        profile: true,
        assignedBrigade: { select: { code: true } },
      },
    });

    if (!existingActive) {
      const isExtreme =
        fallDetected ||
        (sys !== null && (sys >= 180 || sys <= 80)) ||
        (hr !== null && hr >= 155);
      const bpSnapshot =
        sys !== null && dia !== null ? `${sys}/${dia}` : sys !== null ? `${sys}/-` : null;

      const reasons: string[] = [];
      if (fallDetected) reasons.push('Alada Watch ýykylma (Fall) datçigi işledi');
      if (isBpHigh) reasons.push(`ýokary gan basyşy (${bpSnapshot} mmHg, çäk ${thresholdSys})`);
      if (isBpHypotension) reasons.push(`pes gan basyşy (${bpSnapshot} mmHg <= 85)`);
      if (isDiaHigh && !isBpHigh) reasons.push(`diastoliki basyş ýokary (${bpSnapshot} mmHg)`);
      if (isHrCritical) reasons.push(`ýürek urşy tizleşdi (${hr} urgy/min >= 140)`);

      autoSosCallPayload = await startCountdownEmergency({
        profileId: profile.id,
        triggeredBy: fallDetected ? EmergencyTrigger.WATCH_FALL : EmergencyTrigger.BP_ANOMALY,
        priority: isExtreme ? EmergencyPriority.CRITICAL : EmergencyPriority.HIGH,
        gpsLat: effectiveLat,
        gpsLng: effectiveLng,
        region: profile.region,
        symptoms: `Awto-SOS duýduryşy: ${reasons.join('; ')}`,
        latestBp: bpSnapshot,
        latestHr: hr,
        watchDeviceId: params.watchDeviceId,
        countdownMs: params.countdownMs ?? SERVER_SOS_COUNTDOWN_MS,
      });
    } else {
      autoSosCallPayload = serializeEmergencyCallPayload(existingActive, {
        countdownSeconds: SOS_COUNTDOWN_SECONDS,
      });
    }
  }

  const telemetryPayload: TelemetryPayload = {
    id: telemetry.id,
    profileId: profile.id,
    patientName: `${profile.firstName} ${profile.lastName}`.trim(),
    source: telemetry.source,
    systolicBp: telemetry.systolicBp,
    diastolicBp: telemetry.diastolicBp,
    heartRate: telemetry.heartRate,
    spo2: telemetry.spo2,
    location:
      telemetry.gpsLat !== null && telemetry.gpsLng !== null
        ? { lat: telemetry.gpsLat, lng: telemetry.gpsLng }
        : null,
    isAnomaly: telemetry.isAnomaly,
    autoSosCallId: autoSosCallPayload?.id ?? null,
    recordedAt: telemetry.recordedAt.toISOString(),
  };

  emitTelemetryUpdate(telemetryPayload, {
    patientUserId: profile.userId,
    guardianUserIds,
    watchDeviceIds,
  });

  return {
    telemetry: telemetryPayload,
    thresholds: { systolic: thresholdSys, diastolic: thresholdDia, heartRateMax: 140 },
    autoSosTriggered: Boolean(autoSosCallPayload),
    emergencyCall: autoSosCallPayload,
  };
}

// ---------------------------------------------------------------------------
// POST /api/telemetry — Ingest Watch / Health Connect / Apple Health vitals + 20s Auto-SOS
// ---------------------------------------------------------------------------
telemetryRouter.post(
  '/',
  optionalAuthenticateJWT,
  validate(CreateTelemetrySchema),
  async (req, res, next) => {
    try {
      const body = req.validated!.body as z.infer<typeof CreateTelemetrySchema>;

      const resolvedProfileId = await resolveProfileIdForTelemetry({
        profileId: body.profileId,
        watchDeviceId: body.watchDeviceId,
        actorUserId: req.auth?.sub,
      });

      const result = await ingestTelemetryReading({
        profileId: resolvedProfileId,
        watchDeviceId: body.watchDeviceId,
        source: body.source,
        systolicBp: body.systolicBp,
        diastolicBp: body.diastolicBp,
        heartRate: body.heartRate,
        spo2: body.spo2,
        gpsLat: body.gpsLat,
        gpsLng: body.gpsLng,
        fallDetected: body.fallDetected,
        recordedAt: body.recordedAt ? new Date(body.recordedAt) : undefined,
        evaluateAutoSos: true,
        countdownMs: body.countdownMs,
      });

      res.status(201).json({
        success: true,
        data: result,
      });
    } catch (err) {
      next(err);
    }
  },
);

// ---------------------------------------------------------------------------
// GET /api/telemetry/:profileId — Recent BP / HR / SpO2 telemetry history
// ---------------------------------------------------------------------------
telemetryRouter.get('/:profileId', authenticateJWT, async (req, res, next) => {
  try {
    const profileId = String(req.params.profileId);
    const limit = Math.min(100, Math.max(5, Number(req.query.limit) || 30));

    const profile = await prisma.patientProfile.findUnique({
      where: { id: profileId },
      include: { guardianLinks: { select: { guardianUserId: true } } },
    });
    if (!profile) {
      throw HttpError.notFound('Näsagyň lukmançylyk kartasy tapylmady');
    }

    const isOwner = profile.userId === req.auth!.sub;
    const isGuardian = profile.guardianLinks.some((g) => g.guardianUserId === req.auth!.sub);
    const isStaff = req.auth!.role !== 'CITIZEN';

    if (!isOwner && !isGuardian && !isStaff) {
      throw HttpError.forbidden('Bu telemetriýa taryhyny görmäge rugsadyňyz ýok');
    }

    const items = await prisma.healthTelemetry.findMany({
      where: { profileId },
      orderBy: { recordedAt: 'desc' },
      take: limit,
    });

    res.json({
      success: true,
      data: {
        profileId,
        telemetry: items,
      },
    });
  } catch (err) {
    next(err);
  }
});
