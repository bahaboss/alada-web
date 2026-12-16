import { Router } from 'express';
import {
  BrigadeSpecialization,
  BrigadeStatus,
  EmergencyStatus,
  FacilityType,
  REGION_LABELS,
  Region,
  UserRole,
} from '@alada/shared';
import { prisma } from '../lib/prisma.js';
import { REGION_CENTERS } from '../utils/geo.js';
import { parseJsonStringArray } from '../utils/serializers.js';
import { DEFAULT_SITE_PAGES, ensureSiteSettings } from './admin-cms.routes.js';

export const publicRouter = Router();

// ---------------------------------------------------------------------------
// GET /api/public/stats — Live Landing Page KPI counters
// ---------------------------------------------------------------------------
publicRouter.get('/stats', async (_req, res, next) => {
  try {
    const [
      totalProfiles,
      citizenUsers,
      wardCount,
      elderlyProfiles,
      activeBrigades,
      totalBrigades,
      totalHospitals,
      totalPharmacies24x7,
      completedEmergencies,
      activeBloodDonors,
    ] = await Promise.all([
      prisma.patientProfile.count(),
      prisma.user.count({ where: { role: UserRole.CITIZEN, isActive: true } }),
      prisma.wardDependent.count(),
      prisma.patientProfile.count({ where: { age: { gte: 60 } } }),
      prisma.brigade.count({
        where: { status: { in: [BrigadeStatus.AVAILABLE, BrigadeStatus.BUSY] } },
      }),
      prisma.brigade.count(),
      prisma.facility.count({ where: { type: FacilityType.HOSPITAL } }),
      prisma.facility.count({ where: { type: FacilityType.PHARMACY, is24x7: true } }),
      prisma.emergencyCall.count({ where: { status: EmergencyStatus.COMPLETED } }),
      prisma.bloodDonation.count({ where: { status: 'ACTIVE' } }),
    ]);

    res.json({
      success: true,
      data: {
        totalPeopleCaredFor: totalProfiles,
        registeredCitizens: citizenUsers,
        registeredElderlyAndWards: Math.max(wardCount, elderlyProfiles),
        wardLinksCount: wardCount,
        activeBrigades,
        totalBrigades,
        totalHospitals,
        totalPharmacies24x7,
        regionsCovered: Object.keys(Region).length,
        completedEmergencyResponses: completedEmergencies,
        activeBloodDonors,
        updatedAt: new Date().toISOString(),
      },
    });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// GET /api/public/regions-network — Facilities & brigades across all 7 regions
// ---------------------------------------------------------------------------
publicRouter.get('/regions-network', async (_req, res, next) => {
  try {
    const [facilities, brigades] = await Promise.all([
      prisma.facility.findMany({ orderBy: { name: 'asc' } }),
      prisma.brigade.findMany({ orderBy: { code: 'asc' } }),
    ]);

    const regions = (Object.values(Region) as Region[]).map((region) => {
      const regionFacilities = facilities.filter((f) => f.region === region);
      const regionBrigades = brigades.filter((b) => b.region === region);

      const hospitals = regionFacilities
        .filter((f) => f.type === FacilityType.HOSPITAL)
        .map((h) => ({
          id: h.id,
          name: h.name,
          region: h.region,
          address: h.address,
          gpsLat: h.gpsLat,
          gpsLng: h.gpsLng,
          is24x7: h.is24x7,
          phone: h.phone,
          departments: parseJsonStringArray(h.departmentsJson),
        }));

      const pharmacies = regionFacilities
        .filter((f) => f.type === FacilityType.PHARMACY)
        .map((p) => ({
          id: p.id,
          name: p.name,
          region: p.region,
          address: p.address,
          gpsLat: p.gpsLat,
          gpsLng: p.gpsLng,
          is24x7: p.is24x7,
          phone: p.phone,
          availableMedicines: parseJsonStringArray(p.availableMedicinesJson),
        }));

      return {
        region,
        labelTk: REGION_LABELS[region],
        center: REGION_CENTERS[region],
        hospitals,
        pharmacies24x7: pharmacies.filter((p) => p.is24x7),
        allPharmacies: pharmacies,
        brigades: {
          total: regionBrigades.length,
          available: regionBrigades.filter((b) => b.status === BrigadeStatus.AVAILABLE).length,
          busy: regionBrigades.filter((b) => b.status === BrigadeStatus.BUSY).length,
          offline: regionBrigades.filter((b) => b.status === BrigadeStatus.OFFLINE).length,
          bySpecialization: {
            cardiology: regionBrigades.filter(
              (b) => b.specialization === BrigadeSpecialization.CARDIOLOGY,
            ).length,
            reanimation: regionBrigades.filter(
              (b) => b.specialization === BrigadeSpecialization.REANIMATION,
            ).length,
            general: regionBrigades.filter(
              (b) => b.specialization === BrigadeSpecialization.GENERAL,
            ).length,
          },
          items: regionBrigades.map((b) => ({
            id: b.id,
            code: b.code,
            specialization: b.specialization,
            status: b.status,
            currentLat: b.currentLat,
            currentLng: b.currentLng,
            facilityId: b.facilityId,
          })),
        },
      };
    });

    res.json({
      success: true,
      data: { regions },
    });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// GET /api/public/site-config — Public Website Settings, Pages & Published News
// ---------------------------------------------------------------------------
publicRouter.get('/site-config', async (_req, res, next) => {
  try {
    const [settings, news] = await Promise.all([
      ensureSiteSettings(),
      prisma.siteNewsPost.findMany({
        where: { isPublished: true },
        orderBy: { createdAt: 'desc' },
        take: 12,
      }),
    ]);

    let pages = [...DEFAULT_SITE_PAGES];
    try {
      const parsed = JSON.parse(settings.pagesConfigJson);
      if (Array.isArray(parsed) && parsed.length > 0) pages = parsed;
    } catch {
      // keep default pages
    }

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
          pages,
        },
        news,
      },
    });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// GET /api/public/trainings — Open First-Aid & Emergency Trainings (No login required)
// ---------------------------------------------------------------------------
const STARTER_TRAININGS = [
  {
    titleTk: 'Ýürek duranda göni döş massažy (CPR)',
    categoryTk: 'Gyssagly Reanimasiýa',
    summaryTk: 'Huşuny ýitiren we dem almaýan adama tiz kömek gelýänçä janyny halas ediji döş basyşlarynyň dogry tehnikasy.',
    steps: [
      'Howpsuzlygy barlaň, näsagyň egninden silkip sesleniň we derrew 03 / ALADA SOS çagyryň.',
      'Näsagy gaty tekiz ýerde arkan ýatyryň, döş süňküniň ortasyna iki eliňizi üst-üste goýuň.',
      'Tirsekleriňizi epmän minutda 100–120 tizlikde, 5–6 sm çuňlukda yzygiderli basyň.',
      'Tiz kömek brigadasy gelýänçä ýa-da näsag özbaşdak dem alýança bes etmäň.',
    ],
    mediaType: 'IMAGE',
    mediaUrl: null,
    durationLabel: '3 min',
  },
  {
    titleTk: 'Güýçli gan akmany tiz duruzmak',
    categoryTk: 'Şikes we Ýara',
    summaryTk: 'Kesik ýa-da şikes netijesinde güýçli gan akýan ýagdaýda basyşly daňy we žgut goýmagyň düzgünleri.',
    steps: [
      'Arassa steril hasa ýa-da arassa mata bilen gönüden-göni ýaranyň üstünden güýçli basyň.',
      'Şikeslenen eli ýa-da aýagy ýürek derejesinden ýokary galdyryň.',
      'Eger gan akma durmasa, ilkinji matany aýyrman üstünden ikinji gatlak goýup berk daňyň.',
      'Arterial gyzyl gan çüwdürýän bolsa, ýaradan 5–7 sm ýokaryk žgut goýup wagtyny belläň.',
    ],
    mediaType: 'IMAGE',
    mediaUrl: null,
    durationLabel: '2 min',
  },
  {
    titleTk: 'Gyzgyn suw ýa-da ot ýanygynda ilkinji kömek',
    categoryTk: 'Ýanyk',
    summaryTk: 'Ýanyk ýerini dogry sowatmak we howply ýalňyşlyklardan (ýag, diş pastasy çalmak) gaça durmak.',
    steps: [
      'Ýanyk ýerini 10–15 minut salkyn (buz däl!) akar suwuň aşagynda saklaň.',
      'Ýanyk töweregindäki ýüzük, sagat we dar eşikleri çiş döremezden öň aýryň.',
      'Hiç haçan ýag, gaýmak ýa-da diş pastasy çalmaň we suwly gabarçaklary ýarmaň.',
      'Arassa steril salfetka bilen ýeňilje örtüň; uly ýanykda derrew hassahana ýüz tutuň.',
    ],
    mediaType: 'IMAGE',
    mediaUrl: null,
    durationLabel: '2 min',
  },
  {
    titleTk: 'Bokurdaga zat duranda Heimlich usuly',
    categoryTk: 'Dem alyş',
    summaryTk: 'Nahar ýa-da keseki jisim bokurdaga durup dem alyp bilmeýän adama tiz kömek bermek.',
    steps: [
      'Eger adam üsgürip bilýän bolsa, güýçli üsgürmegini dowam etdirmegini haýyş ediň.',
      'Dem alyp we gürläp bilmeýän bolsa, arkasyndan gujaklap, öňe birneme egip pilçeleriniň arasyna 5 gezek kakyň.',
      'Kömek etmese, ýumrugyňyzy göbeginiň ýokarsyna goýup, beýleki eliňiz bilen içine we ýokaryk 5 gezek çalt gysyň.',
      'Jisim çykýança gezekleşdirip dowam ediň we zerur bolsa 03 / SOS çagyryň.',
    ],
    mediaType: 'IMAGE',
    mediaUrl: null,
    durationLabel: '2 min',
  },
];

publicRouter.get('/trainings', async (_req, res, next) => {
  try {
    const count = await prisma.firstAidTraining.count();
    if (count === 0) {
      await prisma.firstAidTraining.createMany({
        data: STARTER_TRAININGS.map((t) => ({
          titleTk: t.titleTk,
          categoryTk: t.categoryTk,
          summaryTk: t.summaryTk,
          stepsJson: JSON.stringify(t.steps),
          mediaType: t.mediaType,
          mediaUrl: t.mediaUrl,
          durationLabel: t.durationLabel,
          isPublished: true,
        })),
      });
    }

    const trainings = await prisma.firstAidTraining.findMany({
      where: { isPublished: true },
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
