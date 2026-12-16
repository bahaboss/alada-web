import { randomInt } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { TelemetrySource } from '@alada/shared';
import { prisma } from '../lib/prisma.js';
import { authenticateJWT, optionalAuthenticateJWT } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { HttpError } from '../utils/http-error.js';
import { ingestTelemetryReading, resolveProfileIdForTelemetry } from './telemetry.routes.js';

export const integrationsRouter = Router();

const PAIRING_CODE_TTL_MS = 10 * 60 * 1000; // 10 minutes

// ---------------------------------------------------------------------------
// 1. POST /api/integrations/watch/request-code — Generate temporary 6-digit code
// ---------------------------------------------------------------------------
const RequestWatchCodeSchema = z.object({
  watchDeviceId: z.string().trim().min(2, 'Alada Watch enjam belgisini görkeziň'),
});

integrationsRouter.post(
  '/watch/request-code',
  validate(RequestWatchCodeSchema),
  async (req, res, next) => {
    try {
      const { watchDeviceId } = req.validated!.body as z.infer<typeof RequestWatchCodeSchema>;

      let code = '';
      for (let attempt = 0; attempt < 8; attempt += 1) {
        const candidate = String(randomInt(100000, 1000000));
        const collision = await prisma.watchPairingCode.findUnique({ where: { code: candidate } });
        if (!collision) {
          code = candidate;
          break;
        }
      }
      if (!code) {
        throw new HttpError(500, 'CODE_GEN_ERROR', 'Jübütleşdiriş kody döredilmedi');
      }

      const expiresAt = new Date(Date.now() + PAIRING_CODE_TTL_MS);

      await prisma.watchPairingCode.create({
        data: {
          code,
          watchDeviceId,
          expiresAt,
        },
      });

      res.status(201).json({
        success: true,
        data: {
          code,
          watchDeviceId,
          expiresAt: expiresAt.toISOString(),
          ttlSeconds: PAIRING_CODE_TTL_MS / 1000,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

// ---------------------------------------------------------------------------
// 2. POST /api/integrations/watch/pair — Claim 6-digit code for self or elderly ward
// ---------------------------------------------------------------------------
const ClaimWatchPairSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, '6 belgili jübütleşdiriş koduny giriziň'),
  wardDependentId: z.string().trim().optional().nullable(),
  profileId: z.string().trim().optional().nullable(),
});

integrationsRouter.post(
  '/watch/pair',
  authenticateJWT,
  validate(ClaimWatchPairSchema),
  async (req, res, next) => {
    try {
      const body = req.validated!.body as z.infer<typeof ClaimWatchPairSchema>;
      const userId = req.auth!.sub;

      const pairing = await prisma.watchPairingCode.findUnique({
        where: { code: body.code },
      });
      if (!pairing) {
        throw HttpError.notFound('Jübütleşdiriş kody nädogry');
      }
      if (pairing.claimedAt) {
        throw HttpError.conflict('Bu jübütleşdiriş kody eýýäm ulanyldy');
      }
      if (pairing.expiresAt.getTime() < Date.now()) {
        throw HttpError.badRequest('Jübütleşdiriş kodunyň möhleti gutardy');
      }

      // Resolve target profile: elderly WardDependent owned by user OR user's own PatientProfile
      let targetWardId: string | null = null;
      let targetProfileId: string | null = null;

      if (body.wardDependentId) {
        const ward = await prisma.wardDependent.findFirst({
          where: { id: body.wardDependentId, guardianUserId: userId },
        });
        if (!ward) {
          throw HttpError.forbidden('Görkezilen hossarlyk ýazgysy tapylmady');
        }
        targetWardId = ward.id;
        targetProfileId = ward.wardProfileId;
      } else if (body.profileId) {
        const wardByProfile = await prisma.wardDependent.findFirst({
          where: { wardProfileId: body.profileId, guardianUserId: userId },
        });
        if (wardByProfile) {
          targetWardId = wardByProfile.id;
          targetProfileId = wardByProfile.wardProfileId;
        } else {
          const own = await prisma.patientProfile.findUnique({ where: { userId } });
          if (!own || own.id !== body.profileId) {
            throw HttpError.forbidden('Bu lukmançylyk kartasyna sagat birikdirmäge rugsadyňyz ýok');
          }
          targetProfileId = own.id;
        }
      } else {
        const own = await prisma.patientProfile.findUnique({ where: { userId } });
        if (!own) {
          throw HttpError.notFound('Lukmançylyk kartasy tapylmady');
        }
        targetProfileId = own.id;
      }

      await prisma.$transaction(async (tx) => {
        // Release watchDeviceId from any prior assignment so re-pairing is seamless
        await tx.wardDependent.updateMany({
          where: { watchDeviceId: pairing.watchDeviceId },
          data: { watchDeviceId: null },
        });
        await tx.patientProfile.updateMany({
          where: { watchDeviceId: pairing.watchDeviceId },
          data: { watchDeviceId: null },
        });

        if (targetWardId) {
          await tx.wardDependent.update({
            where: { id: targetWardId },
            data: { watchDeviceId: pairing.watchDeviceId },
          });
        }
        await tx.patientProfile.update({
          where: { id: targetProfileId! },
          data: { watchDeviceId: pairing.watchDeviceId },
        });

        await tx.watchPairingCode.update({
          where: { id: pairing.id },
          data: {
            claimedAt: new Date(),
            claimedByProfileId: targetProfileId,
          },
        });
      });

      res.json({
        success: true,
        data: {
          paired: true,
          watchDeviceId: pairing.watchDeviceId,
          profileId: targetProfileId,
          wardDependentId: targetWardId,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

// ---------------------------------------------------------------------------
// 3. POST /api/integrations/health-sync — Batch Health Connect / HealthKit / Watch Sync
// ---------------------------------------------------------------------------
const HealthSyncSourceSchema = z.enum([
  TelemetrySource.GOOGLE_HEALTH_CONNECT,
  TelemetrySource.APPLE_HEALTHKIT,
  TelemetrySource.ALADA_WATCH,
  TelemetrySource.HEALTH_CONNECT,
  TelemetrySource.APPLE_HEALTH,
  TelemetrySource.WATCH,
  TelemetrySource.MANUAL_DEMO,
]);

const HealthReadingItemSchema = z.object({
  systolicBp: z.coerce.number().int().min(40).max(300).optional().nullable(),
  diastolicBp: z.coerce.number().int().min(25).max(200).optional().nullable(),
  heartRate: z.coerce.number().int().min(20).max(260).optional().nullable(),
  spo2: z.coerce.number().int().min(50).max(100).optional().nullable(),
  gpsLat: z.coerce.number().min(-90).max(90).optional().nullable(),
  gpsLng: z.coerce.number().min(-180).max(180).optional().nullable(),
  fallDetected: z.boolean().optional().default(false),
  recordedAt: z.string().datetime().optional(),
});

const HealthSyncBatchSchema = z.object({
  profileId: z.string().trim().optional(),
  watchDeviceId: z.string().trim().optional(),
  source: HealthSyncSourceSchema,
  readings: z.array(HealthReadingItemSchema).min(1, 'Azyndan bir ölçeg görkezijisi bolmaly').max(250),
});

function computeMetricStats(values: number[]): {
  min: number | null;
  max: number | null;
  avg: number | null;
} {
  if (values.length === 0) return { min: null, max: null, avg: null };
  let min = values[0];
  let max = values[0];
  let sum = 0;
  for (const v of values) {
    if (v < min) min = v;
    if (v > max) max = v;
    sum += v;
  }
  return {
    min,
    max,
    avg: Math.round((sum / values.length) * 10) / 10,
  };
}

integrationsRouter.post(
  '/health-sync',
  optionalAuthenticateJWT,
  validate(HealthSyncBatchSchema),
  async (req, res, next) => {
    try {
      const body = req.validated!.body as z.infer<typeof HealthSyncBatchSchema>;

      const resolvedProfileId = await resolveProfileIdForTelemetry({
        profileId: body.profileId,
        watchDeviceId: body.watchDeviceId,
        actorUserId: req.auth?.sub,
      });

      // Sort readings chronologically so the final item is guaranteed to be the latest reading
      const ordered = [...body.readings].sort((a, b) => {
        const ta = a.recordedAt ? new Date(a.recordedAt).getTime() : Date.now();
        const tb = b.recordedAt ? new Date(b.recordedAt).getTime() : Date.now();
        return ta - tb;
      });

      let latestOutcome = null;
      for (let i = 0; i < ordered.length; i += 1) {
        const item = ordered[i];
        const isLast = i === ordered.length - 1;
        latestOutcome = await ingestTelemetryReading({
          profileId: resolvedProfileId,
          watchDeviceId: body.watchDeviceId,
          source: body.source,
          systolicBp: item.systolicBp,
          diastolicBp: item.diastolicBp,
          heartRate: item.heartRate,
          spo2: item.spo2,
          gpsLat: item.gpsLat,
          gpsLng: item.gpsLng,
          fallDetected: item.fallDetected,
          recordedAt: item.recordedAt ? new Date(item.recordedAt) : undefined,
          // Run Auto-SOS escalation check strictly on the latest reading
          evaluateAutoSos: isLast,
        });
      }

      // Compute 7-day trend averages
      const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 3600 * 1000);
      const recent7d = await prisma.healthTelemetry.findMany({
        where: {
          profileId: resolvedProfileId,
          recordedAt: { gte: sevenDaysAgo },
        },
        select: {
          systolicBp: true,
          diastolicBp: true,
          heartRate: true,
          spo2: true,
          isAnomaly: true,
        },
      });

      const sysVals = recent7d.map((r) => r.systolicBp).filter((v): v is number => v !== null);
      const diaVals = recent7d.map((r) => r.diastolicBp).filter((v): v is number => v !== null);
      const hrVals = recent7d.map((r) => r.heartRate).filter((v): v is number => v !== null);
      const spo2Vals = recent7d.map((r) => r.spo2).filter((v): v is number => v !== null);

      res.status(201).json({
        success: true,
        data: {
          profileId: resolvedProfileId,
          source: body.source,
          ingestedCount: ordered.length,
          trend7d: {
            readingsCount: recent7d.length,
            anomalyCount: recent7d.filter((r) => r.isAnomaly).length,
            avgSystolicBp: computeMetricStats(sysVals).avg,
            avgDiastolicBp: computeMetricStats(diaVals).avg,
            avgHeartRate: computeMetricStats(hrVals).avg,
            avgSpo2: computeMetricStats(spo2Vals).avg,
          },
          latestEvaluation: latestOutcome,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

// ---------------------------------------------------------------------------
// 4. GET /api/integrations/telemetry/:profileId/history — Time-series + min/max/avg summary
// ---------------------------------------------------------------------------
integrationsRouter.get(
  '/telemetry/:profileId/history',
  optionalAuthenticateJWT,
  async (req, res, next) => {
    try {
      const profileId = String(req.params.profileId);
      const days = Math.min(90, Math.max(1, Number(req.query.days) || 7));
      const limit = Math.min(500, Math.max(5, Number(req.query.limit) || 120));

      const profile = await prisma.patientProfile.findUnique({
        where: { id: profileId },
        include: { guardianLinks: { select: { guardianUserId: true } } },
      });
      if (!profile) {
        throw HttpError.notFound('Näsagyň lukmançylyk kartasy tapylmady');
      }

      if (req.auth?.sub) {
        const isOwner = profile.userId === req.auth.sub;
        const isGuardian = profile.guardianLinks.some((g) => g.guardianUserId === req.auth!.sub);
        const isStaff = req.auth.role !== 'CITIZEN';
        if (!isOwner && !isGuardian && !isStaff) {
          throw HttpError.forbidden('Bu telemetriýa taryhyny görmäge rugsadyňyz ýok');
        }
      }

      const since = new Date(Date.now() - days * 24 * 3600 * 1000);
      const rows = await prisma.healthTelemetry.findMany({
        where: {
          profileId,
          recordedAt: { gte: since },
        },
        orderBy: { recordedAt: 'asc' },
        take: limit,
      });

      const sysVals = rows.map((r) => r.systolicBp).filter((v): v is number => v !== null);
      const diaVals = rows.map((r) => r.diastolicBp).filter((v): v is number => v !== null);
      const hrVals = rows.map((r) => r.heartRate).filter((v): v is number => v !== null);
      const spo2Vals = rows.map((r) => r.spo2).filter((v): v is number => v !== null);

      res.json({
        success: true,
        data: {
          profileId,
          windowDays: days,
          summary: {
            count: rows.length,
            anomalyCount: rows.filter((r) => r.isAnomaly).length,
            systolicBp: computeMetricStats(sysVals),
            diastolicBp: computeMetricStats(diaVals),
            heartRate: computeMetricStats(hrVals),
            spo2: computeMetricStats(spo2Vals),
          },
          series: rows.map((r) => ({
            id: r.id,
            source: r.source,
            systolicBp: r.systolicBp,
            diastolicBp: r.diastolicBp,
            heartRate: r.heartRate,
            spo2: r.spo2,
            gpsLat: r.gpsLat,
            gpsLng: r.gpsLng,
            isAnomaly: r.isAnomaly,
            recordedAt: r.recordedAt.toISOString(),
          })),
        },
      });
    } catch (err) {
      next(err);
    }
  },
);
