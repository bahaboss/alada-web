import { Router } from 'express';
import { z } from 'zod';
import {
  EmergencyPriority,
  EmergencyStatus,
  EmergencyTrigger,
  TelemetrySource,
} from '@alada/shared';
import { prisma } from '../lib/prisma.js';
import { optionalAuthenticateJWT } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  computeBrigadeRecommendations,
  pickNearestHospitalId,
  startCountdownEmergency,
} from '../services/escalationEngine.js';
import { emitSosNewAlert } from '../sockets/index.js';
import { HttpError } from '../utils/http-error.js';
import { parseJsonArray, serializeEmergencyCallPayload } from '../utils/serializers.js';
import { ingestTelemetryReading, resolveProfileIdForTelemetry } from './telemetry.routes.js';

export const syncRouter = Router();

// ---------------------------------------------------------------------------
// 1. POST /api/sync/offline-queue — Idempotent chronological batch sync
// ---------------------------------------------------------------------------
const OfflineActionSchema = z.object({
  clientEventId: z.string().trim().min(4, 'clientEventId görkezilmeli'),
  type: z.enum(['SOS', 'TELEMETRY', 'REMINDER_TAKEN']),
  payload: z.record(z.string(), z.unknown()),
  capturedAt: z.string().datetime(),
});

const OfflineQueueBatchSchema = z.object({
  actions: z.array(OfflineActionSchema).min(1).max(200),
});

interface TakenLogEntry {
  scheduledFor: string;
  takenAt: string;
}

syncRouter.post(
  '/offline-queue',
  optionalAuthenticateJWT,
  validate(OfflineQueueBatchSchema),
  async (req, res, next) => {
    try {
      const { actions } = req.validated!.body as z.infer<typeof OfflineQueueBatchSchema>;
      const actorUserId = req.auth?.sub ?? null;

      // Sort strictly in chronological order of when the offline device captured them
      const ordered = [...actions].sort(
        (a, b) => new Date(a.capturedAt).getTime() - new Date(b.capturedAt).getTime(),
      );

      let syncedCount = 0;
      let skippedDuplicateCount = 0;
      const results: Array<{
        clientEventId: string;
        type: string;
        status: 'SYNCED' | 'DUPLICATE_SKIPPED';
        result: unknown;
      }> = [];

      for (const item of ordered) {
        const existingReceipt = await prisma.offlineSyncReceipt.findUnique({
          where: { clientEventId: item.clientEventId },
        });
        if (existingReceipt) {
          skippedDuplicateCount += 1;
          results.push({
            clientEventId: item.clientEventId,
            type: item.type,
            status: 'DUPLICATE_SKIPPED',
            result: existingReceipt.resultJson ? JSON.parse(existingReceipt.resultJson) : null,
          });
          continue;
        }

        const p = item.payload;
        let actionResult: unknown = null;

        if (item.type === 'TELEMETRY') {
          const profileId = await resolveProfileIdForTelemetry({
            profileId: typeof p.profileId === 'string' ? p.profileId : null,
            watchDeviceId: typeof p.watchDeviceId === 'string' ? p.watchDeviceId : null,
            actorUserId,
          });
          actionResult = await ingestTelemetryReading({
            profileId,
            watchDeviceId: typeof p.watchDeviceId === 'string' ? p.watchDeviceId : null,
            source:
              typeof p.source === 'string' &&
              Object.values(TelemetrySource).includes(p.source as TelemetrySource)
                ? (p.source as TelemetrySource)
                : TelemetrySource.WATCH,
            systolicBp: typeof p.systolicBp === 'number' ? p.systolicBp : null,
            diastolicBp: typeof p.diastolicBp === 'number' ? p.diastolicBp : null,
            heartRate: typeof p.heartRate === 'number' ? p.heartRate : null,
            spo2: typeof p.spo2 === 'number' ? p.spo2 : null,
            gpsLat: typeof p.gpsLat === 'number' ? p.gpsLat : null,
            gpsLng: typeof p.gpsLng === 'number' ? p.gpsLng : null,
            fallDetected: Boolean(p.fallDetected),
            recordedAt: new Date(item.capturedAt),
            evaluateAutoSos: Boolean(p.evaluateAutoSos ?? true),
          });
        } else if (item.type === 'SOS') {
          const profileId = await resolveProfileIdForTelemetry({
            profileId: typeof p.profileId === 'string' ? p.profileId : null,
            watchDeviceId: typeof p.watchDeviceId === 'string' ? p.watchDeviceId : null,
            actorUserId,
          });
          const profile = await prisma.patientProfile.findUnique({
            where: { id: profileId },
            include: { guardianLinks: true },
          });
          if (!profile) {
            throw HttpError.notFound('SOS üçin lukmançylyk kartasy tapylmady');
          }

          const lat = typeof p.gpsLat === 'number' ? p.gpsLat : profile.gpsLat;
          const lng = typeof p.gpsLng === 'number' ? p.gpsLng : profile.gpsLng;
          const immediate = p.immediate !== false; // Offline queued SOS defaults to immediate PENDING dispatch

          if (immediate) {
            const targetHospitalId = await pickNearestHospitalId(profile.region, lat, lng);
            const created = await prisma.emergencyCall.create({
              data: {
                profileId: profile.id,
                triggeredBy:
                  typeof p.triggeredBy === 'string' &&
                  Object.values(EmergencyTrigger).includes(p.triggeredBy as EmergencyTrigger)
                    ? (p.triggeredBy as EmergencyTrigger)
                    : EmergencyTrigger.MOBILE_SOS,
                status: EmergencyStatus.PENDING,
                priority: EmergencyPriority.HIGH,
                gpsLat: lat,
                gpsLng: lng,
                region: profile.region,
                symptoms:
                  typeof p.symptoms === 'string'
                    ? p.symptoms
                    : 'Oflaýn nobatdan sinhronlanan gyssagly SOS çagyryşy',
                latestBp: typeof p.latestBp === 'string' ? p.latestBp : null,
                latestHr: typeof p.latestHr === 'number' ? p.latestHr : null,
                targetHospitalId,
              },
              include: {
                profile: true,
                assignedBrigade: { select: { code: true } },
              },
            });
            const rec = await computeBrigadeRecommendations(created.id);
            const callPayload = serializeEmergencyCallPayload(created, {
              recommendedBrigades: rec.candidates.slice(0, 3).map((c) => ({
                brigadeId: c.brigadeId,
                code: c.code,
                specialization: c.specialization,
                distanceKm: c.distanceKm,
                etaMinutes: c.etaMinutes,
                score: c.score,
              })),
            });
            emitSosNewAlert(callPayload, {
              patientUserId: profile.userId,
              guardianUserIds: profile.guardianLinks.map((g) => g.guardianUserId),
            });
            actionResult = { callId: created.id, status: created.status };
          } else {
            const countdownCall = await startCountdownEmergency({
              profileId: profile.id,
              triggeredBy: EmergencyTrigger.MOBILE_SOS,
              priority: EmergencyPriority.HIGH,
              gpsLat: lat,
              gpsLng: lng,
              region: profile.region,
              symptoms:
                typeof p.symptoms === 'string' ? p.symptoms : 'Oflaýn SOS çagyryşy',
              latestBp: typeof p.latestBp === 'string' ? p.latestBp : null,
              latestHr: typeof p.latestHr === 'number' ? p.latestHr : null,
            });
            actionResult = { callId: countdownCall.id, status: countdownCall.status };
          }
        } else if (item.type === 'REMINDER_TAKEN') {
          const reminderId = typeof p.reminderId === 'string' ? p.reminderId : '';
          const reminder = await prisma.medicationReminder.findUnique({
            where: { id: reminderId },
          });
          if (!reminder) {
            throw HttpError.notFound('Derman ýatlatmasy tapylmady');
          }
          const logs = parseJsonArray<TakenLogEntry>(reminder.takenLogsJson);
          logs.unshift({
            scheduledFor:
              typeof p.scheduledFor === 'string'
                ? p.scheduledFor
                : new Date(item.capturedAt).toISOString().slice(11, 16),
            takenAt: item.capturedAt,
          });
          await prisma.medicationReminder.update({
            where: { id: reminder.id },
            data: { takenLogsJson: JSON.stringify(logs.slice(0, 60)) },
          });
          actionResult = { reminderId: reminder.id, totalTakenLogs: logs.length };
        }

        await prisma.offlineSyncReceipt.create({
          data: {
            clientEventId: item.clientEventId,
            actorUserId,
            eventType: item.type,
            capturedAt: new Date(item.capturedAt),
            resultJson: JSON.stringify(actionResult),
          },
        });

        syncedCount += 1;
        results.push({
          clientEventId: item.clientEventId,
          type: item.type,
          status: 'SYNCED',
          result: actionResult,
        });
      }

      res.status(200).json({
        success: true,
        data: {
          syncedCount,
          skippedDuplicateCount,
          results,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

// ---------------------------------------------------------------------------
// 2. POST /api/sync/sms-fallback — Parse compact SMS string into live EmergencyCall
// Format: `ALADA#SOS#<phone>#<lat>,<lng>#BP<sys>/<dia>#HR<bpm>`
// ---------------------------------------------------------------------------
const SmsFallbackSchema = z.object({
  smsText: z.string().trim().min(12, 'SMS teksti nädogry'),
  wardProfileId: z.string().trim().optional(),
});

const COMPACT_SMS_REGEX =
  /^ALADA#SOS#([^#]+)#([+-]?\d+(?:\.\d+)?),([+-]?\d+(?:\.\d+)?)#BP(\d{2,3})\/(\d{2,3})#HR(\d{2,3})$/i;

export function parseCompactEmergencySms(smsText: string): {
  phone: string;
  lat: number;
  lng: number;
  systolicBp: number;
  diastolicBp: number;
  heartRate: number;
} {
  const match = COMPACT_SMS_REGEX.exec(smsText.trim());
  if (!match) {
    throw HttpError.badRequest(
      'SMS formaty nädogry. Garaşylýan görnüş: ALADA#SOS#<phone>#<lat>,<lng>#BP<sys>/<dia>#HR<bpm>',
    );
  }

  const phone = match[1].trim();
  const lat = Number(match[2]);
  const lng = Number(match[3]);
  const systolicBp = Number(match[4]);
  const diastolicBp = Number(match[5]);
  const heartRate = Number(match[6]);

  if (
    Number.isNaN(lat) ||
    Number.isNaN(lng) ||
    Math.abs(lat) > 90 ||
    Math.abs(lng) > 180
  ) {
    throw HttpError.badRequest('SMS koordinatlary nädogry');
  }

  return { phone, lat, lng, systolicBp, diastolicBp, heartRate };
}

syncRouter.post('/sms-fallback', validate(SmsFallbackSchema), async (req, res, next) => {
  try {
    const { smsText, wardProfileId } = req.validated!.body as z.infer<typeof SmsFallbackSchema>;
    const parsed = parseCompactEmergencySms(smsText);

    const user = await prisma.user.findUnique({
      where: { phone: parsed.phone },
      include: {
        patientProfile: { include: { guardianLinks: true } },
        wardLinks: {
          include: { wardProfile: { include: { guardianLinks: true } } },
        },
      },
    });

    if (!user) {
      throw HttpError.notFound(`SMS iberen telefon belgisi (${parsed.phone}) ulgamda tapylmady`);
    }

    // Resolve target profile: explicit wardProfileId if guardian, else user's own profile, else first ward
    const targetProfile =
      (wardProfileId
        ? user.wardLinks.find((w) => w.wardProfileId === wardProfileId)?.wardProfile
        : null) ??
      user.patientProfile ??
      user.wardLinks[0]?.wardProfile ??
      null;

    if (!targetProfile) {
      throw HttpError.notFound('Telefon belgisine degişli lukmançylyk kartasy tapylmady');
    }

    const isCritical =
      parsed.systolicBp >= 180 || parsed.systolicBp <= 80 || parsed.heartRate >= 140;
    const bpString = `${parsed.systolicBp}/${parsed.diastolicBp}`;
    const targetHospitalId = await pickNearestHospitalId(
      targetProfile.region,
      parsed.lat,
      parsed.lng,
    );

    const createdCall = await prisma.emergencyCall.create({
      data: {
        profileId: targetProfile.id,
        triggeredBy: EmergencyTrigger.SMS_FALLBACK,
        status: EmergencyStatus.PENDING,
        priority: isCritical ? EmergencyPriority.CRITICAL : EmergencyPriority.HIGH,
        gpsLat: parsed.lat,
        gpsLng: parsed.lng,
        region: targetProfile.region,
        symptoms: `Oflaýn SMS SOS çagyryşy (${parsed.phone}): BP ${bpString} mmHg, HR ${parsed.heartRate} bpm`,
        latestBp: bpString,
        latestHr: parsed.heartRate,
        targetHospitalId,
      },
      include: {
        profile: true,
        assignedBrigade: { select: { code: true } },
        targetHospital: true,
      },
    });

    const rec = await computeBrigadeRecommendations(createdCall.id);
    const callPayload = serializeEmergencyCallPayload(createdCall, {
      recommendedBrigades: rec.candidates.slice(0, 3).map((c) => ({
        brigadeId: c.brigadeId,
        code: c.code,
        specialization: c.specialization,
        distanceKm: c.distanceKm,
        etaMinutes: c.etaMinutes,
        score: c.score,
      })),
    });

    emitSosNewAlert(callPayload, {
      patientUserId: targetProfile.userId,
      guardianUserIds: targetProfile.guardianLinks.map((g) => g.guardianUserId),
      watchDeviceIds: [
        ...(targetProfile.watchDeviceId ? [targetProfile.watchDeviceId] : []),
        ...targetProfile.guardianLinks
          .map((g) => g.watchDeviceId)
          .filter((x): x is string => Boolean(x)),
      ],
    });

    res.status(201).json({
      success: true,
      data: {
        parsedSms: parsed,
        call: callPayload,
        targetHospital: createdCall.targetHospital,
      },
    });
  } catch (err) {
    next(err);
  }
});
