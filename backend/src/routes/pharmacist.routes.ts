import { Router } from 'express';
import { z } from 'zod';
import { FacilityType, Region, UserRole } from '@alada/shared';
import { prisma } from '../lib/prisma.js';
import { authenticateJWT, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { HttpError } from '../utils/http-error.js';
import { hashPassword } from '../utils/password.js';

export const pharmacistRouter = Router();

let demoPharmacistEnsured = false;

/** Ensures a ready-to-use demo Pharmacist account (`apteka@alada.tm` / `Alada2026!`) exists. */
export async function ensureDemoPharmacistAccount(): Promise<void> {
  if (demoPharmacistEnsured) return;
  demoPharmacistEnsured = true;
  try {
    const existing = await prisma.user.findUnique({ where: { email: 'apteka@alada.tm' } });
    if (existing) return;

    const firstPharmacy = await prisma.facility.findFirst({
      where: { type: FacilityType.PHARMACY },
      orderBy: [{ is24x7: 'desc' }, { createdAt: 'asc' }],
    });

    await prisma.user.create({
      data: {
        phone: '+99365400401',
        email: 'apteka@alada.tm',
        passwordHash: await hashPassword('Alada2026!'),
        role: UserRole.PHARMACIST,
        specialization: 'Baş farmasewt / Aptekaçy',
        pharmacyFacilityId: firstPharmacy?.id ?? null,
        region: firstPharmacy?.region ?? Region.ASHGABAT,
        isActive: true,
      },
    });
  } catch {
    demoPharmacistEnsured = false;
  }
}

pharmacistRouter.use(authenticateJWT, requireRole(UserRole.PHARMACIST, UserRole.ADMIN));

// ---------------------------------------------------------------------------
// GET /api/crm/pharmacy/workspace — Pharmacist's assigned pharmacy, orders & chat threads
// ---------------------------------------------------------------------------
pharmacistRouter.get('/workspace', async (req, res, next) => {
  try {
    const actor = await prisma.user.findUnique({ where: { id: req.auth!.sub } });
    let facility = actor?.pharmacyFacilityId
      ? await prisma.facility.findUnique({ where: { id: actor.pharmacyFacilityId } })
      : null;

    if (!facility) {
      facility = await prisma.facility.findFirst({
        where: { type: FacilityType.PHARMACY },
        orderBy: [{ is24x7: 'desc' }, { createdAt: 'asc' }],
      });
    }

    const orders = await prisma.pharmacyOrder.findMany({
      where: facility && req.auth!.role === UserRole.PHARMACIST ? { facilityId: facility.id } : {},
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        facility: { select: { id: true, name: true, phone: true, workingHours: true, is24x7: true } },
      },
    });

    const chatMessages = await prisma.pharmacyChatMessage.findMany({
      where: facility && req.auth!.role === UserRole.PHARMACIST ? { facilityId: facility.id } : {},
      orderBy: { createdAt: 'asc' },
      take: 300,
    });

    // Group chat messages by citizenUserId
    const threadsMap = new Map<
      string,
      {
        citizenUserId: string;
        citizenName: string;
        facilityId: string;
        lastMessage: string;
        lastAt: string;
        messages: typeof chatMessages;
      }
    >();

    for (const msg of chatMessages) {
      const prev = threadsMap.get(msg.citizenUserId);
      if (!prev) {
        threadsMap.set(msg.citizenUserId, {
          citizenUserId: msg.citizenUserId,
          citizenName: msg.senderRole === 'CITIZEN' ? msg.senderName : 'Raýat',
          facilityId: msg.facilityId,
          lastMessage: msg.message,
          lastAt: msg.createdAt.toISOString(),
          messages: [msg],
        });
      } else {
        if (msg.senderRole === 'CITIZEN') prev.citizenName = msg.senderName;
        prev.lastMessage = msg.message;
        prev.lastAt = msg.createdAt.toISOString();
        prev.messages.push(msg);
      }
    }

    res.json({
      success: true,
      data: {
        pharmacy: facility,
        orders: orders.map((o) => ({
          ...o,
          orderCode: `DR-${o.id.slice(-6).toUpperCase()}`,
        })),
        chatThreads: [...threadsMap.values()].sort((a, b) => b.lastAt.localeCompare(a.lastAt)),
      },
    });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// PATCH /api/crm/pharmacy/orders/:id — Update online order status
// ---------------------------------------------------------------------------
const ORDER_STATUS_TK = {
  PENDING: 'garaşylýar',
  CONFIRMED: 'kabul edildi, taýýarlanýar',
  DELIVERING: 'ýolda, size eltilýär',
  COMPLETED: 'gowşuryldy',
  CANCELLED: 'ýatyryldy',
} as const;

const UpdateOrderSchema = z.object({
  status: z.enum(['PENDING', 'CONFIRMED', 'DELIVERING', 'COMPLETED', 'CANCELLED']),
});

pharmacistRouter.patch('/orders/:id', validate(UpdateOrderSchema), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const { status } = req.validated!.body as z.infer<typeof UpdateOrderSchema>;
    const updated = await prisma.pharmacyOrder.update({
      where: { id },
      data: { status },
      include: { facility: { select: { name: true } } },
    });

    // Notify the citizen inside their chat thread with this pharmacy.
    const citizen = await prisma.user.findFirst({ where: { phone: updated.customerPhone } });
    if (citizen) {
      await prisma.pharmacyChatMessage.create({
        data: {
          facilityId: updated.facilityId,
          citizenUserId: citizen.id,
          senderRole: 'PHARMACIST',
          senderName: `${updated.facility.name} (Aptekaçy)`,
          message: `Sargyt DR-${updated.id.slice(-6).toUpperCase()}: ${ORDER_STATUS_TK[status]}`,
        },
      });
    }

    res.json({ success: true, data: { order: updated } });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// POST /api/crm/pharmacy/chat/reply — Pharmacist replies directly to citizen chat
// ---------------------------------------------------------------------------
const ReplyChatSchema = z.object({
  facilityId: z.string().trim().min(2),
  citizenUserId: z.string().trim().min(2),
  message: z.string().trim().min(1, 'Jogap tekstini ýazyň').max(1000),
});

pharmacistRouter.post('/chat/reply', validate(ReplyChatSchema), async (req, res, next) => {
  try {
    const body = req.validated!.body as z.infer<typeof ReplyChatSchema>;
    const facility = await prisma.facility.findUnique({ where: { id: body.facilityId } });
    if (!facility) throw HttpError.notFound('Dermanhana tapylmady');

    const msg = await prisma.pharmacyChatMessage.create({
      data: {
        facilityId: body.facilityId,
        citizenUserId: body.citizenUserId,
        senderRole: 'PHARMACIST',
        senderName: `${facility.name} (Aptekaçy)`,
        message: body.message,
      },
    });
    res.status(201).json({ success: true, data: { message: msg } });
  } catch (err) {
    next(err);
  }
});
