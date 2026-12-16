import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { z } from 'zod';
import {
  FacilityType,
  MEDICAL_DISCLAIMER,
  REGION_LABELS,
  Region,
} from '@alada/shared';
import { prisma } from '../lib/prisma.js';
import { authenticateJWT, optionalAuthenticateJWT } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { REGION_CENTERS, haversineDistanceKm } from '../utils/geo.js';
import { parseJsonStringArray } from '../utils/serializers.js';
import { generateGroundedAiReply, searchHerbalKnowledge } from '../services/herbalRagEngine.js';
import {
  searchMedicineWithAiAgent,
  type BodyPartId,
} from '../services/pharmacyAiAgent.js';
import { HttpError } from '../utils/http-error.js';

export const pharmacyAiRouter = Router();

const RegionEnum = z.enum(Object.values(Region) as [Region, ...Region[]]);
const BodyPartEnum = z.enum([
  'HEAD',
  'THROAT',
  'CHEST',
  'STOMACH',
  'BACK',
  'JOINTS',
  'SKIN',
  'GENERAL',
]);

const AnalyzeSymptomsSchema = z.object({
  symptoms: z.string().trim().min(2, 'Alamatlary gysgaça ýazyň'),
  bodyPart: BodyPartEnum.optional().default('GENERAL'),
  questionnaire: z
    .object({
      painLevel: z.coerce.number().int().min(1).max(10).optional(),
      durationTk: z.string().trim().max(120).optional(),
      hasFever: z.boolean().optional(),
      temperatureC: z.coerce.number().min(34).max(43).optional(),
      isPregnant: z.boolean().optional(),
      ageGroup: z.enum(['CHILD', 'ADULT', 'ELDERLY']).optional(),
      chronicConditions: z.string().trim().max(300).optional(),
      allergies: z.string().trim().max(300).optional(),
    })
    .optional(),
  profileId: z.string().trim().optional().nullable(),
  gpsLat: z.coerce.number().min(-90).max(90).optional().nullable(),
  gpsLng: z.coerce.number().min(-180).max(180).optional().nullable(),
  region: RegionEnum.optional(),
});

type TriageSeverity = 'CRITICAL_SOS' | 'MODERATE' | 'LOW';

interface TriageRule {
  keywords: RegExp;
  severity: TriageSeverity;
  categoryTk: string;
  firstAidSteps: string[];
  otcGuidance: string[];
}

const CRITICAL_PATTERNS =
  /(döş\s*agyry|ýürek\s*gys|ýürek\s*agyry|infarkt|insult|ýüz\s*gyşar|dil\s*tutul|dem\s*gys|dem\s*alyp\s*bilme|boýul|huş\w*\s*ýitir|güýçli\s*gan|gan\s*akma|180|190|200|kriz|ysmaz|tutgaý)/i;

const TRIAGE_RULES: readonly TriageRule[] = [
  {
    keywords: /(baş\s*agyry|gan\s*basyş|baş\s*aýlan|gulak\s*şuwla|basyş)/i,
    severity: 'MODERATE',
    categoryTk: 'Gan basyşy we baş aýlanma alamatlary',
    firstAidSteps: [
      'Arkaýyn, şemalladylýan otagda ýarym oturan ýagdaýda dynç alyň we fiziki agramy bes ediň.',
      'Mümkin bolsa tonometr ýa-da Alada Watch arkaly gan basyşyňyzy we ýürek urşuňyzy ölçäň.',
      'Eger sistoliki basyş 155 mmHg-dan ýokary bolsa ýa-da döş agyry goşulsa, haýal etmän SOS düwmesine basyň.',
    ],
    otcGuidance: [
      ' Dermanhanada gan basyşyny ölçemek üçin elektron tonometr we lukmanyň öňki bellän gündelik serişdeleriniň bardygyny barlaň (täze reseptli dermanlary lukmansyz kabul etmäň).',
      'Köşeşdiriji ösümlik çaýlary (narpyz, çopantelpek) — diňe allergiýa ýok ýagdaýynda.',
    ],
  },
  {
    keywords: /(gyzgyn|üsgülewük|bokurdak|dümew|sowuklama|burun)/i,
    severity: 'LOW',
    categoryTk: 'Möwsümleýin sowuklama we ýokary dem alyş ýollarynyň alamatlary',
    firstAidSteps: [
      'Köp mukdarda ýyly suwuklyk içiň we otagyň howasyny çalyşyň.',
      'Beden gyzgynyny yzygiderli ölçäň; eger gyzgyn 38.8°C-dan ýokary galyp düşmese ýa-da dem gysmasy başlasa, lukmana ýüz tutuň.',
    ],
    otcGuidance: [
      'Ýyly duzly ergin bilen bokurdak çaýkamak we burun üçin izotoniki deňiz suwy spreýleri (reseptsiz).',
      'Gyzgyny düşüriji ýa-da agyry aýryjy reseptsiz serişdeleri (meselem, parasetamol topary) diňe dermanhana işgäri bilen maslahatlaşyp, allergiýa we bagyr/aşgazan ýagdaýyňyzy göz öňünde tutup ulanyň.',
    ],
  },
  {
    keywords: /(aşgazan|iýmit|gusma|iç\s*geçme|ýürek\s*bulan|garny)/i,
    severity: 'MODERATE',
    categoryTk: 'Iýmit siňdiriş ulgamynyň oňaýsyzlygy we suwuklyk ýitgisi',
    firstAidSteps: [
      'Suwsuzlanmanyň öňüni almak üçin az-azdan, ýöne ýygy-ýygydan arassa gaýnadylan ýyly suw ýa-da regidratasiýa erginini içiň.',
      'Ýagly, ajy we agyr naharlardan wagtlaýyn saklanyň; güýçli ýiti garyn agyrysy ýa-da ýokary gyzgyn peýda bolsa, keselhana ýüz tutuň.',
    ],
    otcGuidance: [
      'Oral regidratasiýa duzlary (elektrolit balansyny dikeltmek üçin reseptsiz erginler).',
      'Enterosorbent serişdeleri (dermanhanaçynyň görkezmesi boýunça, beýleki dermanlardan azyndan 1.5 sagat aralyk bilen).',
    ],
  },
  {
    keywords: /(kesik|ýanyk|ýara|çiş|uruk|ýykyl)/i,
    severity: 'MODERATE',
    categoryTk: 'Ýüzleý şikes ýa-da deri zeperlenmesi',
    firstAidSteps: [
      'Ýüzleý ýarany arassa akar suw ýa-da spirtsiz antiseptik bilen arassalaň we steril daňy goýuň.',
      'Ýanyk ýerine ýag ýa-da diş pastasy çalmaň — 10–15 minut salkyn (buz däl) suwuň aşagynda saklaň.',
    ],
    otcGuidance: [
      'Steril hasa salfetkalary, bakteriýa garşy plastyr we spirtsiz antiseptik ergin (reseptsiz ilkinji kömek toplumy).',
    ],
  },
];

// ---------------------------------------------------------------------------
// POST /api/pharmacy-ai/analyze — Safe AI First-Aid & Nearest 24/7 Facility Guide
// ---------------------------------------------------------------------------
pharmacyAiRouter.post(
  '/analyze',
  optionalAuthenticateJWT,
  validate(AnalyzeSymptomsSchema),
  async (req, res, next) => {
    try {
      const body = req.validated!.body as z.infer<typeof AnalyzeSymptomsSchema>;

      // Resolve patient profile (explicit profileId or authenticated citizen's profile)
      const profile = body.profileId
        ? await prisma.patientProfile.findUnique({ where: { id: body.profileId } })
        : req.auth?.sub
          ? await prisma.patientProfile.findUnique({ where: { userId: req.auth.sub } })
          : null;

      const effectiveRegion: Region =
        body.region ?? profile?.region ?? req.auth?.region ?? Region.ASHGABAT;

      const referencePoint =
        body.gpsLat != null && body.gpsLng != null
          ? { lat: body.gpsLat, lng: body.gpsLng }
          : profile?.gpsConsent && profile.gpsLat != null && profile.gpsLng != null
            ? { lat: profile.gpsLat, lng: profile.gpsLng }
            : REGION_CENTERS[effectiveRegion];

      // 1. Structured symptom triage (strictly non-diagnostic)
      const isCritical = CRITICAL_PATTERNS.test(body.symptoms);
      let severity: TriageSeverity = isCritical ? 'CRITICAL_SOS' : 'LOW';
      let categoryTk = 'Umumy ilkinji kömek we saglyk gözükdirmesi';
      let firstAidSteps: string[] = [
        'Arkaýyn ýagdaýda dynç alyň, suwuklyk kabul ediň we özüňizi duýşuňyzy synlaň.',
        'Alamatlar güýçlense ýa-da täze howply alamatlar goşulsa, nobatçy lukman bilen maslahatlaşyň.',
      ];
      let otcGuidance: string[] = [
        'Ýakyn 24/7 dermanhanadan elektron termometr, steril daňy serişdeleri we umumy reseptsiz ilkinji kömek serişdelerini sorap bilersiňiz.',
      ];

      if (isCritical) {
        categoryTk = 'GYSSAGLY HOWP ALAMATY — Tiz lukmançylyk kömegi talap edilýär';
        firstAidSteps = [
          'HAÝAL ETMÄŇ: Alada ulgamyndaky gyzyl SOS düwmesine basyň ýa-da dispetçer gullugyny çagyryň!',
          'Näsagy ýeke goýmaň, dar eşikleriň ýakasyny boşadyň we arassa howa akymyny üpjün ediň.',
          'Lukman gelýänçä näsaga näbelli ýa-da güýçli täsirli derman içirmäň.',
        ];
        otcGuidance = [
          'Bu ýagdaýda dermanhana gitmek bilen wagt ýitirmäň — tiz kömek brigadasyny çagyrmak hökmanydyr.',
        ];
      } else {
        for (const rule of TRIAGE_RULES) {
          if (rule.keywords.test(body.symptoms)) {
            severity = rule.severity;
            categoryTk = rule.categoryTk;
            firstAidSteps = rule.firstAidSteps;
            otcGuidance = rule.otcGuidance;
            break;
          }
        }
      }

      // 2. Patient-specific allergy & chronic condition warnings from DB
      const patientSafetyAlertsTk: string[] = [];
      if (profile?.allergies) {
        patientSafetyAlertsTk.push(
          `Allergiýa duýduryşy: Lukmançylyk kartaňyzda "${profile.allergies}" görkezilen. Islendik reseptsiz serişdäni almazdan öň dermanhana işgärine hökman aýdyň.`,
        );
      }
      if (profile?.chronicDiseases) {
        patientSafetyAlertsTk.push(
          `Dowamly ýagdaýlar: "${profile.chronicDiseases}" sebäpli alamatlara aýratyn üns beriň we şahsy lukmanyňyz bilen maslahatlaşyň.`,
        );
      }
      if (profile && profile.age >= 65 && severity === 'LOW') {
        severity = 'MODERATE';
        patientSafetyAlertsTk.push(
          `Ýaş aýratynlygy (${profile.age} ýaş): Ýaşuly näsaglarda alamatlar çalt üýtgäp bilýändigi üçin gan basyşyny we ýürek urşuny barlamak maslahat berilýär.`,
        );
      }

      // 3. Herbal Medicine Book RAG ("Türkmenistanyň dermanlyk ösümlikleri" + uploaded docs)
      const herbalMatches = isCritical ? [] : await searchHerbalKnowledge(body.symptoms, 3);
      const patientContextTk = [
        profile?.allergies ? `Allergiýa: ${profile.allergies}` : 'Allergiýa görkezilmedik',
        profile?.chronicDiseases
          ? `Dowamly keseller: ${profile.chronicDiseases}`
          : 'Dowamly kesel görkezilmedik',
        profile?.age ? `Ýaşy: ${profile.age}` : '',
      ]
        .filter(Boolean)
        .join('; ');

      const aiGrounded = isCritical
        ? {
            aiMode: 'LOCAL_RAG' as const,
            summaryTk:
              'HOWPLY ALAMAT TAPYLDY! Ösümlik ýa-da dermanhana maslahaty bilen wagt ýitirmäň, derrew SOS düwmesine basyp tiz kömek çagyryň.',
          }
        : await generateGroundedAiReply({
            symptoms: body.symptoms,
            matches: herbalMatches,
            patientContextTk,
          });

      // 3b. AI Pharmacy Medicine Search Agent (full recipe, composition, contraindications, overdose)
      const medicineAgent = await searchMedicineWithAiAgent({
        symptoms: body.symptoms,
        bodyPart: (body.bodyPart ?? 'GENERAL') as BodyPartId,
        questionnaire: body.questionnaire,
        patientContextTk,
      });

      // 4. Nearest Pharmacies (24/7 + scheduled working hours) & Nearest 3 Hospitals via Haversine distance
      const facilities = await prisma.facility.findMany();

      const pharmaciesWithDistance = facilities
        .filter((f) => f.type === FacilityType.PHARMACY)
        .map((p) => ({
          id: p.id,
          name: p.name,
          region: p.region,
          regionLabelTk: REGION_LABELS[p.region],
          address: p.address,
          phone: p.phone,
          is24x7: p.is24x7,
          workingHours: p.is24x7 ? '24/7 (Gije-gündiz)' : p.workingHours,
          gpsLat: p.gpsLat,
          gpsLng: p.gpsLng,
          distanceKm: haversineDistanceKm(referencePoint, { lat: p.gpsLat, lng: p.gpsLng }),
          availableMedicines: parseJsonStringArray(p.availableMedicinesJson),
        }))
        .sort((a, b) => a.distanceKm - b.distanceKm)
        .slice(0, 6);

      const hospitalsWithDistance = facilities
        .filter((f) => f.type === FacilityType.HOSPITAL)
        .map((h) => ({
          id: h.id,
          name: h.name,
          region: h.region,
          regionLabelTk: REGION_LABELS[h.region],
          address: h.address,
          phone: h.phone,
          is24x7: h.is24x7,
          workingHours: h.is24x7 ? '24/7' : h.workingHours,
          gpsLat: h.gpsLat,
          gpsLng: h.gpsLng,
          distanceKm: haversineDistanceKm(referencePoint, { lat: h.gpsLat, lng: h.gpsLng }),
          departments: parseJsonStringArray(h.departmentsJson),
        }))
        .sort((a, b) => a.distanceKm - b.distanceKm)
        .slice(0, 3);

      res.json({
        success: true,
        data: {
          triage: {
            severity,
            recommendImmediateSos: severity === 'CRITICAL_SOS',
            categoryTk,
            firstAidSteps,
            otcGuidance,
            patientSafetyAlertsTk,
          },
          medicineAgent,
          referenceLocation: {
            ...referencePoint,
            region: effectiveRegion,
            regionLabelTk: REGION_LABELS[effectiveRegion],
          },
          nearestPharmacies24x7: pharmaciesWithDistance,
          nearestHospitals: hospitalsWithDistance,
          herbalGuidance: {
            aiMode: aiGrounded.aiMode,
            summaryTk: aiGrounded.summaryTk,
            recommendations: herbalMatches.map((m) => ({
              id: m.chunkId,
              plantNameTk: m.plantNameTk,
              plantNameLatin: m.plantNameLatin,
              sourceBook: m.sourceBook,
              volume: m.volume,
              pageRef: m.pageRef,
              content: m.content,
              contraindications: m.contraindications,
            })),
          },
          disclaimer: MEDICAL_DISCLAIMER,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

// ---------------------------------------------------------------------------
// GET /api/pharmacy-ai/pharmacies — List all pharmacies with working hours & stock
// ---------------------------------------------------------------------------
pharmacyAiRouter.get('/pharmacies', async (req, res, next) => {
  try {
    const regionFilter =
      typeof req.query.region === 'string' && Object.values(Region).includes(req.query.region as Region)
        ? (req.query.region as Region)
        : undefined;

    const pharmacies = await prisma.facility.findMany({
      where: {
        type: FacilityType.PHARMACY,
        ...(regionFilter ? { region: regionFilter } : {}),
      },
      orderBy: [{ is24x7: 'desc' }, { name: 'asc' }],
    });

    res.json({
      success: true,
      data: {
        pharmacies: pharmacies.map((p) => ({
          id: p.id,
          name: p.name,
          region: p.region,
          regionLabelTk: REGION_LABELS[p.region],
          address: p.address,
          phone: p.phone,
          is24x7: p.is24x7,
          workingHours: p.is24x7 ? '24/7 (Gije-gündiz)' : p.workingHours,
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

// ---------------------------------------------------------------------------
// POST /api/pharmacy-ai/orders — Place an online order directly to a pharmacy
// ---------------------------------------------------------------------------
const CreatePharmacyOrderSchema = z.object({
  facilityId: z.string().trim().min(2, 'Dermanhanany saýlaň'),
  customerName: z.string().trim().min(2, 'Adyňyzy giriziň').max(120),
  customerPhone: z.string().trim().min(6, 'Telefon belgiňizi giriziň').max(30),
  deliveryAddress: z.string().trim().min(4, 'Eltip bermek üçin salgyny giriziň').max(260),
  medicineName: z.string().trim().min(2, 'Dermanyň adyny giriziň').max(200),
  quantity: z.coerce.number().int().min(1).max(20).default(1),
  notes: z.string().trim().max(400).optional().nullable(),
});

pharmacyAiRouter.post(
  '/orders',
  authenticateJWT,
  validate(CreatePharmacyOrderSchema),
  async (req, res, next) => {
    try {
      const body = req.validated!.body as z.infer<typeof CreatePharmacyOrderSchema>;
      const pharmacy = await prisma.facility.findFirst({
        where: { id: body.facilityId, type: FacilityType.PHARMACY },
      });
      if (!pharmacy) {
        throw HttpError.notFound('Saýlanan dermanhana tapylmady');
      }

      const order = await prisma.pharmacyOrder.create({
        data: {
          facilityId: pharmacy.id,
          customerName: body.customerName,
          customerPhone: body.customerPhone,
          deliveryAddress: body.deliveryAddress,
          medicineName: body.medicineName,
          quantity: body.quantity,
          notes: body.notes ?? null,
          status: 'PENDING',
        },
        include: {
          facility: {
            select: { id: true, name: true, phone: true, address: true, workingHours: true, is24x7: true },
          },
        },
      });

      const orderCode = `DR-${order.id.slice(-6).toUpperCase()}`;

      // Mirror the order into the citizen <-> pharmacist chat thread so the
      // pharmacist can accept it straight from the conversation.
      await prisma.pharmacyChatMessage.create({
        data: {
          facilityId: pharmacy.id,
          citizenUserId: req.auth!.sub,
          senderRole: 'CITIZEN',
          senderName: body.customerName,
          message: `Sargyt ${orderCode} · ${body.medicineName} × ${body.quantity}`,
        },
      });

      res.status(201).json({
        success: true,
        data: { order: { ...order, orderCode } },
      });
    } catch (err) {
      next(err);
    }
  },
);

// ---------------------------------------------------------------------------
// GET /api/pharmacy-ai/orders/mine — Citizen's own orders (matched by account phone)
// ---------------------------------------------------------------------------
pharmacyAiRouter.get('/orders/mine', authenticateJWT, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.auth!.sub } });
    if (!user?.phone) {
      res.json({ success: true, data: { orders: [] } });
      return;
    }
    const orders = await prisma.pharmacyOrder.findMany({
      where: { customerPhone: user.phone },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: { facility: { select: { id: true, name: true, phone: true } } },
    });
    res.json({
      success: true,
      data: {
        orders: orders.map((o) => ({ ...o, orderCode: `DR-${o.id.slice(-6).toUpperCase()}` })),
      },
    });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// GET & POST /api/pharmacy-ai/chat — Authenticated Citizen <-> Pharmacist Direct Chat
// ---------------------------------------------------------------------------
pharmacyAiRouter.get('/chat', authenticateJWT, async (req, res, next) => {
  try {
    const facilityId = typeof req.query.facilityId === 'string' ? req.query.facilityId.trim() : '';
    if (!facilityId) {
      res.json({ success: true, data: { messages: [] } });
      return;
    }
    const messages = await prisma.pharmacyChatMessage.findMany({
      where: {
        facilityId,
        citizenUserId: req.auth!.sub,
      },
      orderBy: { createdAt: 'asc' },
      take: 100,
    });
    res.json({ success: true, data: { messages } });
  } catch (err) {
    next(err);
  }
});

const SendPharmacyChatSchema = z.object({
  facilityId: z.string().trim().min(2, 'Dermanhanany saýlaň'),
  message: z.string().trim().min(1, 'Hatyňyzy ýazyň').max(1000),
});

pharmacyAiRouter.post(
  '/chat',
  authenticateJWT,
  validate(SendPharmacyChatSchema),
  async (req, res, next) => {
    try {
      const body = req.validated!.body as z.infer<typeof SendPharmacyChatSchema>;
      const [pharmacy, profile] = await Promise.all([
        prisma.facility.findFirst({ where: { id: body.facilityId, type: FacilityType.PHARMACY } }),
        prisma.patientProfile.findUnique({ where: { userId: req.auth!.sub } }),
      ]);
      if (!pharmacy) throw HttpError.notFound('Dermanhana tapylmady');

      const senderName = profile
        ? `${profile.firstName} ${profile.lastName}`.trim()
        : 'ALADA Raýat';

      const created = await prisma.pharmacyChatMessage.create({
        data: {
          facilityId: pharmacy.id,
          citizenUserId: req.auth!.sub,
          senderRole: 'CITIZEN',
          senderName,
          message: body.message,
        },
      });

      res.status(201).json({ success: true, data: { message: created } });
    } catch (err) {
      next(err);
    }
  },
);

// ---------------------------------------------------------------------------
// GET & POST /api/pharmacy-ai/suggestions — Citizen Proposals & AI Feedback
// ---------------------------------------------------------------------------
interface AiSuggestionEntry {
  id: string;
  userId: string | null;
  authorName: string;
  category: string;
  message: string;
  aiReplyTk: string;
  createdAt: string;
}

const SUGGESTIONS_FILE = path.resolve(process.cwd(), 'data', 'ai-suggestions.json');

function readSuggestionsStore(): AiSuggestionEntry[] {
  try {
    if (!fs.existsSync(SUGGESTIONS_FILE)) return [];
    const parsed = JSON.parse(fs.readFileSync(SUGGESTIONS_FILE, 'utf8'));
    return Array.isArray(parsed) ? (parsed as AiSuggestionEntry[]) : [];
  } catch {
    return [];
  }
}

function writeSuggestionsStore(items: AiSuggestionEntry[]): void {
  const dir = path.dirname(SUGGESTIONS_FILE);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(SUGGESTIONS_FILE, JSON.stringify(items.slice(0, 200), null, 2), 'utf8');
}

const CreateSuggestionSchema = z.object({
  category: z.string().trim().min(2).max(80).optional().default('Teklip'),
  message: z.string().trim().min(3, 'Teklibiňizi ýa-da soragyňyzy ýazyň').max(1500),
});

pharmacyAiRouter.get('/suggestions', optionalAuthenticateJWT, async (req, res, next) => {
  try {
    const all = readSuggestionsStore();
    const userId = req.auth?.sub ?? null;
    const filtered = userId ? all.filter((s) => s.userId === userId) : all.slice(0, 15);
    res.json({ success: true, data: { suggestions: filtered.slice(0, 30) } });
  } catch (err) {
    next(err);
  }
});

pharmacyAiRouter.post(
  '/suggestions',
  optionalAuthenticateJWT,
  validate(CreateSuggestionSchema),
  async (req, res, next) => {
    try {
      const body = req.validated!.body as z.infer<typeof CreateSuggestionSchema>;
      const profile = req.auth?.sub
        ? await prisma.patientProfile.findUnique({ where: { userId: req.auth.sub } })
        : null;
      const authorName = profile
        ? `${profile.firstName} ${profile.lastName}`.trim()
        : 'ALADA Ulanyjy';

      // Generate a short friendly Turkmen acknowledgment via Gemini (falls back cleanly if offline)
      let aiReplyTk =
        'Teklibiňiz ALADA serwerine üstünlikli kabul edildi! Saglyk hyzmatymyzy kämilleşdirmäge goşan goşandyňyz üçin sag boluň.';
      const geminiKey = process.env.GEMINI_API_KEY?.trim();
      const geminiModel = process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite';
      if (geminiKey) {
        try {
          const resp = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(geminiModel)}:generateContent?key=${encodeURIComponent(geminiKey)}`,
            {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': geminiKey,
              },
              body: JSON.stringify({
                contents: [
                  {
                    role: 'user',
                    parts: [
                      {
                        text: `Sen ALADA saglyk ulgamynyň AI maslahatçysy. Ulanyjy (${authorName}) şeýle teklip/sorag ugratdy (${body.category}): "${body.message}". Diňe Türkmen dilinde 2-3 sözlemden ybarat hoşamaý, peýdaly we howpsuz jogap ber.`,
                      },
                    ],
                  },
                ],
                generationConfig: { temperature: 0.3, maxOutputTokens: 250 },
              }),
              signal: AbortSignal.timeout(10000),
            },
          );
          if (resp.ok) {
            const json = (await resp.json()) as {
              candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
            };
            const text = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
            if (text) aiReplyTk = text;
          }
        } catch {
          // Keep default acknowledgment
        }
      }

      const entry: AiSuggestionEntry = {
        id: `sug_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        userId: req.auth?.sub ?? null,
        authorName,
        category: body.category,
        message: body.message,
        aiReplyTk,
        createdAt: new Date().toISOString(),
      };

      const existing = readSuggestionsStore();
      writeSuggestionsStore([entry, ...existing]);

      res.status(201).json({ success: true, data: { suggestion: entry } });
    } catch (err) {
      next(err);
    }
  },
);
