import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import {
  AppointmentStatus,
  ChatType,
  UserRole,
  type DoctorNotificationPayload,
} from '@alada/shared';
import { prisma } from '../lib/prisma.js';
import { authenticateJWT, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { emitChatNewMessage, emitDoctorNotification } from '../sockets/index.js';
import { HttpError } from '../utils/http-error.js';
import { parseJsonArray, parseJsonStringArray } from '../utils/serializers.js';
import { citizenRegistryRouter } from './citizen-registry.routes.js';

export const doctorRouter = Router();

doctorRouter.use(authenticateJWT, requireRole(UserRole.DOCTOR, UserRole.ADMIN));
doctorRouter.use('/registry', citizenRegistryRouter);

const AppointmentStatusEnum = z.enum(
  Object.values(AppointmentStatus) as [AppointmentStatus, ...AppointmentStatus[]],
);

// ---------------------------------------------------------------------------
// GET /api/crm/doctor/appointments — Doctor's scheduled appointments (optional date filter)
// ---------------------------------------------------------------------------
doctorRouter.get('/appointments', async (req, res, next) => {
  try {
    const dateParam = typeof req.query.date === 'string' ? req.query.date.trim() : null;
    const statusParam =
      typeof req.query.status === 'string' &&
      Object.values(AppointmentStatus).includes(req.query.status as AppointmentStatus)
        ? (req.query.status as AppointmentStatus)
        : undefined;

    let dateFilter: { gte: Date; lt: Date } | undefined;
    if (dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
      const start = new Date(`${dateParam}T00:00:00.000Z`);
      const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
      dateFilter = { gte: start, lt: end };
    }

    const appointments = await prisma.appointment.findMany({
      where: {
        ...(req.auth!.role === UserRole.DOCTOR ? { doctorId: req.auth!.sub } : {}),
        ...(dateFilter ? { appointmentDate: dateFilter } : {}),
        ...(statusParam ? { status: statusParam } : {}),
      },
      orderBy: [{ appointmentDate: 'asc' }, { timeSlot: 'asc' }],
      include: {
        patientProfile: {
          include: {
            user: { select: { phone: true, email: true } },
            telemetry: { orderBy: { recordedAt: 'desc' }, take: 1 },
          },
        },
        facility: { select: { id: true, name: true, region: true, address: true } },
      },
    });

    res.json({ success: true, data: { appointments } });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// PATCH /api/crm/doctor/appointments/:id — Confirm / Complete / Cancel + add notes
// ---------------------------------------------------------------------------
const UpdateAppointmentSchema = z.object({
  status: AppointmentStatusEnum.optional(),
  notes: z.string().trim().nullable().optional(),
});

doctorRouter.patch(
  '/appointments/:id',
  validate(UpdateAppointmentSchema),
  async (req, res, next) => {
    try {
      const appointmentId = String(req.params.id);
      const body = req.validated!.body as z.infer<typeof UpdateAppointmentSchema>;

      const existing = await prisma.appointment.findUnique({ where: { id: appointmentId } });
      if (!existing) {
        throw HttpError.notFound('Kabul ediş ýazgysy tapylmady');
      }
      if (req.auth!.role === UserRole.DOCTOR && existing.doctorId !== req.auth!.sub) {
        throw HttpError.forbidden('Bu kabul ediş başga lukmana degişli');
      }

      const updated = await prisma.appointment.update({
        where: { id: appointmentId },
        data: {
          ...(body.status !== undefined ? { status: body.status } : {}),
          ...(body.notes !== undefined ? { notes: body.notes } : {}),
        },
        include: {
          patientProfile: { select: { id: true, firstName: true, lastName: true } },
          facility: { select: { id: true, name: true } },
        },
      });

      res.json({ success: true, data: { appointment: updated } });
    } catch (err) {
      next(err);
    }
  },
);

// ---------------------------------------------------------------------------
// GET /api/crm/doctor/patients — Assigned personal patients & appointment patients
// ---------------------------------------------------------------------------
doctorRouter.get('/patients', async (req, res, next) => {
  try {
    const doctorId = req.auth!.sub;

    const patients = await prisma.patientProfile.findMany({
      where:
        req.auth!.role === UserRole.DOCTOR
          ? {
              OR: [
                { personalDoctorId: doctorId },
                { appointments: { some: { doctorId } } },
              ],
            }
          : undefined,
      orderBy: { updatedAt: 'desc' },
      include: {
        user: { select: { id: true, phone: true, email: true } },
        telemetry: { orderBy: { recordedAt: 'desc' }, take: 3 },
        guardianLinks: {
          select: {
            relation: true,
            isElderlyPriority: true,
            bpThresholdSys: true,
            bpThresholdDia: true,
            watchDeviceId: true,
          },
        },
      },
    });

    res.json({ success: true, data: { patients } });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// GET /api/crm/doctor/patients/:profileId — Full medical card & BP telemetry history
// ---------------------------------------------------------------------------
doctorRouter.get('/patients/:profileId', async (req, res, next) => {
  try {
    const profileId = String(req.params.profileId);

    const profile = await prisma.patientProfile.findUnique({
      where: { id: profileId },
      include: {
        user: { select: { id: true, phone: true, email: true } },
        personalDoctor: { select: { id: true, specialization: true, phone: true } },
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
        telemetry: { orderBy: { recordedAt: 'asc' }, take: 60 },
        medicationReminders: { orderBy: { createdAt: 'desc' } },
        emergencyCalls: { orderBy: { createdAt: 'desc' }, take: 15 },
        appointments: {
          orderBy: { appointmentDate: 'desc' },
          take: 15,
          include: {
            facility: { select: { id: true, name: true } },
            doctor: { select: { id: true, specialization: true } },
          },
        },
      },
    });

    if (!profile) {
      throw HttpError.notFound('Näsagyň lukmançylyk kartasy tapylmady');
    }

    res.json({
      success: true,
      data: {
        patient: {
          ...profile,
          medicationReminders: profile.medicationReminders.map((r) => ({
            ...r,
            scheduleTimes: parseJsonStringArray(r.scheduleTimesJson),
            takenLogs: parseJsonArray(r.takenLogsJson),
          })),
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// POST /api/crm/doctor/notify-patient — Push Turkmen reminder / medication update (`doctor:notification`)
// ---------------------------------------------------------------------------
const NotifyPatientSchema = z.object({
  patientProfileId: z.string().trim().min(1, 'Näsagyň lukmançylyk kartasyny saýlaň'),
  notificationType: z
    .enum(['APPOINTMENT_REMINDER', 'MEDICATION_UPDATE', 'CLINICAL_NOTE'])
    .default('APPOINTMENT_REMINDER'),
  titleTk: z.string().trim().min(2, 'Bildirişiň sözbaşysyny giriziň').optional(),
  messageTk: z.string().trim().min(2, 'Bildirişiň tekstini türkmen dilinde giriziň').max(1500),
  medicationUpdate: z
    .object({
      medicineName: z.string().trim().min(1),
      dosage: z.string().trim().min(1),
      scheduleTimes: z.array(z.string().regex(/^\d{2}:\d{2}$/)).min(1),
    })
    .optional(),
});

doctorRouter.post(
  '/notify-patient',
  validate(NotifyPatientSchema),
  async (req, res, next) => {
    try {
      const doctorId = req.auth!.sub;
      const body = req.validated!.body as z.infer<typeof NotifyPatientSchema>;

      const [doctor, profile] = await Promise.all([
        prisma.user.findUnique({
          where: { id: doctorId },
          select: { id: true, specialization: true, email: true, phone: true },
        }),
        prisma.patientProfile.findUnique({
          where: { id: body.patientProfileId },
          include: { guardianLinks: true },
        }),
      ]);

      if (!doctor) {
        throw HttpError.unauthorized('Lukman hasaby tapylmady');
      }
      if (!profile) {
        throw HttpError.notFound('Näsagyň lukmançylyk kartasy tapylmady');
      }

      // Optionally create/update MedicationReminder when pushing MEDICATION_UPDATE
      let savedReminder = null;
      if (body.notificationType === 'MEDICATION_UPDATE' && body.medicationUpdate) {
        savedReminder = await prisma.medicationReminder.create({
          data: {
            profileId: profile.id,
            medicineName: body.medicationUpdate.medicineName,
            dosage: body.medicationUpdate.dosage,
            scheduleTimesJson: JSON.stringify(body.medicationUpdate.scheduleTimes),
            takenLogsJson: JSON.stringify([]),
            isActive: true,
          },
        });
      }

      const defaultTitles: Record<
        'APPOINTMENT_REMINDER' | 'MEDICATION_UPDATE' | 'CLINICAL_NOTE',
        string
      > = {
        APPOINTMENT_REMINDER: 'Lukman kabul ediş ýatlatmasy',
        MEDICATION_UPDATE: 'Derman kabul ediş tertibiniň täzelenmesi',
        CLINICAL_NOTE: 'Lukmanyň maslahaty we bellikleri',
      };

      const doctorName = doctor.specialization
        ? `Lukman (${doctor.specialization})`
        : 'Bejeriji lukman';

      const payload: DoctorNotificationPayload = {
        id: randomUUID(),
        doctorId: doctor.id,
        doctorName,
        specialization: doctor.specialization,
        patientProfileId: profile.id,
        notificationType: body.notificationType,
        titleTk: body.titleTk ?? defaultTitles[body.notificationType],
        messageTk: body.messageTk,
        createdAt: new Date().toISOString(),
      };

      const watchIds = [
        ...(profile.watchDeviceId ? [profile.watchDeviceId] : []),
        ...profile.guardianLinks
          .map((g) => g.watchDeviceId)
          .filter((x): x is string => Boolean(x)),
      ];

      emitDoctorNotification(payload, {
        patientUserId: profile.userId,
        guardianUserIds: profile.guardianLinks.map((g) => g.guardianUserId),
        watchDeviceIds: watchIds,
      });

      // Persist in consultation log if patient has a direct user account
      if (profile.userId) {
        const loggedMessage = await prisma.consultationMessage.create({
          data: {
            senderId: doctor.id,
            receiverId: profile.userId,
            chatType:
              profile.personalDoctorId === doctor.id
                ? ChatType.PERSONAL_DOCTOR
                : ChatType.DUTY_DOCTOR,
            message: `[${payload.titleTk}] ${payload.messageTk}`,
          },
        });
        emitChatNewMessage({
          id: loggedMessage.id,
          senderId: loggedMessage.senderId,
          receiverId: loggedMessage.receiverId,
          chatType: loggedMessage.chatType,
          message: loggedMessage.message,
          isRead: loggedMessage.isRead,
          createdAt: loggedMessage.createdAt.toISOString(),
        });
      }

      res.status(201).json({
        success: true,
        data: {
          notification: payload,
          medicationReminder: savedReminder,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);
