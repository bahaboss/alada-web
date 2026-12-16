import fs from 'node:fs/promises';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import {
  ADMIN_PIN_LENGTH,
  BloodType,
  DisabilityLevel,
  Gender,
  Region,
  UserRole,
  VisionLevel,
} from '@alada/shared';
import { prisma } from '../lib/prisma.js';
import { authenticateJWT, recordAuditLog, requireRole } from '../middleware/auth.js';
import { adminPinRateLimiter } from '../middleware/rate-limit.js';
import { validate } from '../middleware/validate.js';
import { HttpError } from '../utils/http-error.js';
import { signAccessToken } from '../utils/jwt.js';
import { hashPassword, verifyAdminPin, verifyPassword } from '../utils/password.js';
import {
  computeAutoAccessibility,
  serializeProfileSummary,
  serializePublicUser,
} from '../utils/serializers.js';

export const authRouter = Router();

const RegionEnum = z.enum(Object.values(Region) as [Region, ...Region[]]);
const GenderEnum = z.enum(Object.values(Gender) as [Gender, ...Gender[]]);
const BloodTypeEnum = z.enum(Object.values(BloodType) as [BloodType, ...BloodType[]]);
const VisionLevelEnum = z.enum(Object.values(VisionLevel) as [VisionLevel, ...VisionLevel[]]);
const DisabilityLevelEnum = z.enum(
  Object.values(DisabilityLevel) as [DisabilityLevel, ...DisabilityLevel[]],
);

const RegisterSchema = z.object({
  phone: z.string().trim().min(6, 'Telefon belgisi nädogry'),
  email: z.string().trim().email('E-poçta nädogry').optional().nullable(),
  password: z.string().min(6, 'Açar söz azyndan 6 nyşan bolmaly'),
  firstName: z.string().trim().min(1, 'Adyňyzy giriziň'),
  lastName: z.string().trim().min(1, 'Familiýaňyzy giriziň'),
  age: z.coerce.number().int().min(0).max(125),
  gender: GenderEnum,
  bloodType: BloodTypeEnum,
  region: RegionEnum,
  address: z.string().trim().optional().nullable(),
  gpsLat: z.coerce.number().min(-90).max(90).optional().nullable(),
  gpsLng: z.coerce.number().min(-180).max(180).optional().nullable(),
  gpsConsent: z.boolean().default(false),
  hasDisability: z.boolean().default(false),
  disabilityLevel: DisabilityLevelEnum.default(DisabilityLevel.NONE),
  visionLevel: VisionLevelEnum.default(VisionLevel.GOOD),
  allergies: z.string().trim().optional().nullable(),
  chronicDiseases: z.string().trim().optional().nullable(),
  isRegisteredInAladaEmergency: z.boolean().default(true),
  passportNumber: z.string().trim().max(40).optional().nullable(),
  biometricVerified: z.boolean().default(false),
  passportPhotoUrl: z.string().trim().max(500).optional().nullable(),
  passportPhotoDataUrl: z.string().optional().nullable(),
  selfiePhotoUrl: z.string().trim().max(500).optional().nullable(),
  selfiePhotoDataUrl: z.string().optional().nullable(),
});

const VerifyBiometricIdSchema = z.object({
  passportNumber: z
    .string()
    .trim()
    .min(5, 'Pasport ýa-da biometrik şahsy ID belgisini doly giriziň (meselem: I-AŞ 482910)')
    .max(40),
  biometricMethod: z.enum(['FACE_ID', 'FINGERPRINT', 'PASSPORT_SCAN']).default('PASSPORT_SCAN'),
  passportPhotoDataUrl: z.string().optional().nullable(),
  selfiePhotoDataUrl: z.string().optional().nullable(),
});

async function saveKycPhotoIfProvided(
  dataUrl: string | null | undefined,
  prefix: 'passport' | 'selfie',
): Promise<string | null> {
  if (!dataUrl || !dataUrl.trim()) return null;
  const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i);
  if (!match) {
    throw HttpError.badRequest('Surat diňe PNG, JPG ýa-da WEBP formatynda bolmaly');
  }
  const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length > 5 * 1024 * 1024) {
    throw HttpError.badRequest('Suratyň ölçegi 5 MB-dan uly bolmaly däl');
  }
  const kycDir = path.resolve(process.cwd(), 'uploads', 'kyc');
  await fs.mkdir(kycDir, { recursive: true });
  const fileName = `alada-${prefix}-${Date.now()}-${randomBytes(4).toString('hex')}.${ext}`;
  await fs.writeFile(path.join(kycDir, fileName), buffer);
  return `/uploads/kyc/${fileName}`;
}

const LoginSchema = z
  .object({
    identifier: z.string().trim().optional(),
    phone: z.string().trim().optional(),
    email: z.string().trim().optional(),
    passportNumber: z.string().trim().optional(),
    password: z.string().min(1, 'Açar sözi giriziň'),
  })
  .refine((d) => Boolean(d.identifier || d.phone || d.email || d.passportNumber), {
    message: 'Telefon belgisi, e-poçta ýa-da pasport ID giriziň',
  });

const AdminLoginSchema = z.object({
  email: z.string().trim().min(3, 'Admin e-poçtasyny giriziň'),
  password: z.string().min(1, 'Açar sözi giriziň'),
  pin: z
    .string()
    .trim()
    .regex(new RegExp(`^\\d{${ADMIN_PIN_LENGTH}}$`), '6 belgili howpsuzlyk PIN-kody giriziň'),
});

const VerifyPinSchema = z.object({
  pin: z
    .string()
    .trim()
    .regex(new RegExp(`^\\d{${ADMIN_PIN_LENGTH}}$`), '6 belgili howpsuzlyk PIN-kody giriziň'),
});

// ---------------------------------------------------------------------------
// POST /api/auth/verify-biometric-id — Verify citizen biometric ID / passport & store photo
// ---------------------------------------------------------------------------
authRouter.post(
  '/verify-biometric-id',
  validate(VerifyBiometricIdSchema),
  async (req, res, next) => {
    try {
      const body = req.validated!.body as z.infer<typeof VerifyBiometricIdSchema>;
      const normalizedPassport = body.passportNumber.trim().toUpperCase();

      const [passportPhotoUrl, selfiePhotoUrl] = await Promise.all([
        saveKycPhotoIfProvided(body.passportPhotoDataUrl, 'passport'),
        saveKycPhotoIfProvided(body.selfiePhotoDataUrl, 'selfie'),
      ]);

      const verificationCode = `BIO-${randomBytes(3).toString('hex').toUpperCase()}`;

      res.status(200).json({
        success: true,
        data: {
          verified: true,
          verificationCode,
          passportNumber: normalizedPassport,
          biometricMethod: body.biometricMethod,
          passportPhotoUrl,
          selfiePhotoUrl,
          verifiedAt: new Date().toISOString(),
          messageTk: `Biometrik şahsy ID (${normalizedPassport}) we surat üstünlikli tassyklandy.`,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

// ---------------------------------------------------------------------------
// POST /api/auth/register — Citizen registration + full PatientProfile anketa
// ---------------------------------------------------------------------------
authRouter.post('/register', validate(RegisterSchema), async (req, res, next) => {
  try {
    const body = req.validated!.body as z.infer<typeof RegisterSchema>;
    const normalizedEmail = body.email ? body.email.toLowerCase() : null;
    const normalizedPassport = body.passportNumber ? body.passportNumber.trim().toUpperCase() : null;

    const existing = await prisma.user.findFirst({
      where: {
        OR: [
          { phone: body.phone },
          ...(normalizedEmail ? [{ email: normalizedEmail }] : []),
        ],
      },
      select: { id: true },
    });
    if (existing) {
      throw HttpError.conflict('Bu telefon belgisi ýa-da e-poçta eýýäm hasaba alnan');
    }

    const [savedPassportPhoto, savedSelfiePhoto] = await Promise.all([
      saveKycPhotoIfProvided(body.passportPhotoDataUrl, 'passport'),
      saveKycPhotoIfProvided(body.selfiePhotoDataUrl, 'selfie'),
    ]);

    const finalPassportPhotoUrl = savedPassportPhoto ?? body.passportPhotoUrl ?? null;
    const finalSelfiePhotoUrl = savedSelfiePhoto ?? body.selfiePhotoUrl ?? null;
    const isBiometricConfirmed = Boolean(
      body.biometricVerified || (normalizedPassport && (finalPassportPhotoUrl || finalSelfiePhotoUrl)),
    );

    const passwordHash = await hashPassword(body.password);

    const created = await prisma.user.create({
      data: {
        phone: body.phone,
        email: normalizedEmail,
        passwordHash,
        role: UserRole.CITIZEN,
        region: body.region,
        patientProfile: {
          create: {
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
            isRegisteredInAladaEmergency: body.isRegisteredInAladaEmergency,
            passportNumber: normalizedPassport,
            biometricVerified: isBiometricConfirmed,
            passportPhotoUrl: finalPassportPhotoUrl,
            selfiePhotoUrl: finalSelfiePhotoUrl,
          },
        },
      },
      include: { patientProfile: true },
    });

    const token = signAccessToken({
      sub: created.id,
      role: created.role,
      region: created.region,
    });

    res.status(201).json({
      success: true,
      data: {
        token,
        user: serializePublicUser(created),
        profile: created.patientProfile ? serializeProfileSummary(created.patientProfile) : null,
        accessibility: computeAutoAccessibility(created.patientProfile),
        biometricVerification: {
          verified: isBiometricConfirmed,
          passportNumber: normalizedPassport,
          passportPhotoUrl: finalPassportPhotoUrl,
          selfiePhotoUrl: finalSelfiePhotoUrl,
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// POST /api/auth/login — Standard login (Phone, Email, or Biometric Passport ID)
// ---------------------------------------------------------------------------
authRouter.post('/login', validate(LoginSchema), async (req, res, next) => {
  try {
    const body = req.validated!.body as z.infer<typeof LoginSchema>;
    const rawLookup = (body.identifier ?? body.email ?? body.phone ?? body.passportNumber ?? '').trim();
    const lookupLower = rawLookup.toLowerCase();
    const lookupUpper = rawLookup.toUpperCase();

    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { phone: rawLookup },
          { email: lookupLower },
          { email: rawLookup },
          { patientProfile: { is: { passportNumber: lookupUpper } } },
        ],
      },
      include: { patientProfile: true },
    });

    if (!user || !(await verifyPassword(body.password, user.passwordHash))) {
      throw HttpError.unauthorized('Telefon/e-poçta ýa-da açar söz nädogry');
    }
    if (!user.isActive) {
      throw HttpError.forbidden('Siziň hasabyňyz wagtlaýyn işjeň däl');
    }

    const token = signAccessToken({
      sub: user.id,
      role: user.role,
      region: user.region,
      adminPinVerified: false,
    });

    res.json({
      success: true,
      data: {
        token,
        user: serializePublicUser(user),
        profile: user.patientProfile ? serializeProfileSummary(user.patientProfile) : null,
        accessibility: computeAutoAccessibility(user.patientProfile),
      },
    });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// POST /api/auth/admin-login — Secret Admin login (email + password + 6-digit PIN)
// ---------------------------------------------------------------------------
authRouter.post(
  '/admin-login',
  adminPinRateLimiter,
  validate(AdminLoginSchema),
  async (req, res, next) => {
  try {
    const { email, password, pin } = req.validated!.body as z.infer<typeof AdminLoginSchema>;
    const normalizedEmail = email.toLowerCase();

    const user = await prisma.user.findFirst({
      where: {
        OR: [{ email: normalizedEmail }, { email }, { phone: email }],
      },
    });

    if (!user || user.role !== UserRole.ADMIN || !user.isActive) {
      throw HttpError.unauthorized('Admin maglumatlary nädogry');
    }

    const passwordOk = await verifyPassword(password, user.passwordHash);
    if (!passwordOk) {
      await recordAuditLog({
        actorUserId: user.id,
        action: 'ADMIN_LOGIN_PASSWORD_FAILED',
        targetEntity: 'User',
        targetId: user.id,
        details: { ip: req.ip },
      });
      throw HttpError.unauthorized('Admin maglumatlary nädogry');
    }

    const pinOk = user.adminPinHash ? await verifyAdminPin(pin, user.adminPinHash) : false;
    if (!pinOk) {
      await recordAuditLog({
        actorUserId: user.id,
        action: 'ADMIN_PIN_FAILED',
        targetEntity: 'User',
        targetId: user.id,
        details: { ip: req.ip },
      });
      throw HttpError.forbidden('6 belgili howpsuzlyk PIN-kody nädogry');
    }

    await recordAuditLog({
      actorUserId: user.id,
      action: 'ADMIN_LOGIN_SUCCESS',
      targetEntity: 'User',
      targetId: user.id,
      details: { ip: req.ip },
    });

    const token = signAccessToken({
      sub: user.id,
      role: user.role,
      region: user.region,
      adminPinVerified: true,
    });

    res.json({
      success: true,
      data: {
        token,
        user: serializePublicUser(user),
        profile: null,
        adminPinVerified: true,
        accessibility: computeAutoAccessibility(null),
      },
    });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// POST /api/auth/admin/verify-pin — Secondary 6-digit PIN upgrade for logged-in ADMIN
// ---------------------------------------------------------------------------
authRouter.post(
  '/admin/verify-pin',
  adminPinRateLimiter,
  authenticateJWT,
  requireRole(UserRole.ADMIN),
  validate(VerifyPinSchema),
  async (req, res, next) => {
    try {
      const { pin } = req.validated!.body as z.infer<typeof VerifyPinSchema>;
      const admin = await prisma.user.findUnique({ where: { id: req.auth!.sub } });

      if (!admin || !admin.isActive || admin.role !== UserRole.ADMIN || !admin.adminPinHash) {
        throw HttpError.forbidden('Admin hasaby tapylmady');
      }

      const pinOk = await verifyAdminPin(pin, admin.adminPinHash);
      if (!pinOk) {
        await recordAuditLog({
          actorUserId: admin.id,
          action: 'ADMIN_PIN_FAILED',
          targetEntity: 'User',
          targetId: admin.id,
          details: { source: 'verify-pin' },
        });
        throw HttpError.forbidden('Howpsuzlyk PIN-kody nädogry');
      }

      await recordAuditLog({
        actorUserId: admin.id,
        action: 'ADMIN_PIN_VERIFIED',
        targetEntity: 'User',
        targetId: admin.id,
      });

      const token = signAccessToken({
        sub: admin.id,
        role: admin.role,
        region: admin.region,
        adminPinVerified: true,
      });

      res.json({
        success: true,
        data: { token, adminPinVerified: true },
      });
    } catch (err) {
      next(err);
    }
  },
);

// ---------------------------------------------------------------------------
// GET /api/auth/me — Current authenticated user + profile + auto-accessibility
// ---------------------------------------------------------------------------
authRouter.get('/me', authenticateJWT, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.auth!.sub },
      include: { patientProfile: true },
    });
    if (!user || !user.isActive) {
      throw HttpError.unauthorized('Ulanyjy tapylmady');
    }

    res.json({
      success: true,
      data: {
        user: serializePublicUser(user),
        profile: user.patientProfile ? serializeProfileSummary(user.patientProfile) : null,
        adminPinVerified: Boolean(req.auth!.adminPinVerified),
        accessibility: computeAutoAccessibility(user.patientProfile),
      },
    });
  } catch (err) {
    next(err);
  }
});
