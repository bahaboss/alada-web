import type { ReminderDuePayload } from '@alada/shared';
import { prisma } from '../lib/prisma.js';
import {
  emitReminderDue,
  emitReminderMissedGuardianAlert,
} from '../sockets/index.js';
import { HttpError } from '../utils/http-error.js';
import { parseJsonArray, parseJsonStringArray } from '../utils/serializers.js';

interface TakenLogEntry {
  scheduledFor: string;
  takenAt: string;
}

/** 30 minutes in production schedule checks; 15 seconds in demo trigger mode. */
export const STANDARD_MISSED_DOSE_TIMEOUT_MS = 30 * 60 * 1000;
export const DEMO_MISSED_DOSE_TIMEOUT_MS = 15 * 1000;

let schedulerInterval: NodeJS.Timeout | null = null;
const escalationTimers = new Set<NodeJS.Timeout>();
const emittedTodaySlots = new Set<string>();

function formatLocalHHMM(d: Date): string {
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function formatLocalDayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
}

/**
 * Emits `reminder:due` for a specific MedicationReminder and, if linked to one or more
 * Guardians (`WardDependent`), schedules a server-side check that emits
 * `reminder:missed_guardian_alert` if not marked taken within `escalationDelayMs`.
 */
export async function triggerMedicationReminderDue(
  reminderId: string,
  options?: {
    scheduledTime?: string;
    demoMode?: boolean;
    escalationDelayMs?: number;
  },
): Promise<{
  duePayload: ReminderDuePayload;
  guardianEscalationArmed: boolean;
  escalationDelayMs: number;
}> {
  const reminder = await prisma.medicationReminder.findUnique({
    where: { id: reminderId },
    include: {
      profile: {
        include: {
          guardianLinks: true,
        },
      },
    },
  });

  if (!reminder || !reminder.isActive) {
    throw HttpError.notFound('Işjeň derman ýatlatmasy tapylmady');
  }

  const scheduleTimes = parseJsonStringArray(reminder.scheduleTimesJson);
  const scheduledTime = options?.scheduledTime ?? scheduleTimes[0] ?? formatLocalHHMM(new Date());
  const triggeredAt = new Date();
  const patientName = `${reminder.profile.firstName} ${reminder.profile.lastName}`.trim();

  const duePayload: ReminderDuePayload = {
    reminderId: reminder.id,
    profileId: reminder.profileId,
    patientName,
    medicineName: reminder.medicineName,
    dosage: reminder.dosage,
    scheduledTime,
    triggeredAt: triggeredAt.toISOString(),
  };

  const watchIds = new Set<string>();
  if (reminder.profile.watchDeviceId) watchIds.add(reminder.profile.watchDeviceId);
  for (const g of reminder.profile.guardianLinks) {
    if (g.watchDeviceId) watchIds.add(g.watchDeviceId);
  }

  emitReminderDue(duePayload, {
    patientUserId: reminder.profile.userId,
    guardianUserIds: reminder.profile.guardianLinks.map((g) => g.guardianUserId),
    watchDeviceIds: [...watchIds],
  });

  const guardianLinks = reminder.profile.guardianLinks;
  const escalationDelayMs =
    options?.escalationDelayMs ??
    (options?.demoMode ? DEMO_MISSED_DOSE_TIMEOUT_MS : STANDARD_MISSED_DOSE_TIMEOUT_MS);

  if (guardianLinks.length > 0) {
    const timer = setTimeout(() => {
      escalationTimers.delete(timer);
      void prisma.medicationReminder
        .findUnique({ where: { id: reminder.id } })
        .then((fresh) => {
          if (!fresh || !fresh.isActive) return;
          const logs = parseJsonArray<TakenLogEntry>(fresh.takenLogsJson);
          const takenSinceTrigger = logs.some((entry) => {
            const t = new Date(entry.takenAt).getTime();
            return !Number.isNaN(t) && t >= triggeredAt.getTime();
          });

          if (!takenSinceTrigger) {
            const primaryRelation = guardianLinks[0].relation;
            emitReminderMissedGuardianAlert(
              {
                reminderId: fresh.id,
                profileId: fresh.profileId,
                wardName: patientName,
                relation: primaryRelation,
                medicineName: fresh.medicineName,
                dosage: fresh.dosage,
                scheduledTime,
                escalatedAt: new Date().toISOString(),
                messageTk: `Duýduryş: Hossaryňyz ${patientName} (${primaryRelation}) ${scheduledTime} wagtyndaky "${fresh.medicineName}" (${fresh.dosage}) dermanyny entek kabul etmedi.`,
              },
              guardianLinks.map((g) => g.guardianUserId),
            );
          }
        })
        .catch((err) => {
          console.error('[reminderEngine] Guardian escalation check failed:', err);
        });
    }, escalationDelayMs);

    escalationTimers.add(timer);
  }

  return {
    duePayload,
    guardianEscalationArmed: guardianLinks.length > 0,
    escalationDelayMs,
  };
}

/** Periodic 60-second check across all active `MedicationReminder` rows. */
export async function runReminderSchedulerTick(now = new Date()): Promise<void> {
  const hhmm = formatLocalHHMM(now);
  const dayKey = formatLocalDayKey(now);

  const activeReminders = await prisma.medicationReminder.findMany({
    where: { isActive: true },
    select: { id: true, scheduleTimesJson: true, takenLogsJson: true },
  });

  for (const r of activeReminders) {
    const times = parseJsonStringArray(r.scheduleTimesJson);
    if (!times.includes(hhmm)) continue;

    const dedupKey = `${r.id}:${dayKey}:${hhmm}`;
    if (emittedTodaySlots.has(dedupKey)) continue;

    const logs = parseJsonArray<TakenLogEntry>(r.takenLogsJson);
    const alreadyTakenToday = logs.some(
      (l) => l.scheduledFor === hhmm && l.takenAt.startsWith(dayKey),
    );
    if (alreadyTakenToday) continue;

    emittedTodaySlots.add(dedupKey);
    await triggerMedicationReminderDue(r.id, { scheduledTime: hhmm, demoMode: false });
  }
}

export function startReminderScheduler(): void {
  if (schedulerInterval) return;
  schedulerInterval = setInterval(() => {
    void runReminderSchedulerTick().catch((err) => {
      console.error('[reminderEngine] Tick error:', err);
    });
  }, 60_000);
}

export function stopReminderScheduler(): void {
  if (schedulerInterval) {
    clearInterval(schedulerInterval);
    schedulerInterval = null;
  }
  for (const t of escalationTimers) {
    clearTimeout(t);
  }
  escalationTimers.clear();
}
