import { Router } from 'express';
import { z } from 'zod';
import { FacilityType, REGION_LABELS, Region } from '@alada/shared';
import { prisma } from '../lib/prisma.js';
import { optionalAuthenticateJWT } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { searchMedicineWithAiAgent, type BodyPartId } from '../services/pharmacyAiAgent.js';
import { decryptApiKey } from '../utils/crypto-vault.js';
import { REGION_CENTERS, haversineDistanceKm } from '../utils/geo.js';
import { parseJsonStringArray } from '../utils/serializers.js';

export const assistantRouter = Router();

const AssistantChatSchema = z.object({
  message: z.string().trim().min(1, 'Soragyňyzy ýazyň').max(1500),
  lang: z.enum(['tk', 'ru', 'en']).default('tk'),
  gpsLat: z.coerce.number().min(-90).max(90).optional().nullable(),
  gpsLng: z.coerce.number().min(-180).max(180).optional().nullable(),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        text: z.string().max(1000),
      }),
    )
    .max(8)
    .optional()
    .default([]),
});

export interface AssistantToolCard {
  tool:
    | 'search_medicine_details'
    | 'find_nearest_pharmacy_or_hospital'
    | 'search_first_aid_trainings'
    | 'trigger_sos_or_navigate'
    | 'check_my_health_and_vaccinations';
  title: string;
  subtitle?: string;
  badge?: string;
  tone?: 'vital' | 'medical' | 'amber' | 'emergency';
  items: Array<{ label: string; value: string; phone?: string | null; link?: string }>;
  actionLink?: { label: string; to: string };
}

function detectNavigationTarget(q: string): { to: string; labelTk: string; labelRu: string; labelEn: string } | null {
  if (/(dermanhana|apteka|аптек|pharmacy).*(aç|git|elt|görkez|откр|перейд|open|go)/i.test(q) || /^(dermanhana|аптека|pharmacy)$/i.test(q.trim())) {
    return { to: '/dermanhana', labelTk: 'AI Dermanhana sahypasyny aç', labelRu: 'Открыть AI Аптеку', labelEn: 'Open AI Pharmacy' };
  }
  if (/(trening|öwren|тренинг|обуч|training|first aid).*(aç|git|görkez|откр|open|show)/i.test(q) || /^(trening|treningler|тренинги|trainings)$/i.test(q.trim())) {
    return { to: '/treningler', labelTk: 'Ilkinji Kömek Treninglerini aç', labelRu: 'Открыть Тренинги', labelEn: 'Open First-Aid Trainings' };
  }
  if (/(welaýat|karta|регион|карт|regions|map).*(aç|git|görkez|откр|open)/i.test(q)) {
    return { to: '/welayatlar', labelTk: '5 Welaýat we Karta', labelRu: '5 Регионов и Карта', labelEn: '5 Regions & Map' };
  }
  if (/(portal|kabinet|profil|портал|кабинет|profile).*(aç|git|откр|open)/i.test(q)) {
    return { to: '/portal', labelTk: 'Şahsy Portalym', labelRu: 'Личный кабинет', labelEn: 'My Portal' };
  }
  if (/(statistika|статистик|statistics).*(aç|git|görkez|откр|open)/i.test(q)) {
    return { to: '/statistika', labelTk: 'Statistika sahypasy', labelRu: 'Статистика', labelEn: 'Statistics' };
  }
  return null;
}

function detectBodyPart(q: string): BodyPartId {
  if (/(baş|kelle|голов|head|migrain)/i.test(q)) return 'HEAD';
  if (/(bokurdak|üsgül|burun|горл|кашел|throat|cough)/i.test(q)) return 'THROAT';
  if (/(döş|ýürek|kükrek|груд|сердц|chest|heart)/i.test(q)) return 'CHEST';
  if (/(aşgazan|garyn|iç geç|желуд|живот|stomach)/i.test(q)) return 'STOMACH';
  if (/(arka|bil|спин|поясниц|back)/i.test(q)) return 'BACK';
  if (/(bogun|dyz|myşsa|сустав|joint|muscle)/i.test(q)) return 'JOINTS';
  if (/(deri|ýara|ýanyk|кож|ожог|ран|skin|burn)/i.test(q)) return 'SKIN';
  return 'GENERAL';
}

async function runFreeAssistantTools(params: {
  message: string;
  lang: 'tk' | 'ru' | 'en';
  userId?: string;
  gpsLat?: number | null;
  gpsLng?: number | null;
}): Promise<{
  toolsUsed: string[];
  toolCards: AssistantToolCard[];
  navigateTo: string | null;
  toolContextForLlm: string;
}> {
  const q = params.message.toLowerCase();
  const toolsUsed: string[] = [];
  const toolCards: AssistantToolCard[] = [];
  const contextLines: string[] = [];
  let navigateTo: string | null = null;

  // TOOL 1: Emergency SOS & Auto-Navigation
  const isCritical = /(sos|ýürek|infarkt|insult|döş agyry|dem gys|сердце|инфаркт|инсульт|скорая|chest pain|heart attack|stroke|03)/i.test(q);
  const navTarget = detectNavigationTarget(q);

  if (isCritical) {
    toolsUsed.push('trigger_sos_or_navigate');
    toolCards.push({
      tool: 'trigger_sos_or_navigate',
      title:
        params.lang === 'ru'
          ? 'ЭКСТРЕННАЯ ПОМОЩЬ SOS / 03'
          : params.lang === 'en'
            ? 'EMERGENCY SOS / 03 ALERT'
            : 'GYSSAGLY SOS / 03 DUÝDURYŞY',
      subtitle:
        params.lang === 'ru'
          ? 'Немедленно вызовите бригаду скорой помощи!'
          : params.lang === 'en'
            ? 'Dispatch an ambulance immediately!'
            : 'Haýal etmän tiz kömek brigadasyny çagyryň!',
      badge: 'SOS',
      tone: 'emergency',
      items: [
        { label: '03 / ALADA SOS', value: '24/7 Gyssagly Brigada', phone: '03' },
      ],
      actionLink: { label: 'Portal SOS', to: '/portal' },
    });
    contextLines.push('CRITICAL RED-FLAG DETECTED: Advise immediate SOS / 03.');
  } else if (navTarget) {
    toolsUsed.push('trigger_sos_or_navigate');
    navigateTo = navTarget.to;
    toolCards.push({
      tool: 'trigger_sos_or_navigate',
      title:
        params.lang === 'ru'
          ? navTarget.labelRu
          : params.lang === 'en'
            ? navTarget.labelEn
            : navTarget.labelTk,
      badge: 'Nawigasiýa',
      tone: 'medical',
      items: [{ label: 'Ýol', value: navTarget.to, link: navTarget.to }],
      actionLink: {
        label:
          params.lang === 'ru' ? 'Перейти' : params.lang === 'en' ? 'Open Page' : 'Sahypa geç',
        to: navTarget.to,
      },
    });
    contextLines.push(`NAVIGATED USER TO: ${navTarget.to}`);
  }

  // TOOL 2: Medicine Details Search (ALADA Turkmen Pharmacopoeia)
  const asksMedicine = /(derman|parasetamol|ibuprofen|regidron|pantenol|diklofenak|resept|düzüm|peredozirowka|таблет|лекарств|дозировк|передозиров|medicine|dosage|overdose|baş agyry|gyzgyn|bokurdak|aşgazan)/i.test(q);
  if (asksMedicine && !isCritical) {
    toolsUsed.push('search_medicine_details');
    const bodyPart = detectBodyPart(q);
    const agent = await searchMedicineWithAiAgent({
      symptoms: params.message,
      bodyPart,
      patientContextTk: 'AI Assistant gözlegi',
    });
    const topMed = agent.recommendedMedicines[0];
    if (topMed) {
      toolCards.push({
        tool: 'search_medicine_details',
        title: topMed.nameTk,
        subtitle: `${topMed.genericName} · ${topMed.categoryTk}`,
        badge: topMed.requiresPrescription ? 'Reseptli' : 'OTC',
        tone: 'medical',
        items: [
          { label: 'Resept / Doza', value: topMed.dosageAndRecipeTk.slice(0, 170) },
          { label: 'Düzümi', value: topMed.compositionTk.slice(0, 140) },
          { label: 'Peredozirowka', value: topMed.overdoseWarningTk.slice(0, 150) },
        ],
        actionLink: { label: 'AI Dermanhana (Doly)', to: '/dermanhana' },
      });
      contextLines.push(`MEDICINE FOUND: ${topMed.nameTk} (${topMed.genericName}) — ${topMed.dosageAndRecipeTk}`);
    }
  }

  // TOOL 3: Nearest 24/7 Pharmacies & Hospitals
  const asksLocation = /(ýakyn|dermanhana|apteka|hassahana|klinika|nirede|адрес|ближайш|аптек|больниц|nearest|pharmacy|hospital|where)/i.test(q);
  if (asksLocation) {
    toolsUsed.push('find_nearest_pharmacy_or_hospital');
    const refPoint =
      params.gpsLat != null && params.gpsLng != null
        ? { lat: params.gpsLat, lng: params.gpsLng }
        : REGION_CENTERS[Region.ASHGABAT];

    const facilities = await prisma.facility.findMany({
      where: { type: FacilityType.PHARMACY },
    });
    const nearest = facilities
      .map((p) => ({
        name: p.name,
        workingHours: p.is24x7 ? '24/7' : p.workingHours,
        phone: p.phone,
        distanceKm: haversineDistanceKm(refPoint, { lat: p.gpsLat, lng: p.gpsLng }),
        regionLabel: REGION_LABELS[p.region],
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm)
      .slice(0, 3);

    if (nearest.length > 0) {
      toolCards.push({
        tool: 'find_nearest_pharmacy_or_hospital',
        title:
          params.lang === 'ru'
            ? 'Ближайшие аптеки'
            : params.lang === 'en'
              ? 'Nearest Pharmacies'
              : 'Iň ýakyn Dermanhanalar',
        badge: 'GPS',
        tone: 'vital',
        items: nearest.map((p) => ({
          label: `${p.name} (${p.workingHours})`,
          value: `${p.distanceKm} km · ${p.regionLabel}`,
          phone: p.phone,
        })),
        actionLink: { label: 'Kartada gör / Zakaz et', to: '/dermanhana' },
      });
      contextLines.push(
        `NEAREST PHARMACIES: ${nearest.map((p) => `${p.name} (${p.workingHours}, ${p.distanceKm} km, ${p.phone ?? ''})`).join('; ')}`,
      );
    }
  }

  // TOOL 4: First-Aid Trainings Search
  const asksTraining = /(trening|ilkinji kömek|cpr|massaž|gan akma|ýanyk|heimlich|первая помощь|тренинг|ожог|кровотеч|training|first aid|burn|bleeding|choking)/i.test(q);
  if (asksTraining) {
    toolsUsed.push('search_first_aid_trainings');
    const trainings = await prisma.firstAidTraining.findMany({
      where: { isPublished: true },
      orderBy: { createdAt: 'desc' },
      take: 4,
    });
    if (trainings.length > 0) {
      const matched =
        trainings.find((t) =>
          `${t.titleTk} ${t.categoryTk} ${t.summaryTk}`.toLowerCase().includes(q.split(' ')[0] ?? ''),
        ) ?? trainings[0];
      const steps = parseJsonStringArray(matched.stepsJson);
      toolCards.push({
        tool: 'search_first_aid_trainings',
        title: matched.titleTk,
        subtitle: `${matched.categoryTk} · ${matched.durationLabel}`,
        badge: 'Trening',
        tone: 'amber',
        items: steps.slice(0, 3).map((s, idx) => ({
          label: `${idx + 1}-nji ädim`,
          value: s,
        })),
        actionLink: { label: 'Ähli wideo treningleri gör', to: '/treningler' },
      });
      contextLines.push(`TRAINING MATCH: ${matched.titleTk} — ${steps.join(' ')}`);
    }
  }

  // TOOL 5: Personal Health & Vaccinations Check (if logged in)
  const asksPersonalHealth = /(priwiwka|sanjym|basyşym|saglyk|allergiýa|прививк|вакцин|давлен|моё здоров|vaccin|my health|blood pressure|allergy)/i.test(q);
  if (asksPersonalHealth && params.userId) {
    toolsUsed.push('check_my_health_and_vaccinations');
    const profile = await prisma.patientProfile.findUnique({
      where: { userId: params.userId },
      include: {
        telemetry: { orderBy: { recordedAt: 'desc' }, take: 1 },
        vaccinations: { orderBy: { createdAt: 'desc' }, take: 5 },
      },
    });
    if (profile) {
      const latestTel = profile.telemetry[0];
      const notTaken = profile.vaccinations.filter((v) => v.status === 'NOT_TAKEN');
      toolCards.push({
        tool: 'check_my_health_and_vaccinations',
        title: `${profile.firstName} ${profile.lastName} — Saglyk Kartasy`,
        subtitle: `Depderçe: ${profile.healthBookNumber ?? '—'} · ${REGION_LABELS[profile.region]}`,
        badge: notTaken.length > 0 ? `${notTaken.length} priwiwka garaşýar` : 'Priwiwkalar tamam',
        tone: notTaken.length > 0 ? 'amber' : 'vital',
        items: [
          {
            label: 'Soňky gan basyşy / Puls',
            value: latestTel
              ? `${latestTel.systolicBp ?? '—'}/${latestTel.diastolicBp ?? '—'} mmHg · ${latestTel.heartRate ?? '—'} BPM`
              : 'Heniz ölçeg ýok',
          },
          { label: 'Allergiýa', value: profile.allergies ?? 'Ýok' },
          {
            label: 'Priwiwka ýagdaýy',
            value:
              notTaken.length > 0
                ? `Almadyk: ${notTaken.map((v) => v.vaccineName).join(', ')}`
                : 'Ähli bellenen priwiwkalar alnan ✓',
          },
        ],
        actionLink: { label: 'Şahsy Portalym', to: '/portal' },
      });
      contextLines.push(
        `PATIENT HEALTH: BP=${latestTel?.systolicBp ?? 'N/A'}/${latestTel?.diastolicBp ?? 'N/A'}, Allergies=${profile.allergies ?? 'none'}, Unvaccinated=${notTaken.length}`,
      );
    }
  }

  return {
    toolsUsed,
    toolCards,
    navigateTo,
    toolContextForLlm: contextLines.join('\n'),
  };
}

function buildSmartFallbackReply(
  message: string,
  lang: 'tk' | 'ru' | 'en',
  toolsUsed: string[],
): string {
  const q = message.toLowerCase();
  const isSos = toolsUsed.includes('trigger_sos_or_navigate') && /(sos|ýürek|infarkt|insult|döş|сердце|скорая|chest|heart|03)/i.test(q);

  if (lang === 'ru') {
    if (isSos) {
      return 'ВНИМАНИЕ! Обнаружены опасные симптомы. Немедленно нажмите кнопку SOS или позвоните 03. Я открыл карточку экстренного вызова ниже.';
    }
    if (toolsUsed.includes('search_medicine_details')) {
      return 'Я нашёл точные данные по препарату (дозировка, состав и предупреждение о передозировке) и прикрепил карточку ниже. Вы можете открыть AI Аптеку для полного обзора.';
    }
    if (toolsUsed.includes('find_nearest_pharmacy_or_hospital')) {
      return 'Я определил ближайшие аптеки с режимом работы и телефонами — смотрите карточку ниже.';
    }
    if (toolsUsed.includes('search_first_aid_trainings')) {
      return 'Я подобрал пошаговую инструкцию первой помощи из раздела тренингов — вы можете изучить её прямо сейчас без регистрации.';
    }
    if (toolsUsed.includes('check_my_health_and_vaccinations')) {
      return 'Я проверил вашу медицинскую карту, последние показатели давления и статус прививок — подробности в карточке ниже.';
    }
    return 'Здравствуйте! Я доктор ALADA AI. Я могу искать лекарства и их состав, находить ближайшие аптеки 24/7, показывать тренинги первой помощи, проверять прививки и открывать нужные разделы сайта. Спросите голосом или текстом!';
  }

  if (lang === 'en') {
    if (isSos) {
      return 'URGENT! Critical symptoms detected. Please tap the SOS / 03 emergency card below immediately.';
    }
    if (toolsUsed.includes('search_medicine_details')) {
      return 'I searched our clinical pharmacopoeia and attached the medicine dosage, composition, and overdose safety card below.';
    }
    if (toolsUsed.includes('find_nearest_pharmacy_or_hospital')) {
      return 'I located the nearest pharmacies with working hours and direct call links in the card below.';
    }
    if (toolsUsed.includes('search_first_aid_trainings')) {
      return 'I pulled a step-by-step first-aid training guide for you below — open to everyone without registration.';
    }
    if (toolsUsed.includes('check_my_health_and_vaccinations')) {
      return 'I checked your latest vitals, allergies, and vaccination status — see your summary card below.';
    }
    return 'Hello! I am Dr. ALADA AI. I can search medicines & overdose safety, find nearby 24/7 pharmacies, open first-aid trainings, check your vaccinations, or navigate the platform for you.';
  }

  // Turkmen (default)
  if (isSos) {
    return 'ÜNS BERIŇ! Howply alamatlar tapyldy. Aşakdaky SOS / 03 gyssagly kömek düwmesine derrew basyň!';
  }
  if (toolsUsed.includes('search_medicine_details')) {
    return 'Dermanyň takyk reseptini, düzümini we peredozirowka duýduryşyny tapyp aşakdaky kartda görkezdim. Doly görmek üçin AI Dermanhana geçip bilersiňiz.';
  }
  if (toolsUsed.includes('find_nearest_pharmacy_or_hospital')) {
    return 'GPS boýunça iň ýakyn dermanhanalary, iş wagtlaryny we telefon belgilerini tapyp aşakda görkezdim.';
  }
  if (toolsUsed.includes('search_first_aid_trainings')) {
    return 'Ilkinji kömek treninglerinden degişli ädimme-ädim sapagy tapdym — registrasiýasyz häzir öwrenip bilersiňiz.';
  }
  if (toolsUsed.includes('check_my_health_and_vaccinations')) {
    return 'Siziň şahsy saglyk kartaňyzy, soňky gan basyşyňyzy we priwiwka ýagdaýyňyzy barlap aşakda görkezdim.';
  }
  return 'Salam! Men Doktor ALADA AI. Dermanlaryň düzümini we peredozirowkasyny gözläp, ýakyn 24/7 dermanhanalary tapyp, ilkinji kömek treninglerini görkezip, priwiwkaňyzy barlap we sahypalara geçirip bilerin!';
}

// ---------------------------------------------------------------------------
// POST /api/assistant/chat — Multilingual Voice & Text AI Assistant + 5 Free Tools
// ---------------------------------------------------------------------------
assistantRouter.post(
  '/chat',
  optionalAuthenticateJWT,
  validate(AssistantChatSchema),
  async (req, res, next) => {
    try {
      const body = req.validated!.body as z.infer<typeof AssistantChatSchema>;
      const langName =
        body.lang === 'ru'
          ? 'Russian (Русский)'
          : body.lang === 'en'
            ? 'English'
            : 'Turkmen (Türkmen dili, Latin script: ä, ö, ü, ý, ň, ž, ş, ç)';

      // 1. Run matching free ALADA agentic tools in parallel/sequence
      const toolResult = await runFreeAssistantTools({
        message: body.message,
        lang: body.lang,
        userId: req.auth?.sub,
        gpsLat: body.gpsLat,
        gpsLng: body.gpsLng,
      });

      // 2. Call configured free/paid LLM (DB Vault or .env GEMINI_API_KEY)
      const config = await prisma.aiAgentConfig.findUnique({ where: { id: 'default' } });
      const envGeminiKey = process.env.GEMINI_API_KEY?.trim() || null;
      let vaultApiKey: string | null = null;
      if (config && config.isActive && config.encryptedApiKey && config.keyIv && config.keyAuthTag) {
        try {
          vaultApiKey = decryptApiKey({
            encryptedApiKey: config.encryptedApiKey,
            keyIv: config.keyIv,
            keyAuthTag: config.keyAuthTag,
          });
        } catch {
          vaultApiKey = null;
        }
      }

      const apiKey = vaultApiKey || envGeminiKey;
      const provider = vaultApiKey && config ? config.provider : 'GEMINI';
      const modelName =
        (vaultApiKey && config?.modelName) || process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash';
      const baseUrl = vaultApiKey && config ? config.baseUrl : null;

      let replyText: string | null = null;
      let mode: 'LIVE_LLM' | 'SMART_LOCAL' = 'SMART_LOCAL';

      if (apiKey) {
        try {
          const systemPrompt = [
            `You are Dr. ALADA AI, a warm, clinically safe medical & platform assistant. Reply strictly in ${langName}.`,
            `Keep replies concise (2-3 clear sentences suitable for voice playback).`,
            toolResult.toolContextForLlm ? `Tool Results:\n${toolResult.toolContextForLlm}` : '',
          ]
            .filter(Boolean)
            .join('\n');

          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 12000);
          try {
            if (provider === 'GEMINI') {
              const endpoint =
                baseUrl?.trim() ||
                `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent`;
              const response = await fetch(`${endpoint}?key=${encodeURIComponent(apiKey)}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                signal: controller.signal,
                body: JSON.stringify({
                  contents: [
                    {
                      role: 'user',
                      parts: [{ text: `${systemPrompt}\n\nUser: ${body.message}` }],
                    },
                  ],
                  generationConfig: { temperature: 0.3 },
                }),
              });
              if (response.ok) {
                const json = (await response.json()) as {
                  candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
                };
                replyText = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? null;
                if (replyText) mode = 'LIVE_LLM';
              }
            } else {
              const base = (baseUrl?.trim() || 'https://api.openai.com/v1').replace(/\/+$/, '');
              const response = await fetch(`${base}/chat/completions`, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${apiKey}`,
                },
                signal: controller.signal,
                body: JSON.stringify({
                  model: modelName,
                  temperature: 0.3,
                  messages: [
                    { role: 'system', content: systemPrompt },
                    ...body.history.map((h) => ({ role: h.role, content: h.text })),
                    { role: 'user', content: body.message },
                  ],
                }),
              });
              if (response.ok) {
                const json = (await response.json()) as {
                  choices?: Array<{ message?: { content?: string } }>;
                };
                replyText = json.choices?.[0]?.message?.content?.trim() ?? null;
                if (replyText) mode = 'LIVE_LLM';
              }
            }
          } finally {
            clearTimeout(timer);
          }
        } catch {
          replyText = null;
        }
      }

      res.json({
        success: true,
        data: {
          reply: replyText ?? buildSmartFallbackReply(body.message, body.lang, toolResult.toolsUsed),
          lang: body.lang,
          mode,
          toolsUsed: toolResult.toolsUsed,
          toolCards: toolResult.toolCards,
          navigateTo: toolResult.navigateTo,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);
