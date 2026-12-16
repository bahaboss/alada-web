import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { authenticateJWT } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { HttpError } from '../utils/http-error.js';

export const wellnessRouter = Router();

wellnessRouter.use(authenticateJWT);

const WorkTypeEnum = z.enum([
  'SEDENTARY_OFFICE',
  'PHYSICAL_LABOR',
  'MIXED',
  'NIGHT_SHIFT',
  'REMOTE_HOME',
]);
const DietTypeEnum = z.enum([
  'BALANCED',
  'LOW_SALT_BP',
  'LOW_SUGAR',
  'PLANT_RICH',
  'HIGH_PROTEIN',
]);
const ActivityLevelEnum = z.enum(['LOW', 'MODERATE', 'HIGH']);
const FitnessGoalEnum = z.enum([
  'GENERAL_HEALTH',
  'CONTROL_BP',
  'WEIGHT_BALANCE',
  'HEART_ENDURANCE',
]);
const CalendarCategoryEnum = z.enum([
  'WORKOUT',
  'NUTRITION',
  'WATER',
  'SLEEP',
  'CHECKUP_MONTHLY',
  'CHECKUP_YEARLY',
]);

function computeBmi(heightCm?: number | null, weightKg?: number | null): {
  bmi: number | null;
  categoryTk: string | null;
} {
  if (!heightCm || !weightKg || heightCm < 80 || weightKg < 20) {
    return { bmi: null, categoryTk: null };
  }
  const meters = heightCm / 100;
  const bmi = Number((weightKg / (meters * meters)).toFixed(1));
  const categoryTk =
    bmi < 18.5
      ? 'Agramy pes'
      : bmi < 25
        ? 'Kadaly agram'
        : bmi < 30
          ? 'Artykmaç agram'
          : 'Semizlik derejesi';
  return { bmi, categoryTk };
}

async function resolveOwnProfile(userId: string) {
  const profile = await prisma.patientProfile.findUnique({
    where: { userId },
    include: {
      lifestyleProfile: true,
      telemetry: { orderBy: { recordedAt: 'desc' }, take: 5 },
    },
  });
  if (!profile) {
    throw HttpError.notFound('Lukmançylyk kartasy tapylmady');
  }
  return profile;
}

// ---------------------------------------------------------------------------
// GET & PUT /api/wellness/lifestyle — Citizen Work, Sleep, Diet & Physical Profile
// ---------------------------------------------------------------------------
wellnessRouter.get('/lifestyle', async (req, res, next) => {
  try {
    const profile = await resolveOwnProfile(req.auth!.sub);
    const lp = profile.lifestyleProfile;
    const { bmi, categoryTk } = computeBmi(lp?.heightCm, lp?.weightKg);

    res.json({
      success: true,
      data: {
        lifestyle: lp ?? {
          profileId: profile.id,
          workplace: null,
          workType: 'SEDENTARY_OFFICE',
          sleepHours: 7.5,
          bedtime: '23:00',
          wakeTime: '06:30',
          dietType: 'BALANCED',
          mealsPerDay: 3,
          waterLiters: 2.0,
          heightCm: null,
          weightKg: null,
          activityLevel: 'MODERATE',
          fitnessGoal: 'GENERAL_HEALTH',
          dietNotes: null,
        },
        bmi,
        bmiCategoryTk: categoryTk,
      },
    });
  } catch (err) {
    next(err);
  }
});

const UpsertLifestyleSchema = z.object({
  workplace: z.string().trim().max(160).optional().nullable(),
  workType: WorkTypeEnum.default('SEDENTARY_OFFICE'),
  sleepHours: z.coerce.number().min(3).max(14).default(7.5),
  bedtime: z.string().trim().regex(/^\d{2}:\d{2}$/, 'Wagt HH:MM bolmaly').default('23:00'),
  wakeTime: z.string().trim().regex(/^\d{2}:\d{2}$/, 'Wagt HH:MM bolmaly').default('06:30'),
  dietType: DietTypeEnum.default('BALANCED'),
  mealsPerDay: z.coerce.number().int().min(1).max(8).default(3),
  waterLiters: z.coerce.number().min(0.5).max(6).default(2.0),
  heightCm: z.coerce.number().int().min(80).max(240).optional().nullable(),
  weightKg: z.coerce.number().min(20).max(250).optional().nullable(),
  activityLevel: ActivityLevelEnum.default('MODERATE'),
  fitnessGoal: FitnessGoalEnum.default('GENERAL_HEALTH'),
  dietNotes: z.string().trim().max(400).optional().nullable(),
});

wellnessRouter.put('/lifestyle', validate(UpsertLifestyleSchema), async (req, res, next) => {
  try {
    const profile = await resolveOwnProfile(req.auth!.sub);
    const body = req.validated!.body as z.infer<typeof UpsertLifestyleSchema>;

    const lifestyle = await prisma.lifestyleProfile.upsert({
      where: { profileId: profile.id },
      create: {
        profileId: profile.id,
        workplace: body.workplace ?? null,
        workType: body.workType,
        sleepHours: body.sleepHours,
        bedtime: body.bedtime,
        wakeTime: body.wakeTime,
        dietType: body.dietType,
        mealsPerDay: body.mealsPerDay,
        waterLiters: body.waterLiters,
        heightCm: body.heightCm ?? null,
        weightKg: body.weightKg ?? null,
        activityLevel: body.activityLevel,
        fitnessGoal: body.fitnessGoal,
        dietNotes: body.dietNotes ?? null,
      },
      update: {
        workplace: body.workplace ?? null,
        workType: body.workType,
        sleepHours: body.sleepHours,
        bedtime: body.bedtime,
        wakeTime: body.wakeTime,
        dietType: body.dietType,
        mealsPerDay: body.mealsPerDay,
        waterLiters: body.waterLiters,
        heightCm: body.heightCm ?? null,
        weightKg: body.weightKg ?? null,
        activityLevel: body.activityLevel,
        fitnessGoal: body.fitnessGoal,
        dietNotes: body.dietNotes ?? null,
      },
    });

    const { bmi, categoryTk } = computeBmi(lifestyle.heightCm, lifestyle.weightKg);

    res.json({
      success: true,
      data: {
        lifestyle,
        bmi,
        bmiCategoryTk: categoryTk,
      },
    });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// GET /api/wellness/calendar — Fit Organizer + Monthly/Yearly Preventive Checkups
// ---------------------------------------------------------------------------
wellnessRouter.get('/calendar', async (req, res, next) => {
  try {
    const profile = await resolveOwnProfile(req.auth!.sub);
    const events = await prisma.wellnessCalendarEvent.findMany({
      where: { profileId: profile.id },
      orderBy: { scheduledAt: 'asc' },
      take: 60,
    });

    const latestTel = profile.telemetry[0] ?? null;
    const highBpCaution = Boolean(
      (latestTel?.systolicBp && latestTel.systolicBp >= 145) ||
        (latestTel?.diastolicBp && latestTel.diastolicBp >= 90),
    );
    const highHrCaution = Boolean(latestTel?.heartRate && latestTel.heartRate >= 110);

    const watchGuidanceTk = highBpCaution
      ? `GPS sagat ýokary gan basyşyny (${latestTel?.systolicBp}/${latestTel?.diastolicBp} mmHg) görkezdi. Bu gün agyr trenirowkanyň ýerine 15 minutlyk ýuwaş gezelenç we dem alyş maşkyny ediň.`
      : highHrCaution
        ? `Ýürek urşy biraz ýokary (${latestTel?.heartRate} BPM). Ýeňil ýöriş we suw balansyna üns beriň.`
        : 'GPS sagat görkezijileri kadaly. Gündelik fit meýilnamany doly ýerine ýetirip bilersiňiz.';

    res.json({
      success: true,
      data: {
        events,
        latestVitals: latestTel
          ? {
              systolicBp: latestTel.systolicBp,
              diastolicBp: latestTel.diastolicBp,
              heartRate: latestTel.heartRate,
              spo2: latestTel.spo2,
              recordedAt: latestTel.recordedAt.toISOString(),
            }
          : null,
        safetyAdaptation: {
          highBpCaution,
          highHrCaution,
          watchGuidanceTk,
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// POST /api/wellness/calendar/generate-ai-plan — Generate personalized Fit + Checkup plan
// ---------------------------------------------------------------------------
wellnessRouter.post('/calendar/generate-ai-plan', async (req, res, next) => {
  try {
    const profile = await resolveOwnProfile(req.auth!.sub);
    const lp = profile.lifestyleProfile;
    const latestTel = profile.telemetry[0] ?? null;

    const highBpCaution = Boolean(
      (latestTel?.systolicBp && latestTel.systolicBp >= 145) ||
        (latestTel?.diastolicBp && latestTel.diastolicBp >= 90),
    );

    const now = new Date();
    const todayAt = (hour: number, minute = 0) => {
      const d = new Date(now);
      d.setHours(hour, minute, 0, 0);
      return d;
    };
    const daysFromNow = (days: number, hour = 10) => {
      const d = new Date(now.getTime() + days * 24 * 3600 * 1000);
      d.setHours(hour, 0, 0, 0);
      return d;
    };

    const workType = lp?.workType ?? 'SEDENTARY_OFFICE';
    const waterLiters = lp?.waterLiters ?? 2.0;
    const sleepHours = lp?.sleepHours ?? 7.5;
    const wakeHour = Number((lp?.wakeTime ?? '06:30').split(':')[0]) || 7;
    const bedHour = Number((lp?.bedtime ?? '23:00').split(':')[0]) || 23;

    const workoutTitle = highBpCaution
      ? 'Ýeňil dem alyş maşky we 15 min ýuwaş gezelenç'
      : workType === 'SEDENTARY_OFFICE' || workType === 'REMOTE_HOME'
        ? 'Ofis üçin 25 min arkalary açyjy maşk we tiz ýöriş'
        : workType === 'PHYSICAL_LABOR'
          ? '15 min myşsa rahatlandyryjy stretching'
          : '30 min kardio gezelenç we ýeňil trenirowka';

    const workoutDesc = highBpCaution
      ? `Sagat gan basyşyny ${latestTel?.systolicBp}/${latestTel?.diastolicBp} mmHg görkezendigi üçin agyr agram awtomatiki aýryldy.`
      : `Iş görnüşi (${workType}) we ýürek urşy (${latestTel?.heartRate ?? 78} BPM) üçin saýlanan gündelik işjeňlik.`;

    const nutritionDesc =
      lp?.dietType === 'LOW_SALT_BP'
        ? 'Az duzly, gök önümli we kaliýli naharlar; şor we ýagly tagamlardan saklanyň.'
        : lp?.dietType === 'LOW_SUGAR'
          ? 'Pes şekerli, süýümli önümler we deňagramly belok rasiony.'
          : `Günde ${lp?.mealsPerDay ?? 3} gezek deňagramly iýmit, miwe we gök önümler bilen.`;

    const generatedItems = [
      {
        category: 'WATER',
        titleTk: `Suw balansy (${waterLiters} L maksat)`,
        descriptionTk: 'Irden 1 bulgur ýyly suw we gün dowamynda her 2 sagatdan suw kabul ediň.',
        scheduledAt: todayAt(Math.min(22, wakeHour + 1), 0),
        recurrence: 'DAILY',
      },
      {
        category: 'WORKOUT',
        titleTk: workoutTitle,
        descriptionTk: workoutDesc,
        scheduledAt: todayAt(18, 0),
        recurrence: 'DAILY',
      },
      {
        category: 'NUTRITION',
        titleTk: 'Sagdyn iýmit rasiony gözegçiligi',
        descriptionTk: nutritionDesc,
        scheduledAt: todayAt(13, 0),
        recurrence: 'DAILY',
      },
      {
        category: 'SLEEP',
        titleTk: `Uky taýýarlygy (${sleepHours} sagat maksat)`,
        descriptionTk: `Ýatmakdan 45 minut öň ekranlary öçüriň. Meýilleşdirilen wagt: ${lp?.bedtime ?? '23:00'}.`,
        scheduledAt: todayAt(Math.max(20, bedHour - 1), 15),
        recurrence: 'DAILY',
      },
      {
        category: 'CHECKUP_MONTHLY',
        titleTk: 'Aýlyk gan basyşy we ýürek urşy hasabaty',
        descriptionTk: 'Soňky 30 günlük Alada Watch görkezijilerini şahsy lukman bilen paýlaşyň.',
        scheduledAt: daysFromNow(30, 10),
        recurrence: 'MONTHLY',
      },
      {
        category: 'CHECKUP_YEARLY',
        titleTk: 'Ýyllyk profilaktiki lukman barlagy (EKG + Gan analizi)',
        descriptionTk:
          profile.age >= 45 || profile.chronicDiseases
            ? 'Ýaşyňyza we lukmançylyk kartaňyza görä kardiolog, umumy gan analizi we göz barlagy.'
            : 'Ýyllyk umumy terapiýa, gan analizi we diş lukmany profilaktiki barlagy.',
        scheduledAt: daysFromNow(180, 9),
        recurrence: 'YEARLY',
      },
    ];

    // Replace previous uncompleted AI-generated items so regenerating stays clean
    await prisma.$transaction(async (tx) => {
      await tx.wellnessCalendarEvent.deleteMany({
        where: { profileId: profile.id, generatedByAi: true, isCompleted: false },
      });
      await tx.wellnessCalendarEvent.createMany({
        data: generatedItems.map((item) => ({
          profileId: profile.id,
          ...item,
          isCompleted: false,
          generatedByAi: true,
        })),
      });
    });

    const events = await prisma.wellnessCalendarEvent.findMany({
      where: { profileId: profile.id },
      orderBy: { scheduledAt: 'asc' },
    });

    res.status(201).json({
      success: true,
      data: {
        generatedCount: generatedItems.length,
        highBpAdapted: highBpCaution,
        events,
      },
    });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// POST /api/wellness/calendar & PATCH /api/wellness/calendar/:id
// ---------------------------------------------------------------------------
const CreateEventSchema = z.object({
  category: CalendarCategoryEnum,
  titleTk: z.string().trim().min(2).max(160),
  descriptionTk: z.string().trim().max(400).default(''),
  scheduledAt: z.string().datetime(),
  recurrence: z.enum(['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY', 'ONCE']).default('ONCE'),
});

wellnessRouter.post('/calendar', validate(CreateEventSchema), async (req, res, next) => {
  try {
    const profile = await resolveOwnProfile(req.auth!.sub);
    const body = req.validated!.body as z.infer<typeof CreateEventSchema>;
    const event = await prisma.wellnessCalendarEvent.create({
      data: {
        profileId: profile.id,
        category: body.category,
        titleTk: body.titleTk,
        descriptionTk: body.descriptionTk,
        scheduledAt: new Date(body.scheduledAt),
        recurrence: body.recurrence,
        generatedByAi: false,
      },
    });
    res.status(201).json({ success: true, data: { event } });
  } catch (err) {
    next(err);
  }
});

const PatchEventSchema = z.object({
  isCompleted: z.boolean().optional(),
  titleTk: z.string().trim().min(2).max(160).optional(),
  scheduledAt: z.string().datetime().optional(),
});

wellnessRouter.patch('/calendar/:id', validate(PatchEventSchema), async (req, res, next) => {
  try {
    const profile = await resolveOwnProfile(req.auth!.sub);
    const eventId = String(req.params.id);
    const body = req.validated!.body as z.infer<typeof PatchEventSchema>;

    const existing = await prisma.wellnessCalendarEvent.findFirst({
      where: { id: eventId, profileId: profile.id },
    });
    if (!existing) {
      throw HttpError.notFound('Kalendar ýazgysy tapylmady');
    }

    const updated = await prisma.wellnessCalendarEvent.update({
      where: { id: existing.id },
      data: {
        ...(body.isCompleted !== undefined ? { isCompleted: body.isCompleted } : {}),
        ...(body.titleTk !== undefined ? { titleTk: body.titleTk } : {}),
        ...(body.scheduledAt !== undefined ? { scheduledAt: new Date(body.scheduledAt) } : {}),
      },
    });

    res.json({ success: true, data: { event: updated } });
  } catch (err) {
    next(err);
  }
});
