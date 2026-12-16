import { Router } from 'express';
import { z } from 'zod';
import { Region, SocketEvents, SocketRooms, UserRole } from '@alada/shared';
import { prisma } from '../lib/prisma.js';
import {
  authenticateJWT,
  recordAuditLog,
  requireAdminPin,
  requireRole,
} from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { getIO } from '../sockets/index.js';
import { HttpError } from '../utils/http-error.js';
import { hashPassword } from '../utils/password.js';
import { serializePublicUser } from '../utils/serializers.js';
import { adminAiRouter } from './admin-ai.routes.js';
import { adminCmsRouter } from './admin-cms.routes.js';
import { citizenRegistryRouter } from './citizen-registry.routes.js';

export const secretAdminRouter = Router();

// Protected by JWT + ADMIN role + verified 6-digit PIN
secretAdminRouter.use(authenticateJWT, requireRole(UserRole.ADMIN), requireAdminPin);
secretAdminRouter.use('/ai', adminAiRouter);
secretAdminRouter.use('/cms', adminCmsRouter);
secretAdminRouter.use('/registry', citizenRegistryRouter);

const RegionEnum = z.enum(Object.values(Region) as [Region, ...Region[]]);
const StaffRoleEnum = z.enum([UserRole.DISPATCHER, UserRole.DOCTOR]);

// ---------------------------------------------------------------------------
// GET /api/alada-core-admin/overview — Command Vault summary counters
// ---------------------------------------------------------------------------
secretAdminRouter.get('/overview', async (_req, res, next) => {
  try {
    const [dispatchers, doctors, brigades, shiftsCount, auditLogsCount] = await Promise.all([
      prisma.user.count({ where: { role: UserRole.DISPATCHER } }),
      prisma.user.count({ where: { role: UserRole.DOCTOR } }),
      prisma.brigade.count(),
      prisma.shiftSchedule.count(),
      prisma.auditLog.count(),
    ]);

    res.json({
      success: true,
      data: {
        staffCounts: { dispatchers, doctors, totalStaff: dispatchers + doctors },
        brigades,
        shiftsCount,
        auditLogsCount,
      },
    });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// GET, POST & PATCH /api/alada-core-admin/staff — Manage Dispatchers & Doctors
// ---------------------------------------------------------------------------
secretAdminRouter.get('/staff', async (req, res, next) => {
  try {
    const roleFilter =
      typeof req.query.role === 'string' &&
      (req.query.role === UserRole.DISPATCHER ||
        req.query.role === UserRole.DOCTOR ||
        req.query.role === UserRole.ADMIN)
        ? (req.query.role as UserRole)
        : undefined;
    const regionFilter =
      typeof req.query.region === 'string' && Object.values(Region).includes(req.query.region as Region)
        ? (req.query.region as Region)
        : undefined;

    const users = await prisma.user.findMany({
      where: {
        role: roleFilter ?? { in: [UserRole.DISPATCHER, UserRole.DOCTOR, UserRole.ADMIN] },
        ...(regionFilter ? { region: regionFilter } : {}),
      },
      orderBy: [{ role: 'asc' }, { createdAt: 'desc' }],
    });

    res.json({
      success: true,
      data: { staff: users.map(serializePublicUser) },
    });
  } catch (err) {
    next(err);
  }
});

const CreateStaffSchema = z.object({
  phone: z.string().trim().min(6, 'Telefon belgisi nädogry'),
  email: z.string().trim().email('E-poçta nädogry'),
  password: z.string().min(6, 'Açar söz azyndan 6 nyşan bolmaly'),
  role: StaffRoleEnum,
  specialization: z.string().trim().optional().nullable(),
  region: RegionEnum,
});

secretAdminRouter.post('/staff', validate(CreateStaffSchema), async (req, res, next) => {
  try {
    const body = req.validated!.body as z.infer<typeof CreateStaffSchema>;
    const normalizedEmail = body.email.toLowerCase();

    const conflict = await prisma.user.findFirst({
      where: { OR: [{ phone: body.phone }, { email: normalizedEmail }] },
    });
    if (conflict) {
      throw HttpError.conflict('Bu telefon belgisi ýa-da e-poçta eýýäm ulanylýar');
    }

    const created = await prisma.user.create({
      data: {
        phone: body.phone,
        email: normalizedEmail,
        passwordHash: await hashPassword(body.password),
        role: body.role,
        specialization: body.role === UserRole.DOCTOR ? (body.specialization ?? 'Umumy lukman') : body.specialization ?? null,
        region: body.region,
        isActive: true,
      },
    });

    await recordAuditLog({
      actorUserId: req.auth!.sub,
      action: 'STAFF_CREATED',
      targetEntity: 'User',
      targetId: created.id,
      details: {
        phone: created.phone,
        email: created.email,
        role: created.role,
        specialization: created.specialization,
        region: created.region,
      },
    });

    res.status(201).json({
      success: true,
      data: { staff: serializePublicUser(created) },
    });
  } catch (err) {
    next(err);
  }
});

const UpdateStaffSchema = z.object({
  role: StaffRoleEnum.optional(),
  specialization: z.string().trim().nullable().optional(),
  region: RegionEnum.optional(),
  isActive: z.boolean().optional(),
  password: z.string().min(6).optional(),
});

secretAdminRouter.patch('/staff/:id', validate(UpdateStaffSchema), async (req, res, next) => {
  try {
    const staffId = String(req.params.id);
    const body = req.validated!.body as z.infer<typeof UpdateStaffSchema>;

    const existing = await prisma.user.findUnique({ where: { id: staffId } });
    if (!existing) {
      throw HttpError.notFound('Işgär hasaby tapylmady');
    }
    if (existing.role === UserRole.ADMIN && body.isActive === false && existing.id === req.auth!.sub) {
      throw HttpError.badRequest('Öz işjeň admin hasabyňyzy öçürip bolmaýar');
    }

    const updated = await prisma.user.update({
      where: { id: staffId },
      data: {
        ...(body.role !== undefined ? { role: body.role } : {}),
        ...(body.specialization !== undefined ? { specialization: body.specialization } : {}),
        ...(body.region !== undefined ? { region: body.region } : {}),
        ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
        ...(body.password ? { passwordHash: await hashPassword(body.password) } : {}),
      },
    });

    await recordAuditLog({
      actorUserId: req.auth!.sub,
      action: body.isActive === false ? 'STAFF_DEACTIVATED' : 'STAFF_UPDATED',
      targetEntity: 'User',
      targetId: updated.id,
      details: {
        before: {
          role: existing.role,
          specialization: existing.specialization,
          region: existing.region,
          isActive: existing.isActive,
        },
        after: {
          role: updated.role,
          specialization: updated.specialization,
          region: updated.region,
          isActive: updated.isActive,
          passwordReset: Boolean(body.password),
        },
      },
    });

    res.json({
      success: true,
      data: { staff: serializePublicUser(updated) },
    });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// GET /api/alada-core-admin/brigades — Brigades & hospitals for shift assignment
// ---------------------------------------------------------------------------
secretAdminRouter.get('/brigades', async (_req, res, next) => {
  try {
    const brigades = await prisma.brigade.findMany({
      orderBy: { code: 'asc' },
      include: {
        facility: { select: { id: true, name: true, region: true } },
      },
    });
    res.json({ success: true, data: { brigades } });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// GET, POST, PATCH & DELETE /api/alada-core-admin/shifts — ShiftSchedule CRUD + AuditLog
// ---------------------------------------------------------------------------
secretAdminRouter.get('/shifts', async (req, res, next) => {
  try {
    const region =
      typeof req.query.region === 'string' && Object.values(Region).includes(req.query.region as Region)
        ? (req.query.region as Region)
        : undefined;

    const shifts = await prisma.shiftSchedule.findMany({
      where: region ? { region } : undefined,
      orderBy: [{ shiftDate: 'desc' }, { shiftStart: 'asc' }],
      take: 100,
      include: {
        brigade: { select: { id: true, code: true, specialization: true, status: true } },
        staffUser: { select: { id: true, phone: true, email: true, role: true, specialization: true } },
        createdByAdmin: { select: { id: true, email: true } },
      },
    });

    res.json({ success: true, data: { shifts } });
  } catch (err) {
    next(err);
  }
});

const CreateShiftSchema = z.object({
  brigadeId: z.string().trim().nullable().optional(),
  staffUserId: z.string().trim().min(1, 'Işgäri saýlaň'),
  shiftDate: z.string().min(8, 'Nobatçylyk senesi nädogry'),
  shiftStart: z.string().min(8, 'Başlangyç wagty nädogry'),
  shiftEnd: z.string().min(8, 'Tamamlanýan wagty nädogry'),
  roleLabel: z.string().trim().min(2, 'Wezipe belligini giriziň'),
  region: RegionEnum,
});

secretAdminRouter.post('/shifts', validate(CreateShiftSchema), async (req, res, next) => {
  try {
    const body = req.validated!.body as z.infer<typeof CreateShiftSchema>;

    const staff = await prisma.user.findUnique({ where: { id: body.staffUserId } });
    if (!staff) {
      throw HttpError.notFound('Saýlanan işgär tapylmady');
    }

    if (body.brigadeId) {
      const brigade = await prisma.brigade.findUnique({ where: { id: body.brigadeId } });
      if (!brigade) {
        throw HttpError.notFound('Saýlanan brigada tapylmady');
      }
    }

    const shiftDate = new Date(body.shiftDate);
    const shiftStart = new Date(body.shiftStart);
    const shiftEnd = new Date(body.shiftEnd);

    if (
      Number.isNaN(shiftDate.getTime()) ||
      Number.isNaN(shiftStart.getTime()) ||
      Number.isNaN(shiftEnd.getTime())
    ) {
      throw HttpError.badRequest('Nobatçylyk sene/wagt formaty nädogry');
    }

    const created = await prisma.shiftSchedule.create({
      data: {
        brigadeId: body.brigadeId ?? null,
        staffUserId: staff.id,
        shiftDate,
        shiftStart,
        shiftEnd,
        roleLabel: body.roleLabel,
        region: body.region,
        createdByAdminId: req.auth!.sub,
      },
      include: {
        brigade: { select: { id: true, code: true, specialization: true } },
        staffUser: { select: { id: true, phone: true, email: true, role: true, specialization: true } },
      },
    });

    await recordAuditLog({
      actorUserId: req.auth!.sub,
      action: 'SHIFT_CREATED',
      targetEntity: 'ShiftSchedule',
      targetId: created.id,
      details: {
        staffUserId: staff.id,
        staffEmail: staff.email,
        brigadeCode: created.brigade?.code ?? null,
        roleLabel: created.roleLabel,
        region: created.region,
        shiftStart: created.shiftStart.toISOString(),
        shiftEnd: created.shiftEnd.toISOString(),
      },
    });

    getIO()
      ?.to([SocketRooms.dispatcher, SocketRooms.user(staff.id), SocketRooms.region(created.region)])
      .emit(SocketEvents.SHIFT_UPDATED, {
        id: created.id,
        region: created.region,
        updatedAt: created.updatedAt.toISOString(),
      });

    res.status(201).json({ success: true, data: { shift: created } });
  } catch (err) {
    next(err);
  }
});

const UpdateShiftSchema = z.object({
  brigadeId: z.string().trim().nullable().optional(),
  staffUserId: z.string().trim().optional(),
  shiftDate: z.string().optional(),
  shiftStart: z.string().optional(),
  shiftEnd: z.string().optional(),
  roleLabel: z.string().trim().min(2).optional(),
  region: RegionEnum.optional(),
});

secretAdminRouter.patch('/shifts/:id', validate(UpdateShiftSchema), async (req, res, next) => {
  try {
    const shiftId = String(req.params.id);
    const body = req.validated!.body as z.infer<typeof UpdateShiftSchema>;

    const existing = await prisma.shiftSchedule.findUnique({ where: { id: shiftId } });
    if (!existing) {
      throw HttpError.notFound('Nobatçylyk ýazgysy tapylmady');
    }

    const updated = await prisma.shiftSchedule.update({
      where: { id: shiftId },
      data: {
        ...(body.brigadeId !== undefined ? { brigadeId: body.brigadeId } : {}),
        ...(body.staffUserId !== undefined ? { staffUserId: body.staffUserId } : {}),
        ...(body.shiftDate !== undefined ? { shiftDate: new Date(body.shiftDate) } : {}),
        ...(body.shiftStart !== undefined ? { shiftStart: new Date(body.shiftStart) } : {}),
        ...(body.shiftEnd !== undefined ? { shiftEnd: new Date(body.shiftEnd) } : {}),
        ...(body.roleLabel !== undefined ? { roleLabel: body.roleLabel } : {}),
        ...(body.region !== undefined ? { region: body.region } : {}),
      },
      include: {
        brigade: { select: { id: true, code: true, specialization: true } },
        staffUser: { select: { id: true, phone: true, email: true, role: true, specialization: true } },
      },
    });

    await recordAuditLog({
      actorUserId: req.auth!.sub,
      action: 'SHIFT_UPDATED',
      targetEntity: 'ShiftSchedule',
      targetId: updated.id,
      details: { roleLabel: updated.roleLabel, region: updated.region, brigadeId: updated.brigadeId },
    });

    getIO()
      ?.to([SocketRooms.dispatcher, SocketRooms.user(updated.staffUserId), SocketRooms.region(updated.region)])
      .emit(SocketEvents.SHIFT_UPDATED, {
        id: updated.id,
        region: updated.region,
        updatedAt: updated.updatedAt.toISOString(),
      });

    res.json({ success: true, data: { shift: updated } });
  } catch (err) {
    next(err);
  }
});

secretAdminRouter.delete('/shifts/:id', async (req, res, next) => {
  try {
    const shiftId = String(req.params.id);
    const existing = await prisma.shiftSchedule.findUnique({ where: { id: shiftId } });
    if (!existing) {
      throw HttpError.notFound('Nobatçylyk ýazgysy tapylmady');
    }

    await prisma.shiftSchedule.delete({ where: { id: shiftId } });

    await recordAuditLog({
      actorUserId: req.auth!.sub,
      action: 'SHIFT_DELETED',
      targetEntity: 'ShiftSchedule',
      targetId: shiftId,
      details: {
        staffUserId: existing.staffUserId,
        brigadeId: existing.brigadeId,
        region: existing.region,
        roleLabel: existing.roleLabel,
      },
    });

    res.json({ success: true, data: { deletedId: shiftId } });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// GET /api/alada-core-admin/audit-logs — Security & administrative audit trail
// ---------------------------------------------------------------------------
secretAdminRouter.get('/audit-logs', async (req, res, next) => {
  try {
    const limit = Math.min(200, Math.max(10, Number(req.query.limit) || 80));

    const logs = await prisma.auditLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: limit,
      include: {
        actor: { select: { id: true, phone: true, email: true, role: true, region: true } },
      },
    });

    res.json({
      success: true,
      data: {
        auditLogs: logs.map((l) => {
          let parsedDetails: unknown = l.details;
          if (l.details) {
            try {
              parsedDetails = JSON.parse(l.details);
            } catch {
              parsedDetails = l.details;
            }
          }
          return {
            id: l.id,
            actorUserId: l.actorUserId,
            actor: l.actor,
            action: l.action,
            targetEntity: l.targetEntity,
            targetId: l.targetId,
            details: parsedDetails,
            createdAt: l.createdAt.toISOString(),
          };
        }),
      },
    });
  } catch (err) {
    next(err);
  }
});
