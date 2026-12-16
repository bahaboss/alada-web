import { Router } from 'express';
import { z } from 'zod';
import { BLOOD_TYPE_LABELS, Gender, REGION_LABELS, Region, UserRole } from '@alada/shared';
import { prisma } from '../lib/prisma.js';
import { recordAuditLog } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { HttpError } from '../utils/http-error.js';

export const citizenRegistryRouter = Router();

const DEFAULT_ETRAPS_BY_REGION: Record<Region, readonly string[]> = {
  ASHGABAT: ['Köpetdag etraby', 'Bagtyýarlyk etraby', 'Berkararlyk etraby', 'Büzmeýin etraby'],
  ARKADAG: ['Kärizek etraby', 'Gorjaw etraby'],
  AHAL: ['Gökdepe etraby', 'Ak bugdaý etraby', 'Kaka etraby', 'Tejen etraby'],
  BALKAN: ['Türkmenbaşy etraby', 'Balkanabat şäheri', 'Bereket etraby', 'Gyzylarbat etraby'],
  DASHOGUZ: ['Daşoguz şäheri', 'Köneürgenç etraby', 'Akdepe etraby', 'Boldumsaz etraby'],
  LEBAP: ['Türkmenabat şäheri', 'Kerki etraby', 'Çärjew etraby', 'Dänew etraby'],
  MARY: ['Mary şäheri', 'Baýramaly etraby', 'Murgap etraby', 'Ýolöten etraby'],
};

const PASSPORT_PREFIX_BY_REGION: Record<Region, string> = {
  ASHGABAT: 'I-AŞ',
  ARKADAG: 'I-AR',
  AHAL: 'I-AH',
  BALKAN: 'I-BN',
  DASHOGUZ: 'I-DZ',
  LEBAP: 'I-LB',
  MARY: 'I-MR',
};

let demoSeedChecked = false;

/**
 * Idempotently enriches existing demo PatientProfiles with synthetic Turkmen
 * district (etrap), maritalStatus, healthBookNumber, passportNumber,
 * vaccination history (Priwiwka), and epidemic history so Admin & Doctor CRM
 * panels are immediately rich and ready for presentation.
 */
async function ensureCitizenRegistryDemoData(): Promise<void> {
  if (demoSeedChecked) return;
  demoSeedChecked = true;

  try {
    const existingVaccCount = await prisma.vaccinationRecord.count();
    const profiles = await prisma.patientProfile.findMany({
      orderBy: { createdAt: 'asc' },
      take: 30,
    });

    for (let i = 0; i < profiles.length; i += 1) {
      const p = profiles[i];
      const etraps = DEFAULT_ETRAPS_BY_REGION[p.region] ?? ['Merkezi etrap'];
      const chosenEtrap = p.district ?? etraps[i % etraps.length];
      const marital =
        p.age >= 26
          ? 'MARRIED'
          : p.gender === Gender.FEMALE
            ? 'SINGLE_FEMALE'
            : 'SINGLE_MALE';
      const passport =
        p.passportNumber ??
        `${PASSPORT_PREFIX_BY_REGION[p.region]} ${String(410200 + i * 137).slice(0, 6)}`;
      const healthBook =
        p.healthBookNumber ?? `SD-2026-${String(1040 + i * 19).padStart(5, '0')}`;

      if (!p.district || !p.healthBookNumber || !p.passportNumber) {
        await prisma.patientProfile.update({
          where: { id: p.id },
          data: {
            district: chosenEtrap,
            maritalStatus: marital,
            passportNumber: passport,
            biometricVerified: i % 3 !== 2,
            healthBookNumber: healthBook,
            healthCardStatus: i % 4 === 3 ? 'NEEDS_CHECKUP' : 'ACTIVE',
          },
        });
      }

      if (existingVaccCount === 0) {
        const tookFlu = i % 3 !== 1;
        await prisma.vaccinationRecord.createMany({
          data: [
            {
              profileId: p.id,
              vaccineName: 'BCG (Inçekesele garşy)',
              doseNumber: 'Esasy doza',
              status: 'TAKEN',
              administeredAt: new Date(Date.now() - 365 * 24 * 3600 * 1000 * 5),
              clinicName: `${REGION_LABELS[p.region]} 1-nji Saglyk öýi`,
              administeredBy: 'Dr. A. Saparowa',
              notes: 'Planlaýyn milli sanjym tertibi boýunça',
            },
            {
              profileId: p.id,
              vaccineName: 'Möwsümleýin Gripp (2026)',
              doseNumber: '1-nji doza',
              status: tookFlu ? 'TAKEN' : 'NOT_TAKEN',
              administeredAt: tookFlu ? new Date(Date.now() - 45 * 24 * 3600 * 1000) : null,
              nextDueDate: !tookFlu ? new Date(Date.now() + 14 * 24 * 3600 * 1000) : null,
              clinicName: `${chosenEtrap} Saglyk öýi`,
              administeredBy: tookFlu ? 'Dr. M. Berdiýew' : null,
              notes: tookFlu ? 'Gowy geçirildi, reaksiýa ýok' : 'Heniz priwiwka almady — çagyryş iberildi',
            },
            {
              profileId: p.id,
              vaccineName: 'Gepatit B',
              doseNumber: '3-nji doza (Doly kurs)',
              status: i % 4 === 0 ? 'SCHEDULED' : 'TAKEN',
              administeredAt: i % 4 === 0 ? null : new Date(Date.now() - 210 * 24 * 3600 * 1000),
              nextDueDate: i % 4 === 0 ? new Date(Date.now() + 20 * 24 * 3600 * 1000) : null,
              clinicName: `${REGION_LABELS[p.region]} Poliklinikasy`,
            },
          ],
        });

        // Seed synthetic epidemic history on a subset of citizens
        if (i % 2 === 0) {
          const isActive = i % 6 === 0;
          const isQuarantine = i % 6 === 2;
          await prisma.epidemicRecord.create({
            data: {
              profileId: p.id,
              diseaseName:
                i % 3 === 0
                  ? 'Möwsümleýin Gripp A (H1N1)'
                  : i % 3 === 1
                    ? 'Ýokary dem alyş ýokanjy (ORWI)'
                    : 'Gyzamyk (Gözegçilik)',
              region: p.region,
              district: chosenEtrap,
              status: isActive ? 'ACTIVE_TREATMENT' : isQuarantine ? 'QUARANTINE' : 'RECOVERED',
              severity: isActive ? 'HIGH' : isQuarantine ? 'MODERATE' : 'LOW',
              diagnosedAt: new Date(Date.now() - (isActive ? 4 : isQuarantine ? 7 : 65) * 24 * 3600 * 1000),
              recoveredAt: !isActive && !isQuarantine ? new Date(Date.now() - 55 * 24 * 3600 * 1000) : null,
              notes: isActive
                ? 'Öý şertlerinde lukman gözegçiliginde bejergi alýar.'
                : isQuarantine
                  ? '7 günlük epidemiologiki öý karantini.'
                  : 'Doly sagaldy, kliniki barlag arassa.',
              recordedBy: 'ALADA Epidemiologiýa Merkezi',
            },
          });
        }
      }
    }
  } catch {
    // Allow retry if initial seed failed
    demoSeedChecked = false;
  }
}

function assertRegionAccess(reqRole: UserRole, reqRegion: Region, targetRegion: Region): void {
  if (reqRole === UserRole.DOCTOR && targetRegion !== reqRegion) {
    throw HttpError.forbidden(
      'Lukman diňe öz welaýatyndaky raýatlaryň şahsy kartasyna we taryhyna girip bilýär',
    );
  }
}

// ---------------------------------------------------------------------------
// 1. GET /citizens — Filterable Citizen Registry + Vaccination & Epidemic Stats
// ---------------------------------------------------------------------------
citizenRegistryRouter.get('/citizens', async (req, res, next) => {
  try {
    await ensureCitizenRegistryDemoData();

    const isDoctor = req.auth!.role === UserRole.DOCTOR;
    const doctorRegion = req.auth!.region;

    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const regionQuery =
      typeof req.query.region === 'string' && Object.values(Region).includes(req.query.region as Region)
        ? (req.query.region as Region)
        : undefined;
    const effectiveRegion = isDoctor ? doctorRegion : regionQuery;

    const districtQuery =
      typeof req.query.district === 'string' ? req.query.district.trim().toLowerCase() : '';
    const maritalQuery =
      typeof req.query.maritalStatus === 'string' ? req.query.maritalStatus.trim() : '';
    const vaccineFilter =
      typeof req.query.vaccineStatus === 'string' ? req.query.vaccineStatus.trim() : 'ALL';
    const epidemicFilter =
      typeof req.query.epidemicStatus === 'string' ? req.query.epidemicStatus.trim() : 'ALL';

    const profiles = await prisma.patientProfile.findMany({
      where: {
        ...(effectiveRegion ? { region: effectiveRegion } : {}),
      },
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { id: true, phone: true, email: true, role: true, isActive: true } },
        vaccinations: { orderBy: { createdAt: 'desc' } },
        epidemicRecords: { orderBy: { diagnosedAt: 'desc' } },
      },
    });

    const enriched = profiles.map((p) => {
      const takenCount = p.vaccinations.filter((v) => v.status === 'TAKEN').length;
      const notTakenCount = p.vaccinations.filter((v) => v.status === 'NOT_TAKEN').length;
      const scheduledCount = p.vaccinations.filter((v) => v.status === 'SCHEDULED').length;
      const hasUnvaccinated = notTakenCount > 0 || p.vaccinations.length === 0;
      const latestEpidemic = p.epidemicRecords[0] ?? null;

      return {
        id: p.id,
        firstName: p.firstName,
        lastName: p.lastName,
        fullName: `${p.firstName} ${p.lastName}`.trim(),
        age: p.age,
        gender: p.gender,
        bloodType: p.bloodType,
        bloodTypeLabel: BLOOD_TYPE_LABELS[p.bloodType],
        region: p.region,
        regionLabelTk: REGION_LABELS[p.region],
        district: p.district ?? 'Görkezilmedik',
        address: p.address,
        maritalStatus: p.maritalStatus,
        passportNumber: p.passportNumber,
        biometricVerified: p.biometricVerified,
        passportPhotoUrl: p.passportPhotoUrl,
        selfiePhotoUrl: p.selfiePhotoUrl,
        healthBookNumber: p.healthBookNumber,
        healthCardStatus: p.healthCardStatus,
        allergies: p.allergies,
        chronicDiseases: p.chronicDiseases,
        phone: p.user?.phone ?? null,
        email: p.user?.email ?? null,
        vaccinationSummary: {
          total: p.vaccinations.length,
          takenCount,
          notTakenCount,
          scheduledCount,
          overallStatus: hasUnvaccinated ? 'NOT_TAKEN' : 'TAKEN',
        },
        epidemicSummary: {
          total: p.epidemicRecords.length,
          latestDisease: latestEpidemic?.diseaseName ?? null,
          latestStatus: latestEpidemic?.status ?? 'NONE',
        },
        vaccinations: p.vaccinations,
        epidemicRecords: p.epidemicRecords,
      };
    });

    // Global / regional summary stats (computed before search/status narrow filters)
    const districtMap = new Map<string, { total: number; vaccinated: number; activeEpidemic: number }>();
    const diseaseMap = new Map<string, number>();

    for (const c of enriched) {
      const dKey = `${c.regionLabelTk} — ${c.district}`;
      const prev = districtMap.get(dKey) ?? { total: 0, vaccinated: 0, activeEpidemic: 0 };
      prev.total += 1;
      if (c.vaccinationSummary.overallStatus === 'TAKEN') prev.vaccinated += 1;
      if (
        c.epidemicSummary.latestStatus === 'ACTIVE_TREATMENT' ||
        c.epidemicSummary.latestStatus === 'QUARANTINE'
      ) {
        prev.activeEpidemic += 1;
      }
      districtMap.set(dKey, prev);

      for (const ep of c.epidemicRecords) {
        diseaseMap.set(ep.diseaseName, (diseaseMap.get(ep.diseaseName) ?? 0) + 1);
      }
    }

    const filtered = enriched.filter((c) => {
      if (search) {
        const hay = [
          c.fullName,
          c.passportNumber ?? '',
          c.healthBookNumber ?? '',
          c.phone ?? '',
          c.district,
          c.regionLabelTk,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(search)) return false;
      }
      if (districtQuery && !c.district.toLowerCase().includes(districtQuery)) return false;
      if (maritalQuery && maritalQuery !== 'ALL' && c.maritalStatus !== maritalQuery) return false;
      if (vaccineFilter === 'TAKEN' && c.vaccinationSummary.overallStatus !== 'TAKEN') return false;
      if (vaccineFilter === 'NOT_TAKEN' && c.vaccinationSummary.overallStatus !== 'NOT_TAKEN') return false;
      if (epidemicFilter !== 'ALL' && c.epidemicSummary.latestStatus !== epidemicFilter) return false;
      return true;
    });

    res.json({
      success: true,
      data: {
        scope: {
          role: req.auth!.role,
          lockedRegion: isDoctor ? doctorRegion : null,
          lockedRegionLabelTk: isDoctor ? REGION_LABELS[doctorRegion] : null,
        },
        stats: {
          totalCitizens: enriched.length,
          biometricVerifiedCount: enriched.filter((c) => c.biometricVerified).length,
          vaccinatedCount: enriched.filter((c) => c.vaccinationSummary.overallStatus === 'TAKEN').length,
          unvaccinatedCount: enriched.filter((c) => c.vaccinationSummary.overallStatus === 'NOT_TAKEN').length,
          activeEpidemicCount: enriched.filter(
            (c) => c.epidemicSummary.latestStatus === 'ACTIVE_TREATMENT',
          ).length,
          quarantineCount: enriched.filter(
            (c) => c.epidemicSummary.latestStatus === 'QUARANTINE',
          ).length,
          byDistrict: [...districtMap.entries()].map(([label, v]) => ({ label, ...v })),
          byDisease: [...diseaseMap.entries()]
            .map(([diseaseName, count]) => ({ diseaseName, count }))
            .sort((a, b) => b.count - a.count),
        },
        citizens: filtered,
      },
    });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// 2. PATCH /citizens/:profileId — Update Etrap, Marital Status, Health Book, Passport
// ---------------------------------------------------------------------------
const UpdateCitizenProfileSchema = z.object({
  district: z.string().trim().max(120).optional().nullable(),
  maritalStatus: z
    .enum(['MARRIED', 'SINGLE_MALE', 'SINGLE_FEMALE', 'DIVORCED', 'WIDOWED'])
    .optional(),
  healthBookNumber: z.string().trim().max(60).optional().nullable(),
  healthCardStatus: z.enum(['ACTIVE', 'NEEDS_CHECKUP', 'EXPIRED']).optional(),
  passportNumber: z.string().trim().max(40).optional().nullable(),
  biometricVerified: z.boolean().optional(),
  allergies: z.string().trim().max(400).optional().nullable(),
  chronicDiseases: z.string().trim().max(400).optional().nullable(),
});

citizenRegistryRouter.patch(
  '/citizens/:profileId',
  validate(UpdateCitizenProfileSchema),
  async (req, res, next) => {
    try {
      const profileId = String(req.params.profileId);
      const existing = await prisma.patientProfile.findUnique({ where: { id: profileId } });
      if (!existing) throw HttpError.notFound('Raýatyň şahsy kartasy tapylmady');

      assertRegionAccess(req.auth!.role, req.auth!.region, existing.region);
      const body = req.validated!.body as z.infer<typeof UpdateCitizenProfileSchema>;

      const updated = await prisma.patientProfile.update({
        where: { id: profileId },
        data: {
          ...(body.district !== undefined ? { district: body.district } : {}),
          ...(body.maritalStatus !== undefined ? { maritalStatus: body.maritalStatus } : {}),
          ...(body.healthBookNumber !== undefined ? { healthBookNumber: body.healthBookNumber } : {}),
          ...(body.healthCardStatus !== undefined ? { healthCardStatus: body.healthCardStatus } : {}),
          ...(body.passportNumber !== undefined
            ? { passportNumber: body.passportNumber?.toUpperCase() ?? null }
            : {}),
          ...(body.biometricVerified !== undefined ? { biometricVerified: body.biometricVerified } : {}),
          ...(body.allergies !== undefined ? { allergies: body.allergies } : {}),
          ...(body.chronicDiseases !== undefined ? { chronicDiseases: body.chronicDiseases } : {}),
        },
      });

      await recordAuditLog({
        actorUserId: req.auth!.sub,
        action: 'CITIZEN_REGISTRY_UPDATED',
        targetEntity: 'PatientProfile',
        targetId: profileId,
        details: body,
      });

      res.json({ success: true, data: { profile: updated } });
    } catch (err) {
      next(err);
    }
  },
);

// ---------------------------------------------------------------------------
// 3. POST /citizens/:profileId/vaccinations & PATCH /vaccinations/:id
// ---------------------------------------------------------------------------
const CreateVaccinationSchema = z.object({
  vaccineName: z.string().trim().min(2, 'Priwiwkanyň adyny giriziň').max(140),
  doseNumber: z.string().trim().max(60).default('1-nji doza'),
  status: z.enum(['TAKEN', 'NOT_TAKEN', 'SCHEDULED']).default('TAKEN'),
  administeredAt: z.string().datetime().optional().nullable(),
  nextDueDate: z.string().datetime().optional().nullable(),
  clinicName: z.string().trim().max(160).optional().nullable(),
  notes: z.string().trim().max(400).optional().nullable(),
});

citizenRegistryRouter.post(
  '/citizens/:profileId/vaccinations',
  validate(CreateVaccinationSchema),
  async (req, res, next) => {
    try {
      const profileId = String(req.params.profileId);
      const profile = await prisma.patientProfile.findUnique({ where: { id: profileId } });
      if (!profile) throw HttpError.notFound('Raýat tapylmady');

      assertRegionAccess(req.auth!.role, req.auth!.region, profile.region);
      const body = req.validated!.body as z.infer<typeof CreateVaccinationSchema>;

      const record = await prisma.vaccinationRecord.create({
        data: {
          profileId,
          vaccineName: body.vaccineName,
          doseNumber: body.doseNumber,
          status: body.status,
          administeredAt:
            body.status === 'TAKEN'
              ? body.administeredAt
                ? new Date(body.administeredAt)
                : new Date()
              : null,
          nextDueDate: body.nextDueDate ? new Date(body.nextDueDate) : null,
          clinicName: body.clinicName ?? `${REGION_LABELS[profile.region]} Saglyk öýi`,
          administeredBy: req.auth!.role === UserRole.DOCTOR ? 'Lukman CRM' : 'Super Admin',
          notes: body.notes ?? null,
        },
      });

      await recordAuditLog({
        actorUserId: req.auth!.sub,
        action: 'VACCINATION_RECORD_CREATED',
        targetEntity: 'VaccinationRecord',
        targetId: record.id,
        details: { profileId, vaccineName: record.vaccineName, status: record.status },
      });

      res.status(201).json({ success: true, data: { vaccination: record } });
    } catch (err) {
      next(err);
    }
  },
);

const UpdateVaccinationStatusSchema = z.object({
  status: z.enum(['TAKEN', 'NOT_TAKEN', 'SCHEDULED']),
  notes: z.string().trim().max(400).optional().nullable(),
});

citizenRegistryRouter.patch(
  '/vaccinations/:id',
  validate(UpdateVaccinationStatusSchema),
  async (req, res, next) => {
    try {
      const id = String(req.params.id);
      const existing = await prisma.vaccinationRecord.findUnique({
        where: { id },
        include: { profile: { select: { region: true } } },
      });
      if (!existing) throw HttpError.notFound('Priwiwka ýazgysy tapylmady');

      assertRegionAccess(req.auth!.role, req.auth!.region, existing.profile.region);
      const body = req.validated!.body as z.infer<typeof UpdateVaccinationStatusSchema>;

      const updated = await prisma.vaccinationRecord.update({
        where: { id },
        data: {
          status: body.status,
          administeredAt: body.status === 'TAKEN' ? new Date() : null,
          ...(body.notes !== undefined ? { notes: body.notes } : {}),
        },
      });

      res.json({ success: true, data: { vaccination: updated } });
    } catch (err) {
      next(err);
    }
  },
);

// ---------------------------------------------------------------------------
// 4. POST /citizens/:profileId/epidemics & PATCH /epidemics/:id
// ---------------------------------------------------------------------------
const CreateEpidemicSchema = z.object({
  diseaseName: z.string().trim().min(2, 'Epidemiýa keseliniň adyny giriziň').max(140),
  district: z.string().trim().max(120).optional().nullable(),
  status: z.enum(['RECOVERED', 'ACTIVE_TREATMENT', 'QUARANTINE', 'OBSERVATION']).default('ACTIVE_TREATMENT'),
  severity: z.enum(['LOW', 'MODERATE', 'HIGH']).default('MODERATE'),
  diagnosedAt: z.string().datetime().optional().nullable(),
  notes: z.string().trim().max(400).optional().nullable(),
});

citizenRegistryRouter.post(
  '/citizens/:profileId/epidemics',
  validate(CreateEpidemicSchema),
  async (req, res, next) => {
    try {
      const profileId = String(req.params.profileId);
      const profile = await prisma.patientProfile.findUnique({ where: { id: profileId } });
      if (!profile) throw HttpError.notFound('Raýat tapylmady');

      assertRegionAccess(req.auth!.role, req.auth!.region, profile.region);
      const body = req.validated!.body as z.infer<typeof CreateEpidemicSchema>;

      const record = await prisma.epidemicRecord.create({
        data: {
          profileId,
          diseaseName: body.diseaseName,
          region: profile.region,
          district: body.district ?? profile.district ?? null,
          status: body.status,
          severity: body.severity,
          diagnosedAt: body.diagnosedAt ? new Date(body.diagnosedAt) : new Date(),
          recoveredAt: body.status === 'RECOVERED' ? new Date() : null,
          notes: body.notes ?? null,
          recordedBy: req.auth!.role === UserRole.DOCTOR ? 'Lukman CRM' : 'Super Admin',
        },
      });

      await recordAuditLog({
        actorUserId: req.auth!.sub,
        action: 'EPIDEMIC_RECORD_CREATED',
        targetEntity: 'EpidemicRecord',
        targetId: record.id,
        details: { profileId, diseaseName: record.diseaseName, status: record.status },
      });

      res.status(201).json({ success: true, data: { epidemic: record } });
    } catch (err) {
      next(err);
    }
  },
);

const UpdateEpidemicStatusSchema = z.object({
  status: z.enum(['RECOVERED', 'ACTIVE_TREATMENT', 'QUARANTINE', 'OBSERVATION']),
});

citizenRegistryRouter.patch(
  '/epidemics/:id',
  validate(UpdateEpidemicStatusSchema),
  async (req, res, next) => {
    try {
      const id = String(req.params.id);
      const existing = await prisma.epidemicRecord.findUnique({
        where: { id },
        include: { profile: { select: { region: true } } },
      });
      if (!existing) throw HttpError.notFound('Epidemiýa ýazgysy tapylmady');

      assertRegionAccess(req.auth!.role, req.auth!.region, existing.profile.region);
      const { status } = req.validated!.body as z.infer<typeof UpdateEpidemicStatusSchema>;

      const updated = await prisma.epidemicRecord.update({
        where: { id },
        data: {
          status,
          recoveredAt: status === 'RECOVERED' ? new Date() : null,
        },
      });

      res.json({ success: true, data: { epidemic: updated } });
    } catch (err) {
      next(err);
    }
  },
);
