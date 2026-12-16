import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { z } from 'zod';
import {
  ACTIVE_EMERGENCY_STATUSES,
  AppointmentType,
  BloodType,
  DisabilityLevel,
  DonationStatus,
  FacilityType,
  Gender,
  Region,
  SocketEvents,
  SocketRooms,
  UserRole,
  VisionLevel,
} from '@alada/shared';
import { prisma } from '../lib/prisma.js';
import { authenticateJWT } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { emitReminderDue, getIO } from '../sockets/index.js';
import { triggerMedicationReminderDue } from '../services/reminderEngine.js';
import { HttpError } from '../utils/http-error.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import {
  computeAutoAccessibility,
  parseJsonArray,
  parseJsonStringArray,
} from '../utils/serializers.js';

const PROFILE_MEDIA_FILE = path.resolve(process.cwd(), 'data', 'profile-media.json');

function readProfileMediaMap(): Record<string, { coverPhotoUrl?: string | null }> {
  try {
    if (!fs.existsSync(PROFILE_MEDIA_FILE)) return {};
    const raw = fs.readFileSync(PROFILE_MEDIA_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Record<string, { coverPhotoUrl?: string | null }>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeProfileCover(profileId: string, coverPhotoUrl: string | null): void {
  const dir = path.dirname(PROFILE_MEDIA_FILE);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const map = readProfileMediaMap();
  map[profileId] = { ...(map[profileId] ?? {}), coverPhotoUrl };
  fs.writeFileSync(PROFILE_MEDIA_FILE, JSON.stringify(map), 'utf8');
}

export const citizenRouter = Router();

citizenRouter.use(authenticateJWT);

const RegionEnum = z.enum(Object.values(Region) as [Region, ...Region[]]);
const GenderEnum = z.enum(Object.values(Gender) as [Gender, ...Gender[]]);
const BloodTypeEnum = z.enum(Object.values(BloodType) as [BloodType, ...BloodType[]]);
const VisionLevelEnum = z.enum(Object.values(VisionLevel) as [VisionLevel, ...VisionLevel[]]);
const DisabilityLevelEnum = z.enum(
  Object.values(DisabilityLevel) as [DisabilityLevel, ...DisabilityLevel[]],
);
const AppointmentTypeEnum = z.enum(
  Object.values(AppointmentType) as [AppointmentType, ...AppointmentType[]],
);
const DonationStatusEnum = z.enum(
  Object.values(DonationStatus) as [DonationStatus, ...DonationStatus[]],
);

async function ensureAccessibleProfileIds(userId: string): Promise<{
  ownProfileId: string | null;
  allowedProfileIds: Set<string>;
}> {
  const [ownProfile, wardLinks] = await Promise.all([
    prisma.patientProfile.findUnique({ where: { userId }, select: { id: true } }),
    prisma.wardDependent.findMany({
      where: { guardianUserId: userId },
      select: { wardProfileId: true },
    }),
  ]);
  const allowed = new Set<string>();
  if (ownProfile) allowed.add(ownProfile.id);
  for (const w of wardLinks) allowed.add(w.wardProfileId);
  return { ownProfileId: ownProfile?.id ?? null, allowedProfileIds: allowed };
}

// ---------------------------------------------------------------------------
// GET & PUT /api/citizen/profile
// ---------------------------------------------------------------------------
citizenRouter.get('/profile', async (req, res, next) => {
  try {
    const profile = await prisma.patientProfile.findUnique({
      where: { userId: req.auth!.sub },
      include: {
        personalDoctor: {
          select: { id: true, phone: true, email: true, specialization: true, region: true },
        },
        telemetry: { orderBy: { recordedAt: 'desc' }, take: 10 },
      },
    });
    if (!profile) {
      throw HttpError.notFound('Lukmançylyk kartasy tapylmady');
    }

    const mediaMap = readProfileMediaMap();
    res.json({
      success: true,
      data: {
        profile: {
          ...profile,
          coverPhotoUrl: mediaMap[profile.id]?.coverPhotoUrl ?? null,
          gpsLat: profile.gpsConsent ? profile.gpsLat : null,
          gpsLng: profile.gpsConsent ? profile.gpsLng : null,
        },
        accessibility: computeAutoAccessibility(profile),
      },
    });
  } catch (err) {
    next(err);
  }
});

const UpdateProfileSchema = z.object({
  firstName: z.string().trim().min(1).optional(),
  lastName: z.string().trim().min(1).optional(),
  age: z.coerce.number().int().min(0).max(125).optional(),
  gender: GenderEnum.optional(),
  bloodType: BloodTypeEnum.optional(),
  region: RegionEnum.optional(),
  address: z.string().trim().nullable().optional(),
  gpsConsent: z.boolean().optional(),
  gpsLat: z.coerce.number().min(-90).max(90).nullable().optional(),
  gpsLng: z.coerce.number().min(-180).max(180).nullable().optional(),
  hasDisability: z.boolean().optional(),
  disabilityLevel: DisabilityLevelEnum.optional(),
  visionLevel: VisionLevelEnum.optional(),
  allergies: z.string().trim().nullable().optional(),
  chronicDiseases: z.string().trim().nullable().optional(),
  isRegisteredInAladaEmergency: z.boolean().optional(),
  personalDoctorId: z.string().trim().nullable().optional(),
  selfiePhotoUrl: z.string().trim().max(3_500_000).nullable().optional(),
  selfiePhotoDataUrl: z.string().trim().max(3_500_000).nullable().optional(),
  coverPhotoUrl: z.string().trim().max(3_500_000).nullable().optional(),
  coverPhotoDataUrl: z.string().trim().max(3_500_000).nullable().optional(),
});

citizenRouter.put('/profile', validate(UpdateProfileSchema), async (req, res, next) => {
  try {
    const body = req.validated!.body as z.infer<typeof UpdateProfileSchema>;
    const existing = await prisma.patientProfile.findUnique({
      where: { userId: req.auth!.sub },
    });
    if (!existing) {
      throw HttpError.notFound('Lukmançylyk kartasy tapylmady');
    }

    const nextConsent = body.gpsConsent ?? existing.gpsConsent;
    const nextLat = nextConsent ? (body.gpsLat !== undefined ? body.gpsLat : existing.gpsLat) : null;
    const nextLng = nextConsent ? (body.gpsLng !== undefined ? body.gpsLng : existing.gpsLng) : null;

    const updated = await prisma.patientProfile.update({
      where: { id: existing.id },
      data: {
        ...(body.firstName !== undefined ? { firstName: body.firstName } : {}),
        ...(body.lastName !== undefined ? { lastName: body.lastName } : {}),
        ...(body.age !== undefined ? { age: body.age } : {}),
        ...(body.gender !== undefined ? { gender: body.gender } : {}),
        ...(body.bloodType !== undefined ? { bloodType: body.bloodType } : {}),
        ...(body.region !== undefined ? { region: body.region } : {}),
        ...(body.address !== undefined ? { address: body.address } : {}),
        gpsConsent: nextConsent,
        gpsLat: nextLat,
        gpsLng: nextLng,
        ...(body.hasDisability !== undefined ? { hasDisability: body.hasDisability } : {}),
        ...(body.disabilityLevel !== undefined ? { disabilityLevel: body.disabilityLevel } : {}),
        ...(body.visionLevel !== undefined ? { visionLevel: body.visionLevel } : {}),
        ...(body.allergies !== undefined ? { allergies: body.allergies } : {}),
        ...(body.chronicDiseases !== undefined ? { chronicDiseases: body.chronicDiseases } : {}),
        ...(body.isRegisteredInAladaEmergency !== undefined
          ? { isRegisteredInAladaEmergency: body.isRegisteredInAladaEmergency }
          : {}),
        ...(body.personalDoctorId !== undefined ? { personalDoctorId: body.personalDoctorId } : {}),
        ...(body.selfiePhotoUrl !== undefined
          ? { selfiePhotoUrl: body.selfiePhotoUrl }
          : body.selfiePhotoDataUrl !== undefined
            ? { selfiePhotoUrl: body.selfiePhotoDataUrl }
            : {}),
      },
    });

    const nextCover =
      body.coverPhotoUrl !== undefined
        ? body.coverPhotoUrl
        : body.coverPhotoDataUrl !== undefined
          ? body.coverPhotoDataUrl
          : undefined;
    if (nextCover !== undefined) {
      writeProfileCover(existing.id, nextCover);
    }
    const savedCover =
      nextCover !== undefined
        ? nextCover
        : (readProfileMediaMap()[existing.id]?.coverPhotoUrl ?? null);

    res.json({
      success: true,
      data: {
        profile: {
          ...updated,
          coverPhotoUrl: savedCover,
        },
        accessibility: computeAutoAccessibility(updated),
      },
    });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// POST /api/citizen/change-password — Citizen password update
// ---------------------------------------------------------------------------
const ChangePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Häzirki açar sözüňizi giriziň'),
  newPassword: z.string().min(6, 'Täze açar söz azyndan 6 nyşan bolmaly'),
});

citizenRouter.post(
  '/change-password',
  validate(ChangePasswordSchema),
  async (req, res, next) => {
    try {
      const body = req.validated!.body as z.infer<typeof ChangePasswordSchema>;
      const user = await prisma.user.findUnique({ where: { id: req.auth!.sub } });
      if (!user) {
        throw HttpError.notFound('Ulanyjy tapylmady');
      }
      const valid = await verifyPassword(body.currentPassword, user.passwordHash);
      if (!valid) {
        throw HttpError.unauthorized('Häzirki açar söz nädogry');
      }
      const nextHash = await hashPassword(body.newPassword);
      await prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: nextHash },
      });
      res.json({
        success: true,
        data: {
          changed: true,
          messageTk: 'Açar sözüňiz üstünlikli çalşyryldy.',
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

// ---------------------------------------------------------------------------
// DELETE /api/citizen/account — Citizen self-service account deletion/deactivation
// ---------------------------------------------------------------------------
citizenRouter.delete('/account', async (req, res, next) => {
  try {
    const userId = req.auth!.sub;
    await prisma.user.update({
      where: { id: userId },
      data: { isActive: false },
    });
    res.json({
      success: true,
      data: {
        deleted: true,
        messageTk: 'Hasabyňyz üstünlikli pozuldy.',
      },
    });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// GET, POST & PATCH /api/citizen/wards — Hossarlyk edýän adamlaryňyz
// ---------------------------------------------------------------------------
citizenRouter.get('/wards', async (req, res, next) => {
  try {
    const wards = await prisma.wardDependent.findMany({
      where: { guardianUserId: req.auth!.sub },
      orderBy: { createdAt: 'desc' },
      include: {
        wardProfile: {
          include: {
            telemetry: { orderBy: { recordedAt: 'desc' }, take: 5 },
            emergencyCalls: {
              where: { status: { in: [...ACTIVE_EMERGENCY_STATUSES] } },
              orderBy: { createdAt: 'desc' },
              take: 1,
            },
          },
        },
      },
    });

    res.json({ success: true, data: { wards } });
  } catch (err) {
    next(err);
  }
});

const CreateWardSchema = z.object({
  firstName: z.string().trim().min(1, 'Hossarlykdaky adamyň adyny giriziň'),
  lastName: z.string().trim().min(1, 'Familiýasyny giriziň'),
  age: z.coerce.number().int().min(0).max(125),
  gender: GenderEnum,
  bloodType: BloodTypeEnum,
  region: RegionEnum,
  relation: z.string().trim().min(1, 'Garyndaşlyk derejesini görkeziň (meselem: Ejesi, Atasy)'),
  address: z.string().trim().optional().nullable(),
  gpsConsent: z.boolean().default(true),
  gpsLat: z.coerce.number().min(-90).max(90).optional().nullable(),
  gpsLng: z.coerce.number().min(-180).max(180).optional().nullable(),
  hasDisability: z.boolean().default(false),
  disabilityLevel: DisabilityLevelEnum.default(DisabilityLevel.NONE),
  visionLevel: VisionLevelEnum.default(VisionLevel.GOOD),
  allergies: z.string().trim().optional().nullable(),
  chronicDiseases: z.string().trim().optional().nullable(),
  isElderlyPriority: z.boolean().optional(),
  watchDeviceId: z.string().trim().min(2).optional().nullable(),
  bpThresholdSys: z.coerce.number().int().min(110).max(240).default(155),
  bpThresholdDia: z.coerce.number().int().min(65).max(150).default(95),
});

citizenRouter.post('/wards', validate(CreateWardSchema), async (req, res, next) => {
  try {
    const body = req.validated!.body as z.infer<typeof CreateWardSchema>;

    if (body.watchDeviceId) {
      const existingWatch = await prisma.wardDependent.findUnique({
        where: { watchDeviceId: body.watchDeviceId },
      });
      if (existingWatch) {
        throw HttpError.conflict('Bu Alada Watch enjamy eýýäm başga hasaba birikdirilen');
      }
    }

    const created = await prisma.$transaction(async (tx) => {
      const wardProfile = await tx.patientProfile.create({
        data: {
          firstName: body.firstName,
          lastName: body.lastName,
          age: body.age,
          gender: body.gender,
          bloodType: body.bloodType,
          region: body.region,
          address: body.address ?? null,
          gpsConsent: body.gpsConsent,
          gpsLat: body.gpsConsent ? (body.gpsLat ?? null) : null,
          gpsLng: body.gpsConsent ? (body.gpsLng ?? null) : null,
          hasDisability: body.hasDisability || body.disabilityLevel !== DisabilityLevel.NONE,
          disabilityLevel: body.disabilityLevel,
          visionLevel: body.visionLevel,
          allergies: body.allergies ?? null,
          chronicDiseases: body.chronicDiseases ?? null,
          isRegisteredInAladaEmergency: true,
        },
      });

      return tx.wardDependent.create({
        data: {
          guardianUserId: req.auth!.sub,
          wardProfileId: wardProfile.id,
          relation: body.relation,
          isElderlyPriority: body.isElderlyPriority ?? body.age >= 60,
          watchDeviceId: body.watchDeviceId ?? null,
          bpThresholdSys: body.bpThresholdSys,
          bpThresholdDia: body.bpThresholdDia,
        },
        include: { wardProfile: true },
      });
    });

    res.status(201).json({ success: true, data: { ward: created } });
  } catch (err) {
    next(err);
  }
});

const UpdateWardSchema = z.object({
  relation: z.string().trim().min(1).optional(),
  isElderlyPriority: z.boolean().optional(),
  watchDeviceId: z.string().trim().min(2).nullable().optional(),
  bpThresholdSys: z.coerce.number().int().min(110).max(240).optional(),
  bpThresholdDia: z.coerce.number().int().min(65).max(150).optional(),
  gpsConsent: z.boolean().optional(),
  gpsLat: z.coerce.number().min(-90).max(90).nullable().optional(),
  gpsLng: z.coerce.number().min(-180).max(180).nullable().optional(),
});

citizenRouter.patch('/wards/:id', validate(UpdateWardSchema), async (req, res, next) => {
  try {
    const wardId = String(req.params.id);
    const body = req.validated!.body as z.infer<typeof UpdateWardSchema>;

    const ward = await prisma.wardDependent.findFirst({
      where: { id: wardId, guardianUserId: req.auth!.sub },
      include: { wardProfile: true },
    });
    if (!ward) {
      throw HttpError.notFound('Hossarlyk ýazgysy tapylmady');
    }

    if (body.watchDeviceId !== undefined && body.watchDeviceId !== ward.watchDeviceId && body.watchDeviceId !== null) {
      const taken = await prisma.wardDependent.findUnique({
        where: { watchDeviceId: body.watchDeviceId },
      });
      if (taken) {
        throw HttpError.conflict('Bu Alada Watch enjamy eýýäm birikdirilen');
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (body.gpsConsent !== undefined || body.gpsLat !== undefined || body.gpsLng !== undefined) {
        const nextConsent = body.gpsConsent ?? ward.wardProfile.gpsConsent;
        await tx.patientProfile.update({
          where: { id: ward.wardProfileId },
          data: {
            gpsConsent: nextConsent,
            gpsLat: nextConsent ? (body.gpsLat ?? ward.wardProfile.gpsLat) : null,
            gpsLng: nextConsent ? (body.gpsLng ?? ward.wardProfile.gpsLng) : null,
          },
        });
      }

      return tx.wardDependent.update({
        where: { id: ward.id },
        data: {
          ...(body.relation !== undefined ? { relation: body.relation } : {}),
          ...(body.isElderlyPriority !== undefined
            ? { isElderlyPriority: body.isElderlyPriority }
            : {}),
          ...(body.watchDeviceId !== undefined ? { watchDeviceId: body.watchDeviceId } : {}),
          ...(body.bpThresholdSys !== undefined ? { bpThresholdSys: body.bpThresholdSys } : {}),
          ...(body.bpThresholdDia !== undefined ? { bpThresholdDia: body.bpThresholdDia } : {}),
        },
        include: { wardProfile: true },
      });
    });

    res.json({ success: true, data: { ward: updated } });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// GET & POST /api/citizen/blood-donations — Gan donorçylygy ulgamy
// ---------------------------------------------------------------------------
citizenRouter.get('/blood-donations', async (req, res, next) => {
  try {
    const filterRegion =
      typeof req.query.region === 'string' && Object.values(Region).includes(req.query.region as Region)
        ? (req.query.region as Region)
        : undefined;
    const filterBlood =
      typeof req.query.bloodType === 'string' &&
      Object.values(BloodType).includes(req.query.bloodType as BloodType)
        ? (req.query.bloodType as BloodType)
        : undefined;

    const [myDonation, urgentDonors, hospitals] = await Promise.all([
      prisma.bloodDonation.findFirst({
        where: { donorUserId: req.auth!.sub },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.bloodDonation.findMany({
        where: {
          status: DonationStatus.ACTIVE,
          ...(filterRegion ? { region: filterRegion } : {}),
          ...(filterBlood ? { bloodType: filterBlood } : {}),
        },
        orderBy: [{ isAvailableUrgent: 'desc' }, { createdAt: 'desc' }],
        take: 40,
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
                    select: { systolicBp: true, diastolicBp: true, heartRate: true },
                  },
                },
              },
            },
          },
        },
      }),
      prisma.facility.findMany({
        where: {
          type: FacilityType.HOSPITAL,
          ...(filterRegion ? { region: filterRegion } : {}),
        },
        select: { id: true, name: true, region: true, address: true, phone: true },
        take: 10,
      }),
    ]);

    res.json({
      success: true,
      data: {
        myDonation,
        donorNetwork: urgentDonors.map((d) => {
          const pp = d.donor.patientProfile;
          const latest = pp?.telemetry?.[0];
          return {
            id: d.id,
            bloodType: d.bloodType,
            region: d.region,
            isAvailableUrgent: d.isAvailableUrgent,
            status: d.status,
            lastDonationDate: d.lastDonationDate?.toISOString() ?? null,
            donorDisplayName: pp
              ? `${pp.firstName} ${pp.lastName}`
              : 'Meýletin donor',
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
        bloodCenters: hospitals,
      },
    });
  } catch (err) {
    next(err);
  }
});

const UpsertBloodDonationSchema = z.object({
  bloodType: BloodTypeEnum,
  region: RegionEnum,
  lastDonationDate: z.string().datetime().optional().nullable(),
  isAvailableUrgent: z.boolean().default(true),
  status: DonationStatusEnum.default(DonationStatus.ACTIVE),
});

citizenRouter.post(
  '/blood-donations',
  validate(UpsertBloodDonationSchema),
  async (req, res, next) => {
    try {
      const body = req.validated!.body as z.infer<typeof UpsertBloodDonationSchema>;
      const existing = await prisma.bloodDonation.findFirst({
        where: { donorUserId: req.auth!.sub },
      });

      const parsedLastDate = body.lastDonationDate ? new Date(body.lastDonationDate) : null;

      const donation = existing
        ? await prisma.bloodDonation.update({
            where: { id: existing.id },
            data: {
              bloodType: body.bloodType,
              region: body.region,
              lastDonationDate: parsedLastDate,
              isAvailableUrgent: body.isAvailableUrgent,
              status: body.status,
            },
          })
        : await prisma.bloodDonation.create({
            data: {
              donorUserId: req.auth!.sub,
              bloodType: body.bloodType,
              region: body.region,
              lastDonationDate: parsedLastDate,
              isAvailableUrgent: body.isAvailableUrgent,
              status: body.status,
            },
          });

      res.status(existing ? 200 : 201).json({ success: true, data: { donation } });
    } catch (err) {
      next(err);
    }
  },
);

// ---------------------------------------------------------------------------
// GET & POST /api/citizen/appointments — Lukman kabul edişligine ýazylmak
// ---------------------------------------------------------------------------
citizenRouter.get('/appointments', async (req, res, next) => {
  try {
    const { allowedProfileIds } = await ensureAccessibleProfileIds(req.auth!.sub);

    const [appointments, hospitals, doctors] = await Promise.all([
      prisma.appointment.findMany({
        where: { patientProfileId: { in: [...allowedProfileIds] } },
        orderBy: [{ appointmentDate: 'asc' }, { timeSlot: 'asc' }],
        include: {
          patientProfile: { select: { id: true, firstName: true, lastName: true } },
          doctor: { select: { id: true, phone: true, email: true, specialization: true, region: true } },
          facility: { select: { id: true, name: true, region: true, address: true } },
        },
      }),
      prisma.facility.findMany({
        where: { type: FacilityType.HOSPITAL },
        orderBy: { name: 'asc' },
      }),
      prisma.user.findMany({
        where: { role: UserRole.DOCTOR, isActive: true },
        select: { id: true, phone: true, email: true, specialization: true, region: true },
        orderBy: { specialization: 'asc' },
      }),
    ]);

    res.json({
      success: true,
      data: {
        appointments,
        catalog: {
          hospitals: hospitals.map((h) => ({
            id: h.id,
            name: h.name,
            region: h.region,
            address: h.address,
            phone: h.phone,
            departments: parseJsonStringArray(h.departmentsJson),
          })),
          doctors,
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

const CreateAppointmentSchema = z.object({
  patientProfileId: z.string().trim().optional(),
  doctorId: z.string().trim().min(1, 'Lukmany saýlaň'),
  facilityId: z.string().trim().min(1, 'Keselhanany saýlaň'),
  department: z.string().trim().min(1, 'Bölümi görkeziň'),
  appointmentDate: z.string().min(8, 'Sene nädogry'),
  timeSlot: z.string().trim().regex(/^\d{2}:\d{2}$/, 'Wagt HH:MM görnüşinde bolmaly'),
  type: AppointmentTypeEnum.default(AppointmentType.IN_PERSON),
  notes: z.string().trim().optional().nullable(),
});

citizenRouter.post('/appointments', validate(CreateAppointmentSchema), async (req, res, next) => {
  try {
    const body = req.validated!.body as z.infer<typeof CreateAppointmentSchema>;
    const { ownProfileId, allowedProfileIds } = await ensureAccessibleProfileIds(req.auth!.sub);

    const targetProfileId = body.patientProfileId ?? ownProfileId;
    if (!targetProfileId || !allowedProfileIds.has(targetProfileId)) {
      throw HttpError.forbidden('Görkezilen lukmançylyk kartasyna rugsadyňyz ýok');
    }

    const doctor = await prisma.user.findFirst({
      where: { id: body.doctorId, role: UserRole.DOCTOR, isActive: true },
    });
    if (!doctor) {
      throw HttpError.notFound('Saýlanan lukman tapylmady');
    }

    const facility = await prisma.facility.findFirst({
      where: { id: body.facilityId, type: FacilityType.HOSPITAL },
    });
    if (!facility) {
      throw HttpError.notFound('Saýlanan keselhana tapylmady');
    }

    const parsedDate = new Date(body.appointmentDate);
    if (Number.isNaN(parsedDate.getTime())) {
      throw HttpError.badRequest('Kabul ediş senesi nädogry');
    }

    const appointment = await prisma.appointment.create({
      data: {
        patientProfileId: targetProfileId,
        doctorId: doctor.id,
        facilityId: facility.id,
        department: body.department,
        appointmentDate: parsedDate,
        timeSlot: body.timeSlot,
        type: body.type,
        notes: body.notes ?? null,
      },
      include: {
        patientProfile: { select: { id: true, firstName: true, lastName: true } },
        doctor: { select: { id: true, specialization: true, region: true } },
        facility: { select: { id: true, name: true, region: true, address: true } },
      },
    });

    getIO()
      ?.to(SocketRooms.user(doctor.id))
      .emit(SocketEvents.APPOINTMENT_UPDATED, {
        id: appointment.id,
        region: facility.region,
        updatedAt: appointment.updatedAt.toISOString(),
      });

    res.status(201).json({ success: true, data: { appointment } });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// GET, POST & PATCH /api/citizen/reminders — Derman ýatlatmalary
// ---------------------------------------------------------------------------
interface TakenLogEntry {
  scheduledFor: string;
  takenAt: string;
}

citizenRouter.get('/reminders', async (req, res, next) => {
  try {
    const { allowedProfileIds } = await ensureAccessibleProfileIds(req.auth!.sub);

    const reminders = await prisma.medicationReminder.findMany({
      where: { profileId: { in: [...allowedProfileIds] } },
      orderBy: { createdAt: 'desc' },
      include: {
        profile: { select: { id: true, firstName: true, lastName: true } },
      },
    });

    res.json({
      success: true,
      data: {
        reminders: reminders.map((r) => ({
          id: r.id,
          profileId: r.profileId,
          patientName: `${r.profile.firstName} ${r.profile.lastName}`.trim(),
          medicineName: r.medicineName,
          dosage: r.dosage,
          scheduleTimes: parseJsonStringArray(r.scheduleTimesJson),
          takenLogs: parseJsonArray<TakenLogEntry>(r.takenLogsJson),
          isActive: r.isActive,
          createdAt: r.createdAt.toISOString(),
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

const CreateReminderSchema = z.object({
  profileId: z.string().trim().optional(),
  medicineName: z.string().trim().min(1, 'Dermanyň adyny giriziň'),
  dosage: z.string().trim().min(1, 'Mukdaryny görkeziň (meselem: 5 mg, 1 gerdejik)'),
  scheduleTimes: z
    .array(z.string().trim().regex(/^\d{2}:\d{2}$/, 'Wagt HH:MM görnüşinde bolmaly'))
    .min(1, 'Azyndan bir kabul ediş wagtyny görkeziň'),
});

citizenRouter.post('/reminders', validate(CreateReminderSchema), async (req, res, next) => {
  try {
    const body = req.validated!.body as z.infer<typeof CreateReminderSchema>;
    const { ownProfileId, allowedProfileIds } = await ensureAccessibleProfileIds(req.auth!.sub);

    const targetProfileId = body.profileId ?? ownProfileId;
    if (!targetProfileId || !allowedProfileIds.has(targetProfileId)) {
      throw HttpError.forbidden('Bu lukmançylyk kartasy üçin ýatlatma döredip bolmaýar');
    }

    const reminder = await prisma.medicationReminder.create({
      data: {
        profileId: targetProfileId,
        medicineName: body.medicineName,
        dosage: body.dosage,
        scheduleTimesJson: JSON.stringify(body.scheduleTimes),
        takenLogsJson: '[]',
        isActive: true,
      },
      include: {
        profile: {
          select: {
            id: true,
            userId: true,
            firstName: true,
            lastName: true,
            guardianLinks: { select: { guardianUserId: true, watchDeviceId: true } },
          },
        },
      },
    });

    // Optionally emit a live `reminder:due` preview if requested by demo/mobile sync
    if (req.query.notifyNow === 'true') {
      emitReminderDue(
        {
          reminderId: reminder.id,
          profileId: reminder.profileId,
          patientName: `${reminder.profile.firstName} ${reminder.profile.lastName}`.trim(),
          medicineName: reminder.medicineName,
          dosage: reminder.dosage,
          scheduledTime: body.scheduleTimes[0],
          triggeredAt: new Date().toISOString(),
        },
        {
          patientUserId: reminder.profile.userId,
          guardianUserIds: reminder.profile.guardianLinks.map((g) => g.guardianUserId),
          watchDeviceIds: reminder.profile.guardianLinks
            .map((g) => g.watchDeviceId)
            .filter((x): x is string => Boolean(x)),
        },
      );
    }

    res.status(201).json({
      success: true,
      data: {
        reminder: {
          id: reminder.id,
          profileId: reminder.profileId,
          medicineName: reminder.medicineName,
          dosage: reminder.dosage,
          scheduleTimes: body.scheduleTimes,
          takenLogs: [],
          isActive: reminder.isActive,
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

const PatchReminderSchema = z.object({
  medicineName: z.string().trim().min(1).optional(),
  dosage: z.string().trim().min(1).optional(),
  scheduleTimes: z.array(z.string().trim().regex(/^\d{2}:\d{2}$/)).min(1).optional(),
  isActive: z.boolean().optional(),
  markTaken: z
    .object({
      scheduledFor: z.string().trim().optional(),
      takenAt: z.string().datetime().optional(),
    })
    .optional(),
});

citizenRouter.patch('/reminders/:id', validate(PatchReminderSchema), async (req, res, next) => {
  try {
    const reminderId = String(req.params.id);
    const body = req.validated!.body as z.infer<typeof PatchReminderSchema>;
    const { allowedProfileIds } = await ensureAccessibleProfileIds(req.auth!.sub);

    const existing = await prisma.medicationReminder.findUnique({
      where: { id: reminderId },
    });
    if (!existing || !allowedProfileIds.has(existing.profileId)) {
      throw HttpError.notFound('Derman ýatlatmasy tapylmady');
    }

    const currentLogs = parseJsonArray<TakenLogEntry>(existing.takenLogsJson);
    if (body.markTaken) {
      currentLogs.unshift({
        scheduledFor:
          body.markTaken.scheduledFor ??
          new Date().toISOString().slice(11, 16),
        takenAt: body.markTaken.takenAt ?? new Date().toISOString(),
      });
    }

    const updated = await prisma.medicationReminder.update({
      where: { id: existing.id },
      data: {
        ...(body.medicineName !== undefined ? { medicineName: body.medicineName } : {}),
        ...(body.dosage !== undefined ? { dosage: body.dosage } : {}),
        ...(body.scheduleTimes !== undefined
          ? { scheduleTimesJson: JSON.stringify(body.scheduleTimes) }
          : {}),
        ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
        ...(body.markTaken ? { takenLogsJson: JSON.stringify(currentLogs.slice(0, 60)) } : {}),
      },
    });

    res.json({
      success: true,
      data: {
        reminder: {
          id: updated.id,
          profileId: updated.profileId,
          medicineName: updated.medicineName,
          dosage: updated.dosage,
          scheduleTimes: parseJsonStringArray(updated.scheduleTimesJson),
          takenLogs: parseJsonArray<TakenLogEntry>(updated.takenLogsJson),
          isActive: updated.isActive,
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// POST /api/citizen/reminders/:id/trigger-demo — Demo due + 15s Guardian Escalation
// ---------------------------------------------------------------------------
const TriggerReminderDemoSchema = z.object({
  scheduledTime: z.string().trim().optional(),
  escalationDelayMs: z.coerce.number().int().min(1000).max(1800000).optional(),
});

citizenRouter.post(
  '/reminders/:id/trigger-demo',
  validate(TriggerReminderDemoSchema),
  async (req, res, next) => {
    try {
      const reminderId = String(req.params.id);
      const body = req.validated!.body as z.infer<typeof TriggerReminderDemoSchema>;
      const { allowedProfileIds } = await ensureAccessibleProfileIds(req.auth!.sub);

      const existing = await prisma.medicationReminder.findUnique({
        where: { id: reminderId },
        select: { id: true, profileId: true },
      });
      if (!existing || !allowedProfileIds.has(existing.profileId)) {
        throw HttpError.notFound('Derman ýatlatmasy tapylmady');
      }

      const result = await triggerMedicationReminderDue(reminderId, {
        scheduledTime: body.scheduledTime,
        demoMode: true,
        escalationDelayMs: body.escalationDelayMs,
      });

      res.json({
        success: true,
        data: result,
      });
    } catch (err) {
      next(err);
    }
  },
);
