import type { HTMLAttributes, ReactNode } from 'react';
import {
  BRIGADE_STATUS_LABELS,
  EMERGENCY_PRIORITY_LABELS,
  EMERGENCY_STATUS_LABELS,
  type BrigadeStatus,
  type EmergencyPriority,
  type EmergencyStatus,
} from '@alada/shared';

export type StatusPillTone = 'emergency' | 'medical' | 'vital' | 'amber' | 'neutral';

export interface StatusPillProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: StatusPillTone;
  pulse?: boolean;
  tabular?: boolean;
  icon?: ReactNode;
  children: ReactNode;
}

const TONE_STYLES: Record<StatusPillTone, { pill: string; dot: string }> = {
  emergency: {
    pill: 'bg-rose-500/16 text-rose-300 border-rose-500/35',
    dot: 'bg-rose-400',
  },
  medical: {
    pill: 'bg-sky-500/16 text-sky-300 border-sky-400/35',
    dot: 'bg-sky-400',
  },
  vital: {
    pill: 'bg-emerald-500/16 text-emerald-300 border-emerald-400/35',
    dot: 'bg-emerald-400',
  },
  amber: {
    pill: 'bg-amber-500/16 text-amber-300 border-amber-400/35',
    dot: 'bg-amber-400',
  },
  neutral: {
    pill: 'bg-slate-400/12 text-slate-300 border-slate-400/25',
    dot: 'bg-slate-400',
  },
};

export function StatusPill({
  tone = 'neutral',
  pulse = false,
  tabular = false,
  icon,
  className = '',
  children,
  ...rest
}: StatusPillProps) {
  const style = TONE_STYLES[tone];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold leading-none ${
        tabular ? 'tabular-vitals' : ''
      } ${style.pill} ${className}`}
      {...rest}
    >
      {icon ? (
        icon
      ) : pulse ? (
        <span className="relative flex size-2">
          <span
            className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${style.dot}`}
          />
          <span className={`relative inline-flex size-2 rounded-full ${style.dot}`} />
        </span>
      ) : (
        <span className={`inline-flex size-1.5 rounded-full ${style.dot}`} />
      )}
      <span>{children}</span>
    </span>
  );
}

export function EmergencyStatusPill({ status }: { status: EmergencyStatus }) {
  const toneMap: Record<EmergencyStatus, { tone: StatusPillTone; pulse: boolean }> = {
    COUNTDOWN: { tone: 'emergency', pulse: true },
    PENDING: { tone: 'emergency', pulse: true },
    DISPATCHED: { tone: 'amber', pulse: true },
    EN_ROUTE: { tone: 'medical', pulse: true },
    ARRIVED: { tone: 'vital', pulse: false },
    COMPLETED: { tone: 'vital', pulse: false },
    CANCELLED: { tone: 'neutral', pulse: false },
  };
  const cfg = toneMap[status];
  return (
    <StatusPill tone={cfg.tone} pulse={cfg.pulse}>
      {EMERGENCY_STATUS_LABELS[status]}
    </StatusPill>
  );
}

export function EmergencyPriorityPill({ priority }: { priority: EmergencyPriority }) {
  const toneMap: Record<EmergencyPriority, StatusPillTone> = {
    CRITICAL: 'emergency',
    HIGH: 'amber',
    NORMAL: 'medical',
  };
  return (
    <StatusPill tone={toneMap[priority]} pulse={priority === 'CRITICAL'}>
      {EMERGENCY_PRIORITY_LABELS[priority]}
    </StatusPill>
  );
}

export function BrigadeStatusPill({ status }: { status: BrigadeStatus }) {
  const toneMap: Record<BrigadeStatus, StatusPillTone> = {
    AVAILABLE: 'vital',
    BUSY: 'amber',
    OFFLINE: 'neutral',
  };
  return (
    <StatusPill tone={toneMap[status]} pulse={status === 'BUSY'}>
      {BRIGADE_STATUS_LABELS[status]}
    </StatusPill>
  );
}
