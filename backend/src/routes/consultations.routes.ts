import { Router } from 'express';
import { z } from 'zod';
import {
  ChatType,
  REGION_LABELS,
  Region,
  UserRole,
  type AnonymizedPatientSnapshot,
  type ChatMessagePayload,
} from '@alada/shared';
import { prisma } from '../lib/prisma.js';
import { authenticateJWT } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { emitChatNewMessage, emitChatRead } from '../sockets/index.js';
import { HttpError } from '../utils/http-error.js';

export const consultationsRouter = Router();

consultationsRouter.use(authenticateJWT);

const ChatTypeEnum = z.enum(Object.values(ChatType) as [ChatType, ...ChatType[]]);

/** Builds an anonymized clinical card + latest BP/HR/SpO2 snapshot for DUTY_DOCTOR triage. */
async function buildAnonymizedPatientSnapshot(
  userId: string,
): Promise<AnonymizedPatientSnapshot | null> {
  const profile = await prisma.patientProfile.findUnique({
    where: { userId },
    include: {
      telemetry: { orderBy: { recordedAt: 'desc' }, take: 1 },
    },
  });
  if (!profile) return null;

  const latest = profile.telemetry[0] ?? null;
  const latestBp =
    latest && latest.systolicBp !== null && latest.diastolicBp !== null
      ? `${latest.systolicBp}/${latest.diastolicBp}`
      : null;

  return {
    anonymizedCode: `HASSA-${profile.id.slice(-6).toUpperCase()}`,
    age: profile.age,
    gender: profile.gender,
    bloodType: profile.bloodType,
    region: profile.region,
    visionLevel: profile.visionLevel,
    hasDisability: profile.hasDisability,
    allergies: profile.allergies,
    chronicDiseases: profile.chronicDiseases,
    latestBp,
    latestHr: latest?.heartRate ?? null,
    latestSpo2: latest?.spo2 ?? null,
    recordedAt: latest ? latest.recordedAt.toISOString() : null,
  };
}

/** Queries ShiftSchedule for currently on-duty doctors, optionally filtered by region & specialization. */
async function queryOnDutyDoctors(filters?: {
  region?: Region;
  specialization?: string;
}) {
  const now = new Date();
  const windowBufferStart = new Date(now.getTime() - 24 * 3600 * 1000);
  const windowBufferEnd = new Date(now.getTime() + 24 * 3600 * 1000);

  const shifts = await prisma.shiftSchedule.findMany({
    where: {
      ...(filters?.region ? { region: filters.region } : {}),
      shiftEnd: { gte: windowBufferStart },
      shiftStart: { lte: windowBufferEnd },
      staffUser: {
        role: UserRole.DOCTOR,
        isActive: true,
      },
    },
    orderBy: [{ shiftStart: 'desc' }],
    include: {
      staffUser: {
        select: {
          id: true,
          phone: true,
          email: true,
          role: true,
          specialization: true,
          region: true,
        },
      },
      brigade: {
        select: { id: true, code: true, specialization: true, status: true },
      },
    },
  });

  // Prefer strictly active shifts (shiftStart <= now <= shiftEnd); fall back to today's shifts if demo clock drifted
  const strictlyActive = shifts.filter(
    (s) => s.shiftStart.getTime() <= now.getTime() && s.shiftEnd.getTime() >= now.getTime(),
  );
  const pool = strictlyActive.length > 0 ? strictlyActive : shifts;

  const specQuery = filters?.specialization?.trim().toLowerCase();

  // Deduplicate by doctor userId, keeping their most relevant shift
  const seenDoctors = new Set<string>();
  const dutyDoctors = [];

  for (const s of pool) {
    if (seenDoctors.has(s.staffUser.id)) continue;
    if (specQuery) {
      const hay = `${s.staffUser.specialization ?? ''} ${s.roleLabel}`.toLowerCase();
      if (!hay.includes(specQuery)) continue;
    }
    seenDoctors.add(s.staffUser.id);
    dutyDoctors.push({
      doctorId: s.staffUser.id,
      phone: s.staffUser.phone,
      email: s.staffUser.email,
      specialization: s.staffUser.specialization ?? 'Nobatçy lukman',
      region: s.region,
      regionLabelTk: REGION_LABELS[s.region],
      shiftId: s.id,
      roleLabel: s.roleLabel,
      shiftStart: s.shiftStart.toISOString(),
      shiftEnd: s.shiftEnd.toISOString(),
      isCurrentlyInShiftWindow:
        s.shiftStart.getTime() <= now.getTime() && s.shiftEnd.getTime() >= now.getTime(),
      brigade: s.brigade,
    });
  }

  return dutyDoctors;
}

// ---------------------------------------------------------------------------
// 1. GET /api/consultations/duty-doctors — Active on-duty doctors by region & specialization
// ---------------------------------------------------------------------------
consultationsRouter.get('/duty-doctors', async (req, res, next) => {
  try {
    const region =
      typeof req.query.region === 'string' &&
      Object.values(Region).includes(req.query.region as Region)
        ? (req.query.region as Region)
        : undefined;
    const specialization =
      typeof req.query.specialization === 'string' ? req.query.specialization : undefined;

    const dutyDoctors = await queryOnDutyDoctors({ region, specialization });

    res.json({
      success: true,
      data: {
        count: dutyDoctors.length,
        dutyDoctors,
      },
    });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// 2. GET /api/consultations/contacts — Available chat counterparts + unread counts
// ---------------------------------------------------------------------------
consultationsRouter.get('/contacts', async (req, res, next) => {
  try {
    const userId = req.auth!.sub;
    const role = req.auth!.role;

    const unreadGrouped = await prisma.consultationMessage.groupBy({
      by: ['senderId'],
      where: { receiverId: userId, isRead: false },
      _count: { _all: true },
    });
    const unreadByUser = new Map(unreadGrouped.map((u) => [u.senderId, u._count._all]));

    if (role === UserRole.CITIZEN) {
      const [ownProfile, dutyPool] = await Promise.all([
        prisma.patientProfile.findUnique({
          where: { userId },
          select: { personalDoctorId: true },
        }),
        queryOnDutyDoctors(),
      ]);
      const dutyIds = new Set(dutyPool.map((d) => d.doctorId));

      const staffUsers = await prisma.user.findMany({
        where: {
          isActive: true,
          role: { in: [UserRole.DOCTOR, UserRole.DISPATCHER] },
        },
        select: {
          id: true,
          phone: true,
          email: true,
          role: true,
          specialization: true,
          region: true,
        },
        orderBy: [{ role: 'asc' }, { specialization: 'asc' }],
      });

      res.json({
        success: true,
        data: {
          personalDoctorId: ownProfile?.personalDoctorId ?? null,
          contacts: staffUsers.map((s) => ({
            ...s,
            isPersonalDoctor: s.id === ownProfile?.personalDoctorId,
            isOnDuty: dutyIds.has(s.id),
            recommendedChatType:
              s.role === UserRole.DISPATCHER
                ? ChatType.DISPATCHER
                : s.id === ownProfile?.personalDoctorId
                  ? ChatType.PERSONAL_DOCTOR
                  : ChatType.DUTY_DOCTOR,
            unreadCount: unreadByUser.get(s.id) ?? 0,
          })),
        },
      });
      return;
    }

    // For DOCTOR / DISPATCHER / ADMIN: list citizens who interacted or are assigned
    const recentMessages = await prisma.consultationMessage.findMany({
      where: { OR: [{ senderId: userId }, { receiverId: userId }] },
      select: { senderId: true, receiverId: true },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    const peerIds = new Set<string>();
    for (const m of recentMessages) {
      if (m.senderId !== userId) peerIds.add(m.senderId);
      if (m.receiverId !== userId) peerIds.add(m.receiverId);
    }

    const citizens = await prisma.user.findMany({
      where: {
        isActive: true,
        OR: [
          { id: { in: [...peerIds] } },
          { patientProfile: { personalDoctorId: userId } },
          { role: UserRole.CITIZEN },
        ],
      },
      take: 30,
      select: {
        id: true,
        phone: true,
        email: true,
        role: true,
        region: true,
        patientProfile: {
          select: { id: true, firstName: true, lastName: true, age: true, bloodType: true },
        },
      },
    });

    res.json({
      success: true,
      data: {
        contacts: citizens
          .filter((c) => c.id !== userId)
          .map((c) => ({
            ...c,
            displayName: c.patientProfile
              ? `${c.patientProfile.firstName} ${c.patientProfile.lastName}`.trim()
              : c.phone,
            unreadCount: unreadByUser.get(c.id) ?? 0,
          })),
      },
    });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// 3. GET /api/consultations/threads — Grouped PERSONAL_DOCTOR & DUTY_DOCTOR threads
// ---------------------------------------------------------------------------
consultationsRouter.get('/threads', async (req, res, next) => {
  try {
    const userId = req.auth!.sub;
    const role = req.auth!.role;
    const filterChatType =
      typeof req.query.chatType === 'string' &&
      Object.values(ChatType).includes(req.query.chatType as ChatType)
        ? (req.query.chatType as ChatType)
        : undefined;

    const allMessages = await prisma.consultationMessage.findMany({
      where: {
        OR: [{ senderId: userId }, { receiverId: userId }],
        ...(filterChatType ? { chatType: filterChatType } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 250,
    });

    const threadMap = new Map<
      string,
      {
        peerId: string;
        chatType: ChatType;
        lastMessage: (typeof allMessages)[number];
        unreadCount: number;
      }
    >();

    for (const msg of allMessages) {
      const peerId = msg.senderId === userId ? msg.receiverId : msg.senderId;
      const key = `${peerId}:${msg.chatType}`;
      const existing = threadMap.get(key);
      if (!existing) {
        threadMap.set(key, {
          peerId,
          chatType: msg.chatType,
          lastMessage: msg,
          unreadCount: msg.receiverId === userId && !msg.isRead ? 1 : 0,
        });
      } else if (msg.receiverId === userId && !msg.isRead) {
        existing.unreadCount += 1;
      }
    }

    const peerIds = [...new Set([...threadMap.values()].map((t) => t.peerId))];
    const peers = await prisma.user.findMany({
      where: { id: { in: peerIds } },
      select: {
        id: true,
        phone: true,
        email: true,
        role: true,
        specialization: true,
        region: true,
      },
    });
    const peerLookup = new Map(peers.map((p) => [p.id, p]));

    const threads = await Promise.all(
      [...threadMap.values()].map(async (t) => {
        const peer = peerLookup.get(t.peerId) ?? null;
        // Attach anonymized medical card & latest BP snapshot when staff inspects DUTY_DOCTOR thread
        const patientSnapshot =
          role !== UserRole.CITIZEN && peer?.role === UserRole.CITIZEN
            ? await buildAnonymizedPatientSnapshot(t.peerId)
            : null;

        return {
          threadKey: `${t.peerId}:${t.chatType}`,
          peerId: t.peerId,
          chatType: t.chatType,
          peer,
          unreadCount: t.unreadCount,
          patientSnapshot,
          lastMessage: {
            id: t.lastMessage.id,
            senderId: t.lastMessage.senderId,
            receiverId: t.lastMessage.receiverId,
            chatType: t.lastMessage.chatType,
            message: t.lastMessage.message,
            isRead: t.lastMessage.isRead,
            createdAt: t.lastMessage.createdAt.toISOString(),
          },
        };
      }),
    );

    res.json({
      success: true,
      data: { threads },
    });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// 4. Shared message history loader (GET /api/consultations & GET /api/consultations/messages)
// ---------------------------------------------------------------------------
async function handleGetMessages(
  userId: string,
  role: UserRole,
  peerId: string | null,
  chatType?: ChatType,
) {
  if (peerId) {
    const unreadRows = await prisma.consultationMessage.findMany({
      where: {
        senderId: peerId,
        receiverId: userId,
        isRead: false,
        ...(chatType ? { chatType } : {}),
      },
      select: { id: true },
    });

    if (unreadRows.length > 0) {
      const ids = unreadRows.map((r) => r.id);
      await prisma.consultationMessage.updateMany({
        where: { id: { in: ids } },
        data: { isRead: true },
      });
      emitChatRead({ messageIds: ids, readerId: userId }, [peerId]);
    }
  }

  const messages = await prisma.consultationMessage.findMany({
    where: peerId
      ? {
          OR: [
            { senderId: userId, receiverId: peerId },
            { senderId: peerId, receiverId: userId },
          ],
          ...(chatType ? { chatType } : {}),
        }
      : {
          OR: [{ senderId: userId }, { receiverId: userId }],
          ...(chatType ? { chatType } : {}),
        },
    orderBy: { createdAt: 'asc' },
    take: 150,
  });

  const patientSnapshot =
    peerId && role !== UserRole.CITIZEN ? await buildAnonymizedPatientSnapshot(peerId) : null;

  return { messages, patientSnapshot };
}

consultationsRouter.get('/', async (req, res, next) => {
  try {
    const peerId = typeof req.query.peerId === 'string' ? req.query.peerId.trim() : null;
    const chatType =
      typeof req.query.chatType === 'string' &&
      Object.values(ChatType).includes(req.query.chatType as ChatType)
        ? (req.query.chatType as ChatType)
        : undefined;

    const data = await handleGetMessages(req.auth!.sub, req.auth!.role, peerId, chatType);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

consultationsRouter.get('/messages', async (req, res, next) => {
  try {
    const peerId = typeof req.query.peerId === 'string' ? req.query.peerId.trim() : null;
    const chatType =
      typeof req.query.chatType === 'string' &&
      Object.values(ChatType).includes(req.query.chatType as ChatType)
        ? (req.query.chatType as ChatType)
        : undefined;

    const data = await handleGetMessages(req.auth!.sub, req.auth!.role, peerId, chatType);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// 5. POST /api/consultations & POST /api/consultations/messages — Two-channel real-time hub
// ---------------------------------------------------------------------------
const SendMessageSchema = z.object({
  receiverId: z.string().trim().optional(),
  chatType: ChatTypeEnum.default(ChatType.DUTY_DOCTOR),
  message: z.string().trim().min(1, 'Habar teksti boş bolup bilmez').max(2000),
});

async function handleSendConsultationMessage(
  senderId: string,
  senderRole: UserRole,
  senderRegion: Region,
  body: z.infer<typeof SendMessageSchema>,
) {
  let targetReceiverId = body.receiverId?.trim() || '';

  // Dynamic routing when a Citizen initiates PERSONAL_DOCTOR or DUTY_DOCTOR without specifying receiverId
  if (!targetReceiverId && senderRole === UserRole.CITIZEN) {
    if (body.chatType === ChatType.PERSONAL_DOCTOR) {
      const ownProfile = await prisma.patientProfile.findUnique({
        where: { userId: senderId },
        select: { personalDoctorId: true },
      });
      if (!ownProfile?.personalDoctorId) {
        throw HttpError.badRequest(
          'Size entek şahsy lukman birikdirilmedik. Nobatçy lukman (DUTY_DOCTOR) kanalyny saýlaň.',
        );
      }
      targetReceiverId = ownProfile.personalDoctorId;
    } else if (body.chatType === ChatType.DUTY_DOCTOR) {
      // Prefer on-duty doctor in citizen's region, else any active on-duty doctor
      const regionalDuty = await queryOnDutyDoctors({ region: senderRegion });
      const generalDuty = regionalDuty.length > 0 ? regionalDuty : await queryOnDutyDoctors();
      if (generalDuty.length > 0) {
        targetReceiverId = generalDuty[0].doctorId;
      } else {
        const fallbackDoc = await prisma.user.findFirst({
          where: { role: UserRole.DOCTOR, isActive: true },
          select: { id: true },
        });
        if (!fallbackDoc) {
          throw HttpError.notFound('Häzirki wagtda elýeterli nobatçy lukman tapylmady');
        }
        targetReceiverId = fallbackDoc.id;
      }
    }
  }

  if (!targetReceiverId) {
    throw HttpError.badRequest('Alyjyny (receiverId) görkeziň');
  }
  if (targetReceiverId === senderId) {
    throw HttpError.badRequest('Özüňize habar iberip bolmaýar');
  }

  const receiver = await prisma.user.findFirst({
    where: { id: targetReceiverId, isActive: true },
    select: { id: true, role: true, specialization: true, region: true },
  });
  if (!receiver) {
    throw HttpError.notFound('Alyjy ulanyjy tapylmady');
  }

  // If Citizen sends PERSONAL_DOCTOR message to a different doctor while having an assigned personalDoctorId, enforce or verify
  if (senderRole === UserRole.CITIZEN && body.chatType === ChatType.PERSONAL_DOCTOR) {
    const ownProfile = await prisma.patientProfile.findUnique({
      where: { userId: senderId },
      select: { personalDoctorId: true },
    });
    if (ownProfile?.personalDoctorId && ownProfile.personalDoctorId !== receiver.id) {
      throw HttpError.badRequest(
        'Şahsy lukman kanaly diňe size bellenen şahsy lukman üçin niýetlenendir',
      );
    }
  }

  // Automatically attach anonymized medical card + latest BP telemetry snapshot on DUTY_DOCTOR channel
  const patientSnapshot =
    senderRole === UserRole.CITIZEN && body.chatType === ChatType.DUTY_DOCTOR
      ? await buildAnonymizedPatientSnapshot(senderId)
      : null;

  const created = await prisma.consultationMessage.create({
    data: {
      senderId,
      receiverId: receiver.id,
      chatType: body.chatType,
      message: body.message,
    },
  });

  const payload: ChatMessagePayload = {
    id: created.id,
    senderId: created.senderId,
    receiverId: created.receiverId,
    chatType: created.chatType,
    message: created.message,
    isRead: created.isRead,
    ...(patientSnapshot ? { patientSnapshot } : {}),
    createdAt: created.createdAt.toISOString(),
  };

  emitChatNewMessage(payload);

  return {
    message: payload,
    routedDoctor:
      receiver.role === UserRole.DOCTOR
        ? {
            id: receiver.id,
            specialization: receiver.specialization,
            region: receiver.region,
          }
        : null,
    patientSnapshot,
  };
}

consultationsRouter.post('/', validate(SendMessageSchema), async (req, res, next) => {
  try {
    const data = await handleSendConsultationMessage(
      req.auth!.sub,
      req.auth!.role,
      req.auth!.region,
      req.validated!.body as z.infer<typeof SendMessageSchema>,
    );
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

consultationsRouter.post('/messages', validate(SendMessageSchema), async (req, res, next) => {
  try {
    const data = await handleSendConsultationMessage(
      req.auth!.sub,
      req.auth!.role,
      req.auth!.region,
      req.validated!.body as z.infer<typeof SendMessageSchema>,
    );
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// 6. POST /api/consultations/read — Mark messages read + emit chat:read
// ---------------------------------------------------------------------------
const MarkReadSchema = z.object({
  peerId: z.string().trim().min(1, 'Söhbetdeşi görkeziň'),
  chatType: ChatTypeEnum.optional(),
});

consultationsRouter.post('/read', validate(MarkReadSchema), async (req, res, next) => {
  try {
    const readerId = req.auth!.sub;
    const { peerId, chatType } = req.validated!.body as z.infer<typeof MarkReadSchema>;

    const unread = await prisma.consultationMessage.findMany({
      where: {
        senderId: peerId,
        receiverId: readerId,
        isRead: false,
        ...(chatType ? { chatType } : {}),
      },
      select: { id: true },
    });

    const ids = unread.map((m) => m.id);
    if (ids.length > 0) {
      await prisma.consultationMessage.updateMany({
        where: { id: { in: ids } },
        data: { isRead: true },
      });
      emitChatRead({ messageIds: ids, readerId }, [peerId]);
    }

    res.json({
      success: true,
      data: { markedReadCount: ids.length, messageIds: ids },
    });
  } catch (err) {
    next(err);
  }
});
