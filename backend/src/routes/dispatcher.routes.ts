import { Router } from 'express';
import { z } from 'zod';
import {
  ACTIVE_EMERGENCY_STATUSES,
  BloodType,
  BrigadeStatus,
  DonationStatus,
  EmergencyStatus,
  FacilityType,
  Region,
  UserRole,
  canTransitionEmergency,
} from '@alada/shared';
import { prisma } from '../lib/prisma.js';
import { authenticateJWT, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  startBrigadeRouteSimulation,
  stopBrigadeSimulationForCall,
} from '../services/brigadeSimulator.js';
import {
  emitBrigadeLocationUpdate,
  emitSosStatusUpdated,
} from '../sockets/index.js';
import { HttpError } from '../utils/http-error.js';
import { serializeEmergencyCallPayload } from '../utils/serializers.js';

export const dispatcherRouter = Router();

dispatcherRouter.use(authenticateJWT, requireRole(UserRole.DISPATCHER, UserRole.ADMIN));

const RegionEnum = z.enum(Object.values(Region) as [Region, ...Region[]]);
const EmergencyStatusEnum = z.enum(
  Object.values(EmergencyStatus) as [EmergencyStatus, ...EmergencyStatus[]],
);
const BrigadeStatusEnum = z.enum(
  Object.values(BrigadeStatus) as [BrigadeStatus, ...BrigadeStatus[]],
);

// ---------------------------------------------------------------------------
// GET /api/crm/dispatcher/alerts — Active SOS calls + recent anomaly telemetry
// ---------------------------------------------------------------------------
dispatcherRouter.get('/alerts', async (req, res, next) => {
  try {
    const region =
      typeof req.query.region === 'string' && Object.values(Region).includes(req.query.region as Region)
        ? (req.query.region as Region)
        : undefined;
    const includeCompleted = req.query.includeCompleted === 'true';

    const [calls, anomalyTelemetry] = await Promise.all([
      prisma.emergencyCall.findMany({
        where: {
          ...(region ? { region } : {}),
          ...(includeCompleted ? {} : { status: { in: [...ACTIVE_EMERGENCY_STATUSES] } }),
        },
        orderBy: [{ priority: 'asc' }, { createdAt: 'desc' }],
        take: 80,
        include: {
          profile: {
            include: {
              user: { select: { id: true, phone: true, email: true } },
              guardianLinks: {
                include: {
                  guardian: {
                    select: {
                      id: true,
                      phone: true,
                      patientProfile: { select: { firstName: true, lastName: true } },
                    },
                  },
                },
              },
            },
          },
          assignedBrigade: true,
          targetHospital: true,
        },
      }),
      prisma.healthTelemetry.findMany({
        where: {
          isAnomaly: true,
          ...(region ? { profile: { region } } : {}),
        },
        orderBy: { recordedAt: 'desc' },
        take: 25,
        include: {
          profile: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              age: true,
              bloodType: true,
              region: true,
            },
          },
        },
      }),
    ]);

    res.json({
      success: true,
      data: {
        calls: calls.map((c) => ({
          ...serializeEmergencyCallPayload(c),
          patient: {
            id: c.profile.id,
            firstName: c.profile.firstName,
            lastName: c.profile.lastName,
            age: c.profile.age,
            gender: c.profile.gender,
            bloodType: c.profile.bloodType,
            address: c.profile.address,
            visionLevel: c.profile.visionLevel,
            hasDisability: c.profile.hasDisability,
            disabilityLevel: c.profile.disabilityLevel,
            allergies: c.profile.allergies,
            chronicDiseases: c.profile.chronicDiseases,
            phone: c.profile.user?.phone ?? null,
            guardians: c.profile.guardianLinks.map((g) => ({
              guardianUserId: g.guardianUserId,
              relation: g.relation,
              phone: g.guardian.phone,
              name: g.guardian.patientProfile
                ? `${g.guardian.patientProfile.firstName} ${g.guardian.patientProfile.lastName}`.trim()
                : 'Hossar',
            })),
          },
          assignedBrigade: c.assignedBrigade,
          targetHospital: c.targetHospital,
        })),
        anomalyTelemetry,
      },
    });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// PATCH & POST /api/crm/dispatcher/calls/:id/called — Mark dispatcherCalledPatient = true
// ---------------------------------------------------------------------------
async function markPatientCalled(callId: string) {
  const existing = await prisma.emergencyCall.findUnique({
    where: { id: callId },
    include: {
      profile: { include: { guardianLinks: true } },
      assignedBrigade: { select: { code: true } },
    },
  });
  if (!existing) {
    throw HttpError.notFound('Gyssagly çagyryş tapylmady');
  }

  const updated = await prisma.emergencyCall.update({
    where: { id: existing.id },
    data: { dispatcherCalledPatient: true },
    include: {
      profile: true,
      assignedBrigade: { select: { code: true } },
    },
  });

  const payload = serializeEmergencyCallPayload(updated);
  emitSosStatusUpdated(
    {
      emergencyId: updated.id,
      previousStatus: existing.status,
      status: updated.status,
      dispatcherCalledPatient: true,
      assignedBrigadeId: updated.assignedBrigadeId,
      assignedBrigadeCode: updated.assignedBrigade?.code ?? null,
      targetHospitalId: updated.targetHospitalId,
      updatedAt: updated.updatedAt.toISOString(),
    },
    payload,
    {
      patientUserId: existing.profile.userId,
      guardianUserIds: existing.profile.guardianLinks.map((g) => g.guardianUserId),
      watchDeviceIds: existing.profile.guardianLinks
        .map((g) => g.watchDeviceId)
        .filter((x): x is string => Boolean(x)),
    },
  );

  return payload;
}

dispatcherRouter.patch('/calls/:id/called', async (req, res, next) => {
  try {
    const call = await markPatientCalled(String(req.params.id));
    res.json({ success: true, data: { call } });
  } catch (err) {
    next(err);
  }
});

dispatcherRouter.post('/calls/:id/called', async (req, res, next) => {
  try {
    const call = await markPatientCalled(String(req.params.id));
    res.json({ success: true, data: { call } });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// PATCH & POST /api/crm/dispatcher/calls/:id/assign — Dispatch brigade + launch live GPS route simulation
// ---------------------------------------------------------------------------
const AssignBrigadeSchema = z.object({
  brigadeId: z.string().trim().min(1, 'Brigadany saýlaň'),
  targetHospitalId: z.string().trim().optional().nullable(),
  dispatcherCalledPatient: z.boolean().optional(),
  status: z
    .enum([EmergencyStatus.DISPATCHED, EmergencyStatus.EN_ROUTE])
    .optional()
    .default(EmergencyStatus.EN_ROUTE),
  demoSpeed: z.enum(['1x', '5x']).optional().default('5x'),
  autoSimulate: z.boolean().optional().default(true),
});

async function handleAssignBrigade(
  callId: string,
  body: z.infer<typeof AssignBrigadeSchema>,
) {
  const existing = await prisma.emergencyCall.findUnique({
    where: { id: callId },
    include: { profile: { include: { guardianLinks: true } } },
  });
  if (!existing) {
    throw HttpError.notFound('Gyssagly çagyryş tapylmady');
  }
  if (
    existing.status !== EmergencyStatus.PENDING &&
    existing.status !== EmergencyStatus.COUNTDOWN &&
    existing.status !== EmergencyStatus.DISPATCHED
  ) {
    throw HttpError.badRequest(
      `Bu çagyryşa brigada birikdirip bolmaýar (ýagdaýy: ${existing.status})`,
    );
  }

  const brigade = await prisma.brigade.findUnique({
    where: { id: body.brigadeId },
    include: { facility: true },
  });
  if (!brigade) {
    throw HttpError.notFound('Brigada tapylmady');
  }
  if (brigade.status !== BrigadeStatus.AVAILABLE && existing.assignedBrigadeId !== brigade.id) {
    throw HttpError.conflict(`Brigada ${brigade.code} häzirki wagtda boş däl (${brigade.status})`);
  }

  if (body.targetHospitalId) {
    const hospital = await prisma.facility.findFirst({
      where: { id: body.targetHospitalId, type: FacilityType.HOSPITAL },
    });
    if (!hospital) {
      throw HttpError.notFound('Görkezilen keselhana tapylmady');
    }
  }

  const nextStatus = body.status ?? EmergencyStatus.EN_ROUTE;

  const { updatedCall, updatedBrigade } = await prisma.$transaction(async (tx) => {
    const ub = await tx.brigade.update({
      where: { id: brigade.id },
      data: { status: BrigadeStatus.BUSY },
    });
    const uc = await tx.emergencyCall.update({
      where: { id: existing.id },
      data: {
        status: nextStatus,
        assignedBrigadeId: brigade.id,
        targetHospitalId:
          body.targetHospitalId ?? existing.targetHospitalId ?? brigade.facilityId,
        ...(body.dispatcherCalledPatient !== undefined
          ? { dispatcherCalledPatient: body.dispatcherCalledPatient }
          : {}),
      },
      include: {
        profile: true,
        assignedBrigade: true,
        targetHospital: true,
      },
    });
    return { updatedCall: uc, updatedBrigade: ub };
  });

  const callPayload = serializeEmergencyCallPayload(updatedCall);
  const guardianIds = existing.profile.guardianLinks.map((g) => g.guardianUserId);
  const watchIds = [
    ...(existing.profile.watchDeviceId ? [existing.profile.watchDeviceId] : []),
    ...existing.profile.guardianLinks
      .map((g) => g.watchDeviceId)
      .filter((x): x is string => Boolean(x)),
  ];

  emitSosStatusUpdated(
    {
      emergencyId: updatedCall.id,
      previousStatus: existing.status,
      status: updatedCall.status,
      dispatcherCalledPatient: updatedCall.dispatcherCalledPatient,
      assignedBrigadeId: updatedCall.assignedBrigadeId,
      assignedBrigadeCode: updatedBrigade.code,
      targetHospitalId: updatedCall.targetHospitalId,
      updatedAt: updatedCall.updatedAt.toISOString(),
    },
    callPayload,
    {
      patientUserId: existing.profile.userId,
      guardianUserIds: guardianIds,
      watchDeviceIds: watchIds,
    },
  );

  let simulationInfo: Awaited<ReturnType<typeof startBrigadeRouteSimulation>> | null = null;
  if (body.autoSimulate && nextStatus === EmergencyStatus.EN_ROUTE) {
    simulationInfo = await startBrigadeRouteSimulation({
      callId: updatedCall.id,
      brigadeId: updatedBrigade.id,
      demoSpeed: body.demoSpeed,
    });
  } else if (updatedBrigade.currentLat !== null && updatedBrigade.currentLng !== null) {
    emitBrigadeLocationUpdate(
      {
        brigadeId: updatedBrigade.id,
        code: updatedBrigade.code,
        region: updatedBrigade.region,
        specialization: updatedBrigade.specialization,
        status: updatedBrigade.status,
        location: { lat: updatedBrigade.currentLat, lng: updatedBrigade.currentLng },
        lat: updatedBrigade.currentLat,
        lng: updatedBrigade.currentLng,
        emergencyId: updatedCall.id,
        updatedAt: updatedBrigade.updatedAt.toISOString(),
      },
      {
        patientUserId: existing.profile.userId,
        guardianUserIds: guardianIds,
        watchDeviceIds: watchIds,
      },
    );
  }

  return {
    call: callPayload,
    assignedBrigade: updatedBrigade,
    targetHospital: updatedCall.targetHospital,
    route: simulationInfo?.route ?? null,
    simulationStarted: Boolean(simulationInfo),
    demoSpeed: simulationInfo?.demoSpeed ?? body.demoSpeed,
  };
}

dispatcherRouter.patch(
  '/calls/:id/assign',
  validate(AssignBrigadeSchema),
  async (req, res, next) => {
    try {
      const data = await handleAssignBrigade(
        String(req.params.id),
        req.validated!.body as z.infer<typeof AssignBrigadeSchema>,
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);

dispatcherRouter.post(
  '/calls/:id/assign',
  validate(AssignBrigadeSchema),
  async (req, res, next) => {
    try {
      const data = await handleAssignBrigade(
        String(req.params.id),
        req.validated!.body as z.infer<typeof AssignBrigadeSchema>,
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);

// ---------------------------------------------------------------------------
// PATCH /api/crm/dispatcher/calls/:id/status — DISPATCHED -> EN_ROUTE -> ARRIVED -> COMPLETED
// ---------------------------------------------------------------------------
const UpdateCallStatusSchema = z.object({
  status: EmergencyStatusEnum,
  demoSpeed: z.enum(['1x', '5x']).optional().default('5x'),
});

dispatcherRouter.patch(
  '/calls/:id/status',
  validate(UpdateCallStatusSchema),
  async (req, res, next) => {
    try {
      const callId = String(req.params.id);
      const { status: nextStatus, demoSpeed } = req.validated!.body as z.infer<
        typeof UpdateCallStatusSchema
      >;

      const existing = await prisma.emergencyCall.findUnique({
        where: { id: callId },
        include: { profile: { include: { guardianLinks: true } } },
      });
      if (!existing) {
        throw HttpError.notFound('Gyssagly çagyryş tapylmady');
      }

      if (!canTransitionEmergency(existing.status, nextStatus)) {
        throw HttpError.badRequest(
          `Ýagdaý geçişi rugsat berilmeýär: ${existing.status} -> ${nextStatus}`,
        );
      }

      const releaseBrigade =
        nextStatus === EmergencyStatus.COMPLETED || nextStatus === EmergencyStatus.CANCELLED;

      if (
        releaseBrigade ||
        nextStatus === EmergencyStatus.ARRIVED
      ) {
        stopBrigadeSimulationForCall(existing.id);
      }

      const updated = await prisma.$transaction(async (tx) => {
        if (releaseBrigade && existing.assignedBrigadeId) {
          await tx.brigade.update({
            where: { id: existing.assignedBrigadeId },
            data: { status: BrigadeStatus.AVAILABLE },
          });
        }
        return tx.emergencyCall.update({
          where: { id: existing.id },
          data: { status: nextStatus },
          include: {
            profile: true,
            assignedBrigade: { select: { code: true } },
          },
        });
      });

      const callPayload = serializeEmergencyCallPayload(updated);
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
        {
          patientUserId: existing.profile.userId,
          guardianUserIds: existing.profile.guardianLinks.map((g) => g.guardianUserId),
          watchDeviceIds: existing.profile.guardianLinks
            .map((g) => g.watchDeviceId)
            .filter((x): x is string => Boolean(x)),
        },
      );

      let route = null;
      if (nextStatus === EmergencyStatus.EN_ROUTE && updated.assignedBrigadeId) {
        const sim = await startBrigadeRouteSimulation({
          callId: updated.id,
          brigadeId: updated.assignedBrigadeId,
          demoSpeed,
        });
        route = sim.route;
      }

      res.json({ success: true, data: { call: callPayload, route } });
    } catch (err) {
      next(err);
    }
  },
);

// ---------------------------------------------------------------------------
// GET /api/crm/dispatcher/brigades & PATCH /brigades/:id/location
// ---------------------------------------------------------------------------
dispatcherRouter.get('/brigades', async (req, res, next) => {
  try {
    const region =
      typeof req.query.region === 'string' && Object.values(Region).includes(req.query.region as Region)
        ? (req.query.region as Region)
        : undefined;

    const brigades = await prisma.brigade.findMany({
      where: region ? { region } : undefined,
      orderBy: { code: 'asc' },
      include: {
        facility: { select: { id: true, name: true, region: true, address: true, gpsLat: true, gpsLng: true } },
        shifts: {
          orderBy: { shiftStart: 'desc' },
          take: 4,
          include: {
            staffUser: { select: { id: true, phone: true, email: true, role: true, specialization: true } },
          },
        },
        emergencyCalls: {
          where: { status: { in: ['DISPATCHED', 'EN_ROUTE', 'ARRIVED'] } },
          take: 1,
          select: { id: true, status: true, priority: true, profileId: true },
        },
      },
    });

    res.json({ success: true, data: { brigades } });
  } catch (err) {
    next(err);
  }
});

const UpdateBrigadeLocationSchema = z.object({
  currentLat: z.coerce.number().min(-90).max(90),
  currentLng: z.coerce.number().min(-180).max(180),
  status: BrigadeStatusEnum.optional(),
});

dispatcherRouter.patch(
  '/brigades/:id/location',
  validate(UpdateBrigadeLocationSchema),
  async (req, res, next) => {
    try {
      const brigadeId = String(req.params.id);
      const body = req.validated!.body as z.infer<typeof UpdateBrigadeLocationSchema>;

      const brigade = await prisma.brigade.update({
        where: { id: brigadeId },
        data: {
          currentLat: body.currentLat,
          currentLng: body.currentLng,
          ...(body.status !== undefined ? { status: body.status } : {}),
        },
      });

      const activeCall = await prisma.emergencyCall.findFirst({
        where: {
          assignedBrigadeId: brigade.id,
          status: { in: ['DISPATCHED', 'EN_ROUTE', 'ARRIVED'] },
        },
        include: { profile: { include: { guardianLinks: true } } },
      });

      emitBrigadeLocationUpdate(
        {
          brigadeId: brigade.id,
          code: brigade.code,
          region: brigade.region,
          specialization: brigade.specialization,
          status: brigade.status,
          location: { lat: body.currentLat, lng: body.currentLng },
          emergencyId: activeCall?.id ?? null,
          updatedAt: brigade.updatedAt.toISOString(),
        },
        {
          patientUserId: activeCall?.profile.userId ?? null,
          guardianUserIds: activeCall?.profile.guardianLinks.map((g) => g.guardianUserId) ?? [],
        },
      );

      res.json({ success: true, data: { brigade } });
    } catch (err) {
      next(err);
    }
  },
);

// ---------------------------------------------------------------------------
// GET /api/crm/dispatcher/map-wards — Consented elderly/wards & registered emergency citizens
// ---------------------------------------------------------------------------
dispatcherRouter.get('/map-wards', async (req, res, next) => {
  try {
    const region =
      typeof req.query.region === 'string' && Object.values(Region).includes(req.query.region as Region)
        ? (req.query.region as Region)
        : undefined;

    const profiles = await prisma.patientProfile.findMany({
      where: {
        gpsConsent: true,
        gpsLat: { not: null },
        gpsLng: { not: null },
        ...(region ? { region } : {}),
        OR: [{ isRegisteredInAladaEmergency: true }, { guardianLinks: { some: {} } }],
      },
      include: {
        user: { select: { phone: true } },
        guardianLinks: {
          include: {
            guardian: { select: { id: true, phone: true } },
          },
        },
        telemetry: { orderBy: { recordedAt: 'desc' }, take: 1 },
      },
    });

    res.json({
      success: true,
      data: {
        monitoredPeople: profiles.map((p) => {
          const latest = p.telemetry[0] ?? null;
          const wardMeta = p.guardianLinks[0] ?? null;
          return {
            profileId: p.id,
            firstName: p.firstName,
            lastName: p.lastName,
            age: p.age,
            bloodType: p.bloodType,
            region: p.region,
            address: p.address,
            gpsLat: p.gpsLat!,
            gpsLng: p.gpsLng!,
            hasDisability: p.hasDisability,
            visionLevel: p.visionLevel,
            isElderlyPriority: wardMeta?.isElderlyPriority ?? p.age >= 60,
            watchDeviceId: wardMeta?.watchDeviceId ?? null,
            phone: p.user?.phone ?? null,
            guardianPhone: wardMeta?.guardian.phone ?? null,
            latestTelemetry: latest,
          };
        }),
      },
    });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// GET /api/crm/dispatcher/shifts — Active & scheduled shifts
// ---------------------------------------------------------------------------
dispatcherRouter.get('/shifts', validate(z.object({ region: RegionEnum.optional() }), 'query'), async (req, res, next) => {
  try {
    const query = req.validated!.query as { region?: Region };
    const shifts = await prisma.shiftSchedule.findMany({
      where: query.region ? { region: query.region } : undefined,
      orderBy: [{ shiftDate: 'desc' }, { shiftStart: 'asc' }],
      take: 60,
      include: {
        brigade: { select: { id: true, code: true, specialization: true, status: true } },
        staffUser: { select: { id: true, phone: true, email: true, role: true, specialization: true } },
      },
    });

    res.json({ success: true, data: { shifts } });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// GET /api/crm/dispatcher/blood-donors — Urgent blood donors for emergency calls
// ---------------------------------------------------------------------------
dispatcherRouter.get('/blood-donors', async (req, res, next) => {
  try {
    const filterBlood =
      typeof req.query.bloodType === 'string' &&
      Object.values(BloodType).includes(req.query.bloodType as BloodType)
        ? (req.query.bloodType as BloodType)
        : undefined;
    const filterRegion =
      typeof req.query.region === 'string' &&
      Object.values(Region).includes(req.query.region as Region)
        ? (req.query.region as Region)
        : undefined;

    const donors = await prisma.bloodDonation.findMany({
      where: {
        status: DonationStatus.ACTIVE,
        ...(filterBlood ? { bloodType: filterBlood } : {}),
        ...(filterRegion ? { region: filterRegion } : {}),
      },
      orderBy: [{ isAvailableUrgent: 'desc' }, { createdAt: 'desc' }],
      take: 60,
      include: {
        donor: {
          select: {
            id: true,
            phone: true,
            region: true,
            patientProfile: {
              select: {
                firstName: true,
                lastName: true,
                age: true,
                selfiePhotoUrl: true,
                biometricVerified: true,
                allergies: true,
                chronicDiseases: true,
                healthCardStatus: true,
                gpsLat: true,
                gpsLng: true,
                telemetry: {
                  orderBy: { recordedAt: 'desc' },
                  take: 1,
                  select: { systolicBp: true, diastolicBp: true },
                },
              },
            },
          },
        },
      },
    });

    res.json({
      success: true,
      data: {
        donors: donors.map((d) => {
          const pp = d.donor.patientProfile;
          const latest = pp?.telemetry?.[0];
          return {
            id: d.id,
            bloodType: d.bloodType,
            region: d.region,
            isAvailableUrgent: d.isAvailableUrgent,
            status: d.status,
            lastDonationDate: d.lastDonationDate?.toISOString() ?? null,
            donorDisplayName: pp ? `${pp.firstName} ${pp.lastName}` : 'Meýletin donor',
            phone: d.donor.phone,
            gpsLat: pp?.gpsLat ?? null,
            gpsLng: pp?.gpsLng ?? null,
            selfiePhotoUrl: pp?.selfiePhotoUrl ?? null,
            age: pp?.age ?? null,
            biometricVerified: pp?.biometricVerified ?? false,
            allergies: pp?.allergies ?? null,
            chronicDiseases: pp?.chronicDiseases ?? null,
            healthCardStatus: pp?.healthCardStatus ?? 'Sagdyn · Donora taýýar',
            lastBp:
              latest?.systolicBp && latest?.diastolicBp
                ? `${latest.systolicBp}/${latest.diastolicBp} mmHg`
                : '120/80 mmHg',
          };
        }),
      },
    });
  } catch (err) {
    next(err);
  }
});
