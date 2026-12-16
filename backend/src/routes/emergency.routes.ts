import { Router } from 'express';
import { z } from 'zod';
import {
  ACTIVE_EMERGENCY_STATUSES,
  EmergencyPriority,
  EmergencyStatus,
  EmergencyTrigger,
} from '@alada/shared';
import { prisma } from '../lib/prisma.js';
import { optionalAuthenticateJWT } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  SERVER_SOS_COUNTDOWN_MS,
  cancelEmergencyAndClearTimer,
  computeBrigadeRecommendations,
  escalateEmergencyCallNow,
  pickNearestHospitalId,
  startCountdownEmergency,
} from '../services/escalationEngine.js';
import { emitSosNewAlert } from '../sockets/index.js';
import { HttpError } from '../utils/http-error.js';
import { serializeEmergencyCallPayload } from '../utils/serializers.js';

export const emergencyRouter = Router();

const TriggerEnum = z.enum(
  Object.values(EmergencyTrigger) as [EmergencyTrigger, ...EmergencyTrigger[]],
);
const PriorityEnum = z.enum(
  Object.values(EmergencyPriority) as [EmergencyPriority, ...EmergencyPriority[]],
);

const CreateSosSchema = z.object({
  profileId: z.string().trim().optional(),
  watchDeviceId: z.string().trim().optional(),
  triggeredBy: TriggerEnum.default(EmergencyTrigger.MOBILE_SOS),
  priority: PriorityEnum.default(EmergencyPriority.HIGH),
  immediate: z.boolean().default(false),
  symptoms: z.string().trim().optional().nullable(),
  gpsLat: z.coerce.number().min(-90).max(90).optional().nullable(),
  gpsLng: z.coerce.number().min(-180).max(180).optional().nullable(),
  latestBp: z.string().trim().optional().nullable(),
  latestHr: z.coerce.number().int().optional().nullable(),
  countdownMs: z.coerce.number().int().min(1000).max(120000).optional(),
});

async function handleCreateSos(
  body: z.infer<typeof CreateSosSchema>,
  actorUserId?: string,
) {
  let resolvedProfileId = body.profileId ?? null;

  if (!resolvedProfileId && body.watchDeviceId) {
    const ward = await prisma.wardDependent.findUnique({
      where: { watchDeviceId: body.watchDeviceId },
      select: { wardProfileId: true },
    });
    if (ward) {
      resolvedProfileId = ward.wardProfileId;
    } else {
      const selfWatch = await prisma.patientProfile.findUnique({
        where: { watchDeviceId: body.watchDeviceId },
        select: { id: true },
      });
      resolvedProfileId = selfWatch?.id ?? null;
    }
  }

  if (!resolvedProfileId && actorUserId) {
    const own = await prisma.patientProfile.findUnique({
      where: { userId: actorUserId },
      select: { id: true },
    });
    resolvedProfileId = own?.id ?? null;
  }

  if (!resolvedProfileId) {
    throw HttpError.badRequest('SOS çagyryşy üçin näsagyň lukmançylyk kartasy görkezilmeli');
  }

  const profile = await prisma.patientProfile.findUnique({
    where: { id: resolvedProfileId },
    include: {
      guardianLinks: true,
      telemetry: { orderBy: { recordedAt: 'desc' }, take: 1 },
    },
  });
  if (!profile) {
    throw HttpError.notFound('Näsagyň lukmançylyk kartasy tapylmady');
  }

  const latestTel = profile.telemetry[0];
  const lat = body.gpsLat ?? (profile.gpsConsent ? profile.gpsLat : null);
  const lng = body.gpsLng ?? (profile.gpsConsent ? profile.gpsLng : null);
  const latestBp =
    body.latestBp ??
    (latestTel?.systolicBp && latestTel?.diastolicBp
      ? `${latestTel.systolicBp}/${latestTel.diastolicBp}`
      : null);
  const latestHr = body.latestHr ?? latestTel?.heartRate ?? null;

  if (!body.immediate) {
    return startCountdownEmergency({
      profileId: profile.id,
      triggeredBy: body.triggeredBy,
      priority: body.priority,
      gpsLat: lat,
      gpsLng: lng,
      region: profile.region,
      symptoms: body.symptoms ?? 'Gyssagly SOS çagyryşy iberildi',
      latestBp,
      latestHr,
      watchDeviceId: body.watchDeviceId,
      countdownMs: body.countdownMs ?? SERVER_SOS_COUNTDOWN_MS,
    });
  }

  const targetHospitalId = await pickNearestHospitalId(profile.region, lat, lng);
  const created = await prisma.emergencyCall.create({
    data: {
      profileId: profile.id,
      triggeredBy: body.triggeredBy,
      status: EmergencyStatus.PENDING,
      priority: body.priority,
      gpsLat: lat,
      gpsLng: lng,
      region: profile.region,
      symptoms: body.symptoms ?? 'Gyssagly SOS çagyryşy iberildi',
      latestBp,
      latestHr,
      targetHospitalId,
    },
    include: {
      profile: true,
      assignedBrigade: { select: { code: true } },
    },
  });

  const rec = await computeBrigadeRecommendations(created.id);
  const payload = serializeEmergencyCallPayload(created, {
    countdownSeconds: 0,
    recommendedBrigades: rec.candidates.slice(0, 3).map((c) => ({
      brigadeId: c.brigadeId,
      code: c.code,
      specialization: c.specialization,
      distanceKm: c.distanceKm,
      etaMinutes: c.etaMinutes,
      score: c.score,
    })),
  });

  emitSosNewAlert(payload, {
    patientUserId: profile.userId,
    guardianUserIds: profile.guardianLinks.map((g) => g.guardianUserId),
    watchDeviceIds: [
      ...(body.watchDeviceId ? [body.watchDeviceId] : []),
      ...(profile.watchDeviceId ? [profile.watchDeviceId] : []),
      ...profile.guardianLinks
        .map((g) => g.watchDeviceId)
        .filter((x): x is string => Boolean(x)),
    ],
  });

  return payload;
}

emergencyRouter.post(
  '/',
  optionalAuthenticateJWT,
  validate(CreateSosSchema),
  async (req, res, next) => {
    try {
      const body = req.validated!.body as z.infer<typeof CreateSosSchema>;
      const call = await handleCreateSos(body, req.auth?.sub);
      res.status(201).json({ success: true, data: { call } });
    } catch (err) {
      next(err);
    }
  },
);

emergencyRouter.post(
  '/trigger',
  optionalAuthenticateJWT,
  validate(CreateSosSchema),
  async (req, res, next) => {
    try {
      const body = req.validated!.body as z.infer<typeof CreateSosSchema>;
      const call = await handleCreateSos(body, req.auth?.sub);
      res.status(201).json({ success: true, data: { call } });
    } catch (err) {
      next(err);
    }
  },
);

// ---------------------------------------------------------------------------
// GET /api/emergency/active — Active SOS calls for citizen / guardian / watch
// ---------------------------------------------------------------------------
emergencyRouter.get('/active', optionalAuthenticateJWT, async (req, res, next) => {
  try {
    const watchDeviceId =
      typeof req.query.watchDeviceId === 'string' ? req.query.watchDeviceId.trim() : null;

    const profileIds = new Set<string>();

    if (watchDeviceId) {
      const [ward, selfWatch] = await Promise.all([
        prisma.wardDependent.findUnique({
          where: { watchDeviceId },
          select: { wardProfileId: true },
        }),
        prisma.patientProfile.findUnique({
          where: { watchDeviceId },
          select: { id: true },
        }),
      ]);
      if (ward) profileIds.add(ward.wardProfileId);
      if (selfWatch) profileIds.add(selfWatch.id);
    }

    if (req.auth?.sub) {
      const [own, wards] = await Promise.all([
        prisma.patientProfile.findUnique({
          where: { userId: req.auth.sub },
          select: { id: true },
        }),
        prisma.wardDependent.findMany({
          where: { guardianUserId: req.auth.sub },
          select: { wardProfileId: true },
        }),
      ]);
      if (own) profileIds.add(own.id);
      for (const w of wards) profileIds.add(w.wardProfileId);
    }

    if (profileIds.size === 0) {
      res.json({ success: true, data: { calls: [] } });
      return;
    }

    const calls = await prisma.emergencyCall.findMany({
      where: {
        profileId: { in: [...profileIds] },
        status: { in: [...ACTIVE_EMERGENCY_STATUSES] },
      },
      orderBy: { createdAt: 'desc' },
      include: {
        profile: true,
        assignedBrigade: true,
        targetHospital: true,
      },
    });

    res.json({
      success: true,
      data: {
        calls: calls.map((c) => ({
          ...serializeEmergencyCallPayload(c),
          assignedBrigade: c.assignedBrigade,
          targetHospital: c.targetHospital,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// POST /api/emergency/:id/cancel — Clear server 20s timer + mark CANCELLED + emit sos:cancelled
// ---------------------------------------------------------------------------
emergencyRouter.post('/:id/cancel', optionalAuthenticateJWT, async (req, res, next) => {
  try {
    const callPayload = await cancelEmergencyAndClearTimer(String(req.params.id));
    res.json({ success: true, data: { call: callPayload } });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// POST /api/emergency/:id/escalate — Immediate escalation to PENDING + sos:new_alert
// ---------------------------------------------------------------------------
emergencyRouter.post('/:id/escalate', optionalAuthenticateJWT, async (req, res, next) => {
  try {
    const result = await escalateEmergencyCallNow(String(req.params.id));
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// GET /api/emergency/recommend/:callId — Smart Brigade Matching Algorithm
// ---------------------------------------------------------------------------
emergencyRouter.get('/recommend/:callId', optionalAuthenticateJWT, async (req, res, next) => {
  try {
    const data = await computeBrigadeRecommendations(String(req.params.callId));
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});
