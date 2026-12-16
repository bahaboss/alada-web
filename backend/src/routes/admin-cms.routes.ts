import fs from 'node:fs/promises';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { FacilityType, REGION_LABELS, Region, UserRole } from '@alada/shared';
import { prisma } from '../lib/prisma.js';
import { recordAuditLog } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { HttpError } from '../utils/http-error.js';
import { parseJsonStringArray } from '../utils/serializers.js';

export const adminCmsRouter = Router();

const RegionEnum = z.enum(Object.values(Region) as [Region, ...Region[]]);

export interface PageCmsConfig {
  path: string;
  titleTk: string;
  subtitleTk: string;
  enabled: boolean;
}

export const DEFAULT_SITE_PAGES: readonly PageCmsConfig[] = [
  { path: '/', titleTk: 'Baş sahypa', subtitleTk: 'ALADA Gyssagly kömek we AI Dermanhana', enabled: true },
  { path: '/portal/pharmacy-ai', titleTk: 'AI Dermanhana', subtitleTk: 'Agyry kartasy, derman düzümi we onlaýn zakaz', enabled: true },
  { path: '/regions', titleTk: 'Welaýatlar ulgamy', subtitleTk: 'Ähli welaýatlardaky hassahanalar we dermanhanalar', enabled: true },
  { path: '/statistics', titleTk: 'Statistika', subtitleTk: 'Açyk milli saglyk görkezijileri', enabled: true },
  { path: '/devices', titleTk: 'ALADA Watch & Mobil', subtitleTk: 'Wear OS we smartfon goşundylary', enabled: true },
  { path: '/system', titleTk: 'Ulgam we Howpsuzlyk', subtitleTk: 'Maglumat goragy we tehnologiýalar', enabled: true },
];

export async function ensureSiteSettings(adminId?: string | null) {
  return prisma.siteSettings.upsert({
    where: { id: 'default' },
    create: {
      id: 'default',
      pagesConfigJson: JSON.stringify(DEFAULT_SITE_PAGES),
      updatedByAdminId: adminId ?? null,
    },
    update: {},
  });
}

function parsePagesConfig(raw: string): PageCmsConfig[] {
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as PageCmsConfig[];
    }
  } catch {
    // fallback to defaults
  }
  return [...DEFAULT_SITE_PAGES];
}

// ---------------------------------------------------------------------------
// 1. GET /api/alada-core-admin/cms/stats — Full Platform & AI Pharmacy Stats
// ---------------------------------------------------------------------------
adminCmsRouter.get('/stats', async (_req, res, next) => {
  try {
    const [
      citizens,
      wards,
      doctors,
      dispatchers,
      pharmacies,
      hospitals,
      brigades,
      emergencies,
      activeEmergencies,
      knowledgeDocs,
      knowledgeChunks,
      orders,
      newsPosts,
      aiConfig,
    ] = await Promise.all([
      prisma.user.count({ where: { role: UserRole.CITIZEN } }),
      prisma.wardDependent.count(),
      prisma.user.count({ where: { role: UserRole.DOCTOR } }),
      prisma.user.count({ where: { role: UserRole.DISPATCHER } }),
      prisma.facility.findMany({ where: { type: FacilityType.PHARMACY } }),
      prisma.facility.count({ where: { type: FacilityType.HOSPITAL } }),
      prisma.brigade.count(),
      prisma.emergencyCall.count(),
      prisma.emergencyCall.count({
        where: { status: { in: ['COUNTDOWN', 'PENDING', 'DISPATCHED', 'EN_ROUTE', 'ARRIVED'] } },
      }),
      prisma.knowledgeDocument.count(),
      prisma.knowledgeChunk.count(),
      prisma.pharmacyOrder.findMany({ select: { status: true } }),
      prisma.siteNewsPost.count(),
      prisma.aiAgentConfig.findUnique({ where: { id: 'default' } }),
    ]);

    const pharmacies24x7 = pharmacies.filter((p) => p.is24x7).length;
    const totalMedicineItems = pharmacies.reduce(
      (sum, p) => sum + parseJsonStringArray(p.availableMedicinesJson).length,
      0,
    );

    const ordersByStatus = {
      pending: orders.filter((o) => o.status === 'PENDING').length,
      confirmed: orders.filter((o) => o.status === 'CONFIRMED').length,
      delivering: orders.filter((o) => o.status === 'DELIVERING').length,
      completed: orders.filter((o) => o.status === 'COMPLETED').length,
      cancelled: orders.filter((o) => o.status === 'CANCELLED').length,
      total: orders.length,
    };

    const byRegion = Object.values(Region).map((region) => {
      const regPharmacies = pharmacies.filter((p) => p.region === region);
      return {
        region,
        labelTk: REGION_LABELS[region],
        pharmaciesCount: regPharmacies.length,
        pharmacies24x7Count: regPharmacies.filter((p) => p.is24x7).length,
      };
    });

    res.json({
      success: true,
      data: {
        summary: {
          citizens,
          wards,
          doctors,
          dispatchers,
          totalPharmacies: pharmacies.length,
          pharmacies24x7,
          totalHospitals: hospitals,
          totalMedicineItems,
          brigades,
          emergencies,
          activeEmergencies,
          knowledgeDocs,
          knowledgeChunks,
          newsPosts,
          aiAgentActive: Boolean(aiConfig?.isActive),
          aiHasApiKey: Boolean(aiConfig?.encryptedApiKey),
          aiProvider: aiConfig?.provider ?? 'GEMINI',
        },
        ordersByStatus,
        byRegion,
      },
    });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// 2. GET & PUT /api/alada-core-admin/cms/settings — Full Website & Pages CMS
// ---------------------------------------------------------------------------
adminCmsRouter.get('/settings', async (req, res, next) => {
  try {
    const settings = await ensureSiteSettings(req.auth?.sub);
    res.json({
      success: true,
      data: {
        settings: {
          siteTitleTk: settings.siteTitleTk,
          taglineTk: settings.taglineTk,
          heroTitleTk: settings.heroTitleTk,
          heroSubtitleTk: settings.heroSubtitleTk,
          heroBannerUrl: settings.heroBannerUrl,
          contactPhone: settings.contactPhone,
          contactEmail: settings.contactEmail,
          emergencyHotline: settings.emergencyHotline,
          pages: parsePagesConfig(settings.pagesConfigJson),
          updatedAt: settings.updatedAt.toISOString(),
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

const UpdateSiteSettingsSchema = z.object({
  siteTitleTk: z.string().trim().min(2).max(160).optional(),
  taglineTk: z.string().trim().min(2).max(200).optional(),
  heroTitleTk: z.string().trim().min(2).max(220).optional(),
  heroSubtitleTk: z.string().trim().min(2).max(400).optional(),
  heroBannerUrl: z.string().trim().max(500).optional().nullable(),
  contactPhone: z.string().trim().min(3).max(40).optional(),
  contactEmail: z.string().trim().email('E-poçta nädogry').optional(),
  emergencyHotline: z.string().trim().min(2).max(20).optional(),
  pages: z
    .array(
      z.object({
        path: z.string().trim().min(1),
        titleTk: z.string().trim().min(1).max(120),
        subtitleTk: z.string().trim().max(240),
        enabled: z.boolean(),
      }),
    )
    .optional(),
});

adminCmsRouter.put('/settings', validate(UpdateSiteSettingsSchema), async (req, res, next) => {
  try {
    await ensureSiteSettings(req.auth?.sub);
    const body = req.validated!.body as z.infer<typeof UpdateSiteSettingsSchema>;

    const updated = await prisma.siteSettings.update({
      where: { id: 'default' },
      data: {
        ...(body.siteTitleTk !== undefined ? { siteTitleTk: body.siteTitleTk } : {}),
        ...(body.taglineTk !== undefined ? { taglineTk: body.taglineTk } : {}),
        ...(body.heroTitleTk !== undefined ? { heroTitleTk: body.heroTitleTk } : {}),
        ...(body.heroSubtitleTk !== undefined ? { heroSubtitleTk: body.heroSubtitleTk } : {}),
        ...(body.heroBannerUrl !== undefined ? { heroBannerUrl: body.heroBannerUrl || null } : {}),
        ...(body.contactPhone !== undefined ? { contactPhone: body.contactPhone } : {}),
        ...(body.contactEmail !== undefined ? { contactEmail: body.contactEmail } : {}),
        ...(body.emergencyHotline !== undefined ? { emergencyHotline: body.emergencyHotline } : {}),
        ...(body.pages !== undefined ? { pagesConfigJson: JSON.stringify(body.pages) } : {}),
        updatedByAdminId: req.auth!.sub,
      },
    });

    await recordAuditLog({
      actorUserId: req.auth!.sub,
      action: 'SITE_SETTINGS_UPDATED',
      targetEntity: 'SiteSettings',
      targetId: updated.id,
      details: { siteTitleTk: updated.siteTitleTk },
    });

    res.json({
      success: true,
      data: {
        settings: {
          siteTitleTk: updated.siteTitleTk,
          taglineTk: updated.taglineTk,
          heroTitleTk: updated.heroTitleTk,
          heroSubtitleTk: updated.heroSubtitleTk,
          heroBannerUrl: updated.heroBannerUrl,
          contactPhone: updated.contactPhone,
          contactEmail: updated.contactEmail,
          emergencyHotline: updated.emergencyHotline,
          pages: parsePagesConfig(updated.pagesConfigJson),
          updatedAt: updated.updatedAt.toISOString(),
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// 3. POST /api/alada-core-admin/cms/upload-image — Upload PNG/JPG/WEBP image
// ---------------------------------------------------------------------------
const UploadImageSchema = z.object({
  fileName: z.string().trim().min(1).max(120).default('image.png'),
  dataUrl: z.string().min(30, 'Surat maglumaty nädogry'),
});

adminCmsRouter.post('/upload-image', validate(UploadImageSchema), async (req, res, next) => {
  try {
    const body = req.validated!.body as z.infer<typeof UploadImageSchema>;
    const match = body.dataUrl.match(/^data:image\/(png|jpeg|jpg|webp|gif);base64,(.+)$/i);
    if (!match) {
      throw HttpError.badRequest('Diňe PNG, JPG, WEBP ýa-da GIF surat formaty goldanylýar');
    }

    const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length > 5 * 1024 * 1024) {
      throw HttpError.badRequest('Suratyň ölçegi 5 MB-dan uly bolmaly däl');
    }

    const uploadsDir = path.resolve(process.cwd(), 'uploads');
    await fs.mkdir(uploadsDir, { recursive: true });
    const safeName = `alada-${Date.now()}-${randomBytes(4).toString('hex')}.${ext}`;
    await fs.writeFile(path.join(uploadsDir, safeName), buffer);

    const imageUrl = `/uploads/${safeName}`;
    res.status(201).json({
      success: true,
      data: { imageUrl, bytes: buffer.length },
    });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// 4. GET/POST/PATCH/DELETE /api/alada-core-admin/cms/news — News & Updates
// ---------------------------------------------------------------------------
adminCmsRouter.get('/news', async (_req, res, next) => {
  try {
    const posts = await prisma.siteNewsPost.findMany({
      orderBy: { createdAt: 'desc' },
    });
    res.json({ success: true, data: { posts } });
  } catch (err) {
    next(err);
  }
});

const CreateNewsSchema = z.object({
  titleTk: z.string().trim().min(3, 'Sözbaşyny giriziň').max(200),
  summaryTk: z.string().trim().min(5, 'Gysgaça beýanyny giriziň').max(400),
  contentTk: z.string().trim().min(10, 'Doly mazmunyny giriziň').max(8000),
  categoryTk: z.string().trim().min(2).max(60).default('Täzelik'),
  imageUrl: z.string().trim().max(600).optional().nullable(),
  isPublished: z.boolean().default(true),
});

adminCmsRouter.post('/news', validate(CreateNewsSchema), async (req, res, next) => {
  try {
    const body = req.validated!.body as z.infer<typeof CreateNewsSchema>;
    const post = await prisma.siteNewsPost.create({
      data: {
        titleTk: body.titleTk,
        summaryTk: body.summaryTk,
        contentTk: body.contentTk,
        categoryTk: body.categoryTk,
        imageUrl: body.imageUrl || null,
        isPublished: body.isPublished,
        authorAdminId: req.auth!.sub,
      },
    });
    await recordAuditLog({
      actorUserId: req.auth!.sub,
      action: 'SITE_NEWS_CREATED',
      targetEntity: 'SiteNewsPost',
      targetId: post.id,
      details: { titleTk: post.titleTk },
    });
    res.status(201).json({ success: true, data: { post } });
  } catch (err) {
    next(err);
  }
});

adminCmsRouter.patch('/news/:id', async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.siteNewsPost.findUnique({ where: { id } });
    if (!existing) throw HttpError.notFound('Täzelik tapylmady');

    const isPublished =
      typeof req.body?.isPublished === 'boolean' ? req.body.isPublished : !existing.isPublished;
    const post = await prisma.siteNewsPost.update({
      where: { id },
      data: { isPublished },
    });
    res.json({ success: true, data: { post } });
  } catch (err) {
    next(err);
  }
});

adminCmsRouter.delete('/news/:id', async (req, res, next) => {
  try {
    const id = String(req.params.id);
    await prisma.siteNewsPost.delete({ where: { id } });
    res.json({ success: true, data: { deletedId: id } });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// 5. GET/POST/PATCH/DELETE /api/alada-core-admin/cms/pharmacies — Manual & Map CRUD
// ---------------------------------------------------------------------------
adminCmsRouter.get('/pharmacies', async (_req, res, next) => {
  try {
    const facilities = await prisma.facility.findMany({
      where: { type: FacilityType.PHARMACY },
      orderBy: [{ region: 'asc' }, { name: 'asc' }],
    });

    res.json({
      success: true,
      data: {
        pharmacies: facilities.map((p) => ({
          id: p.id,
          name: p.name,
          region: p.region,
          regionLabelTk: REGION_LABELS[p.region],
          address: p.address,
          phone: p.phone,
          is24x7: p.is24x7,
          workingHours: p.workingHours,
          gpsLat: p.gpsLat,
          gpsLng: p.gpsLng,
          availableMedicines: parseJsonStringArray(p.availableMedicinesJson),
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

const UpsertPharmacySchema = z.object({
  name: z.string().trim().min(2, 'Dermanhananyň adyny giriziň').max(160),
  region: RegionEnum,
  address: z.string().trim().min(3, 'Salgyny giriziň').max(260),
  phone: z.string().trim().min(5, 'Telefon belgisini giriziň').max(40),
  gpsLat: z.coerce.number().min(-90).max(90),
  gpsLng: z.coerce.number().min(-180).max(180),
  is24x7: z.boolean().default(false),
  workingHours: z.string().trim().min(3).max(80).default('08:00 - 22:00'),
  availableMedicines: z.array(z.string().trim().min(1)).default([]),
});

adminCmsRouter.post('/pharmacies', validate(UpsertPharmacySchema), async (req, res, next) => {
  try {
    const body = req.validated!.body as z.infer<typeof UpsertPharmacySchema>;
    const created = await prisma.facility.create({
      data: {
        type: FacilityType.PHARMACY,
        name: body.name,
        region: body.region,
        address: body.address,
        phone: body.phone,
        gpsLat: body.gpsLat,
        gpsLng: body.gpsLng,
        is24x7: body.is24x7,
        workingHours: body.is24x7 ? '24/7 (Gije-gündiz)' : body.workingHours,
        availableMedicinesJson: JSON.stringify(body.availableMedicines),
      },
    });

    await recordAuditLog({
      actorUserId: req.auth!.sub,
      action: 'PHARMACY_CREATED',
      targetEntity: 'Facility',
      targetId: created.id,
      details: { name: created.name, region: created.region },
    });

    res.status(201).json({
      success: true,
      data: {
        pharmacy: {
          ...created,
          regionLabelTk: REGION_LABELS[created.region],
          availableMedicines: parseJsonStringArray(created.availableMedicinesJson),
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

adminCmsRouter.patch('/pharmacies/:id', validate(UpsertPharmacySchema.partial()), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const body = req.validated!.body as Partial<z.infer<typeof UpsertPharmacySchema>>;
    const existing = await prisma.facility.findUnique({ where: { id } });
    if (!existing) throw HttpError.notFound('Dermanhana tapylmady');

    const next24x7 = body.is24x7 ?? existing.is24x7;
    const updated = await prisma.facility.update({
      where: { id },
      data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.region !== undefined ? { region: body.region } : {}),
        ...(body.address !== undefined ? { address: body.address } : {}),
        ...(body.phone !== undefined ? { phone: body.phone } : {}),
        ...(body.gpsLat !== undefined ? { gpsLat: body.gpsLat } : {}),
        ...(body.gpsLng !== undefined ? { gpsLng: body.gpsLng } : {}),
        ...(body.is24x7 !== undefined ? { is24x7: body.is24x7 } : {}),
        ...(body.workingHours !== undefined || body.is24x7 !== undefined
          ? { workingHours: next24x7 ? '24/7 (Gije-gündiz)' : (body.workingHours ?? existing.workingHours) }
          : {}),
        ...(body.availableMedicines !== undefined
          ? { availableMedicinesJson: JSON.stringify(body.availableMedicines) }
          : {}),
      },
    });

    res.json({
      success: true,
      data: {
        pharmacy: {
          ...updated,
          regionLabelTk: REGION_LABELS[updated.region],
          availableMedicines: parseJsonStringArray(updated.availableMedicinesJson),
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

adminCmsRouter.delete('/pharmacies/:id', async (req, res, next) => {
  try {
    const id = String(req.params.id);
    await prisma.facility.delete({ where: { id } });
    res.json({ success: true, data: { deletedId: id } });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// 6. GET & PATCH /api/alada-core-admin/cms/orders — Online Pharmacy Orders
// ---------------------------------------------------------------------------
adminCmsRouter.get('/orders', async (_req, res, next) => {
  try {
    const orders = await prisma.pharmacyOrder.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        facility: {
          select: { id: true, name: true, phone: true, region: true },
        },
      },
    });
    res.json({
      success: true,
      data: {
        orders: orders.map((o) => ({
          ...o,
          orderCode: `DR-${o.id.slice(-6).toUpperCase()}`,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

const UpdateOrderStatusSchema = z.object({
  status: z.enum(['PENDING', 'CONFIRMED', 'DELIVERING', 'COMPLETED', 'CANCELLED']),
});

adminCmsRouter.patch('/orders/:id', validate(UpdateOrderStatusSchema), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const { status } = req.validated!.body as z.infer<typeof UpdateOrderStatusSchema>;
    const updated = await prisma.pharmacyOrder.update({
      where: { id },
      data: { status },
    });
    res.json({ success: true, data: { order: updated } });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// 7. POST /api/alada-core-admin/cms/upload-media & /trainings — First-Aid Trainings CMS
// ---------------------------------------------------------------------------
const UploadTrainingMediaSchema = z.object({
  fileName: z.string().trim().min(1).max(160).default('training.mp4'),
  dataUrl: z.string().min(30, 'Media maglumaty nädogry'),
});

adminCmsRouter.post(
  '/upload-media',
  validate(UploadTrainingMediaSchema),
  async (req, res, next) => {
    try {
      const body = req.validated!.body as z.infer<typeof UploadTrainingMediaSchema>;
      const match = body.dataUrl.match(
        /^data:(image\/(png|jpeg|jpg|webp|gif)|video\/(mp4|webm|ogg));base64,(.+)$/i,
      );
      if (!match) {
        throw HttpError.badRequest('Diňe PNG/JPG/WEBP surat ýa-da MP4/WEBM wideo goldanylýar');
      }
      const mime = match[1].toLowerCase();
      const isVideo = mime.startsWith('video/');
      const rawExt = (match[2] ?? match[3] ?? 'bin').toLowerCase();
      const ext = rawExt === 'jpeg' ? 'jpg' : rawExt;
      const buffer = Buffer.from(match[4], 'base64');
      if (buffer.length > 24 * 1024 * 1024) {
        throw HttpError.badRequest('Faýlyň ölçegi 24 MB-dan uly bolmaly däl');
      }

      const dir = path.resolve(process.cwd(), 'uploads', 'trainings');
      await fs.mkdir(dir, { recursive: true });
      const safeName = `training-${Date.now()}-${randomBytes(4).toString('hex')}.${ext}`;
      await fs.writeFile(path.join(dir, safeName), buffer);

      res.status(201).json({
        success: true,
        data: {
          mediaUrl: `/uploads/trainings/${safeName}`,
          mediaType: isVideo ? 'VIDEO' : 'IMAGE',
          bytes: buffer.length,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

adminCmsRouter.get('/trainings', async (_req, res, next) => {
  try {
    const trainings = await prisma.firstAidTraining.findMany({
      orderBy: { createdAt: 'desc' },
    });
    res.json({
      success: true,
      data: {
        trainings: trainings.map((t) => ({
          ...t,
          steps: parseJsonStringArray(t.stepsJson),
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

const CreateTrainingSchema = z.object({
  titleTk: z.string().trim().min(3, 'Trening adyny giriziň').max(200),
  categoryTk: z.string().trim().min(2).max(80).default('Ilkinji kömek'),
  summaryTk: z.string().trim().min(5, 'Gysgaça düşündiriş giriziň').max(600),
  steps: z.array(z.string().trim().min(2)).min(1, 'Azyndan 1 ädim giriziň').max(12),
  mediaType: z.enum(['IMAGE', 'VIDEO', 'YOUTUBE']).default('IMAGE'),
  mediaUrl: z.string().trim().max(800).optional().nullable(),
  durationLabel: z.string().trim().max(40).default('2 min'),
  isPublished: z.boolean().default(true),
});

adminCmsRouter.post('/trainings', validate(CreateTrainingSchema), async (req, res, next) => {
  try {
    const body = req.validated!.body as z.infer<typeof CreateTrainingSchema>;
    const created = await prisma.firstAidTraining.create({
      data: {
        titleTk: body.titleTk,
        categoryTk: body.categoryTk,
        summaryTk: body.summaryTk,
        stepsJson: JSON.stringify(body.steps),
        mediaType: body.mediaType,
        mediaUrl: body.mediaUrl || null,
        durationLabel: body.durationLabel,
        isPublished: body.isPublished,
      },
    });
    res.status(201).json({
      success: true,
      data: { training: { ...created, steps: body.steps } },
    });
  } catch (err) {
    next(err);
  }
});

adminCmsRouter.patch('/trainings/:id', async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.firstAidTraining.findUnique({ where: { id } });
    if (!existing) throw HttpError.notFound('Trening tapylmady');
    const isPublished =
      typeof req.body?.isPublished === 'boolean' ? req.body.isPublished : !existing.isPublished;
    const updated = await prisma.firstAidTraining.update({
      where: { id },
      data: { isPublished },
    });
    res.json({
      success: true,
      data: { training: { ...updated, steps: parseJsonStringArray(updated.stepsJson) } },
    });
  } catch (err) {
    next(err);
  }
});

adminCmsRouter.delete('/trainings/:id', async (req, res, next) => {
  try {
    const id = String(req.params.id);
    await prisma.firstAidTraining.delete({ where: { id } });
    res.json({ success: true, data: { deletedId: id } });
  } catch (err) {
    next(err);
  }
});
