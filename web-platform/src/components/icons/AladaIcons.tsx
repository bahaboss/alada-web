import { useId, useState, type SVGProps } from 'react';

/**
 * ALADA Bespoke Multi-Layer Duotone / Glassmorphic SVG Icon System.
 *
 * STRICT POLICY COMPLIANCE:
 * - Zero raw emojis.
 * - Zero stock icon libraries (no Lucide, Heroicons, Material, FontAwesome).
 * - Unified 24x24 geometry, 1.75px rounded strokes, translucent gradient fills,
 *   and subtle micro-animations that respect `prefers-reduced-motion`.
 */

export type AladaIconTone = 'emergency' | 'medical' | 'vital' | 'amber' | 'slate';

export interface AladaIconProps extends Omit<SVGProps<SVGSVGElement>, 'children'> {
  /** Pixel dimension (width & height). Defaults to 24. */
  size?: number;
  /** Brand gradient tone for the duotone glass layer and primary stroke. */
  tone?: AladaIconTone;
  /** Enables continuous live animation (e.g. SOS ripple, ECG trace) when supported. */
  animated?: boolean;
  /** Accessible title; omit when icon is decorative (`aria-hidden="true"`). */
  title?: string;
}

const TONE_PALETTE: Record<
  AladaIconTone,
  { start: string; end: string; stroke: string; glow: string }
> = {
  emergency: {
    start: '#F43F5E',
    end: '#BE123C',
    stroke: '#E11D48',
    glow: 'rgba(225, 29, 72, 0.22)',
  },
  medical: {
    start: '#38BDF8',
    end: '#0369A1',
    stroke: '#0284C7',
    glow: 'rgba(2, 132, 199, 0.20)',
  },
  vital: {
    start: '#34D399',
    end: '#047857',
    stroke: '#059669',
    glow: 'rgba(5, 150, 105, 0.20)',
  },
  amber: {
    start: '#FBBF24',
    end: '#B45309',
    stroke: '#D97706',
    glow: 'rgba(217, 119, 6, 0.20)',
  },
  slate: {
    start: '#64748B',
    end: '#0F172A',
    stroke: '#334155',
    glow: 'rgba(51, 65, 85, 0.16)',
  },
};

interface IconCanvasProps extends AladaIconProps {
  defaultTone: AladaIconTone;
  children: (ids: { gradId: string; strokeColor: string }) => React.ReactNode;
}

function IconCanvas({
  size = 24,
  tone,
  defaultTone,
  title,
  className = '',
  children,
  ...rest
}: IconCanvasProps) {
  const uid = useId();
  const resolvedTone = tone ?? defaultTone;
  const palette = TONE_PALETTE[resolvedTone];
  const gradId = `alada-grad-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role={title ? 'img' : 'presentation'}
      aria-hidden={title ? undefined : true}
      className={`inline-block shrink-0 transition-transform duration-200 ease-out ${className}`}
      {...rest}
    >
      {title ? <title>{title}</title> : null}
      <defs>
        <linearGradient id={gradId} x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={palette.start} />
          <stop offset="100%" stopColor={palette.end} />
        </linearGradient>
      </defs>
      {children({ gradId: `url(#${gradId})`, strokeColor: palette.stroke })}
    </svg>
  );
}

// ---------------------------------------------------------------------------
// 1. Official Progressive ALADA Logo Emblem (Instant SVG -> WebM / PNG)
//    On slow networks: crisp inline SVG renders at 0ms, then smoothly upgrades
//    to animated WebM (or high-res transparent PNG when animated={false}).
// ---------------------------------------------------------------------------
const ALADA_EMBLEM_PATH =
  'M502.72 229.11c34.75 0 61.11 28.61 61.11 62.91c0 33.62-27.27 62.88-61.34 62.88c-35.36 0-61.83-27.93-61.83-62.91c0-34.42 27.37-62.88 62.06-62.88ZM324.13 297.19c58.71 0 111.41 34.26 146.88 79.3c3.08 3.91 6.31 7.71 9.54 11.5c4.42-1.7 5.8-1.51 9.95-2.22c44.88-7.74 76.32-39.9 114.31-61.78c29.9-17.21 56.47-26.67 91.3-26.67c87.26 0 159.16 65.31 159.16 154.56c0 137.9-145.86 205.56-242.55 273.85c-23.61 16.67-57.21 41.42-72.9 65.75c-.15-3.02-.23-6.05-.23-9.07c0-60.62 24.73-101.46 72.8-136.55c52.56-38.37 109.39-64.05 144.79-121.95c11.67-19.1 18.37-40.58 18.37-63.08c0-51.4-38.89-88.9-89.97-88.9c-52.04 0-126.47 43.1-126.47 101.11c0 45.22 42.87 104.91 75.91 133.75c2.69 2.36 5.35 4.76 7.97 7.19c-54.76 2.26-104.42-59.19-132.33-99.89l-26.57-38.73c-32.36-47.18-76.53-105.2-139.75-105.2c-39.19 0-77.27 29.07-77.27 70.28c0 64.67 88.44 114.78 134.74 147.45c55.59 39.23 127.96 85.25 127.96 161.81c0 15.08-2.61 32.64-10.3 45.82c-10.74-5.1-20.48-12-30.15-18.89c-29.08-20.7-59.01-39.71-89.51-58.22l-33.93-20.58C279.24 645.27 168.2 565.26 168.2 453.03c0-87.7 68.34-155.84 155.93-155.84ZM682.74 412.64c18.21 0 15.51 6.98 15.51 22.7c0 7.84-.25 15.75 .1 23.58c10.23 .23 20.46 .05 30.69 .05c8.32 0 14.53 .93 14.51 11.17l-.07 32.02c-.02 13.66-12.3 10.84-21.83 10.84l-23.61 .04c-.07 9.91 .04 19.83 .04 29.75c0 10.27 1.52 10.02-5.31 17.86l-8.58 .05c-7.15 0-30.61 1.74-35-2.81c-5.82-6.05-.31-34.32-4.21-44.77c-4.83 .78-19.39-.2-25.49-.2c-9.75 0-18.38 1.71-18.39-11.59l-.01-31.34c0-13.19 10.95-10.9 20.28-10.9c8.01 0 16.03-.05 24.05-.1c1.07-4 1.11-6.59 1.11-10.53c0-40.3-5.02-35.82 36.21-35.82Z';

export function AladaLogoIcon({
  size = 34,
  title = 'ALADA',
  className = '',
}: AladaIconProps) {
  const uid = useId();
  const [pngReady, setPngReady] = useState(false);

  return (
    <span
      role="img"
      aria-label={title}
      data-alada-logo="true"
      style={{ width: `${size}px`, height: `${size}px`, background: 'transparent' }}
      className={`relative inline-flex shrink-0 items-center justify-center bg-transparent select-none ${className}`}
    >
      {/* Stage 1 (0ms Instant Transparent SVG): Always visible immediately on slow connections */}
      <svg
        width={size}
        height={size}
        viewBox="0 0 1024 1024"
        fill="none"
        aria-hidden="true"
        style={{ background: 'transparent' }}
        className={`h-full w-full bg-transparent transition-opacity duration-300 ${
          pngReady ? 'opacity-0' : 'opacity-100'
        }`}
      >
        <defs>
          <linearGradient id={`alada-emblem-${uid}`} x1="168" y1="229" x2="855" y2="830" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FF2A4B" />
            <stop offset="52%" stopColor="#E11D48" />
            <stop offset="100%" stopColor="#0284C7" />
          </linearGradient>
        </defs>
        <path d={ALADA_EMBLEM_PATH} fill={`url(#alada-emblem-${uid})`} fillRule="evenodd" />
      </svg>

      {/* Stage 2 (100% Transparent 32-bit ARGB PNG): Zero background box anywhere */}
      <img
        src="/visuals/alada-emblem.png"
        alt=""
        aria-hidden="true"
        width={size}
        height={size}
        onLoad={() => setPngReady(true)}
        style={{ background: 'transparent' }}
        className={`pointer-events-none absolute inset-0 h-full w-full bg-transparent object-contain transition-opacity duration-300 ${
          pngReady ? 'opacity-100' : 'opacity-0'
        }`}
        draggable={false}
      />
    </span>
  );
}

/**
 * Official 100% Transparent-Background ALADA Brand Lockup (Real Uploaded PNGs).
 * Zero vector redraw, zero box, zero fill behind the emblem or title.
 */
export function AladaBrandLockup({
  size = 'md',
  stacked = false,
  showSubtitle = false,
  className = '',
}: {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  stacked?: boolean;
  showSubtitle?: boolean;
  className?: string;
}) {
  const iconSize = size === 'xl' ? 78 : size === 'lg' ? 46 : size === 'sm' ? 28 : 34;
  const wordClass =
    size === 'xl'
      ? 'text-4xl sm:text-5xl tracking-[0.16em]'
      : size === 'lg'
        ? 'text-2xl sm:text-3xl tracking-[0.14em]'
        : size === 'sm'
          ? 'text-base tracking-[0.1em]'
          : 'text-lg tracking-[0.12em]';

  return (
    <span
      className={`inline-flex bg-transparent select-none ${
        stacked ? 'flex-col items-center gap-2 text-center' : 'items-center gap-2.5'
      } ${className}`}
      style={{ background: 'transparent' }}
    >
      <AladaLogoIcon size={iconSize} className="bg-transparent" />
      <span className="inline-flex flex-col bg-transparent leading-none">
        <span data-no-translate="true" className={`font-display font-extrabold text-white ${wordClass}`}>
          ALADA
        </span>
        {showSubtitle ? (
          <span className="mt-1 text-[10px] font-medium tracking-[0.18em] text-slate-300 uppercase">
            Tiz Kömek Platformasy
          </span>
        ) : null}
      </span>
    </span>
  );
}

// ---------------------------------------------------------------------------
// 2. Animated SOS Emergency Pulse Beacon
// ---------------------------------------------------------------------------
export function SosBeaconIcon({ animated = true, ...props }: AladaIconProps) {
  return (
    <IconCanvas defaultTone="emergency" {...props}>
      {({ gradId, strokeColor }) => (
        <>
          <circle
            cx="12"
            cy="12"
            r="9.25"
            fill={gradId}
            fillOpacity={0.16}
            className={animated ? 'animate-sos-ripple' : undefined}
          />
          <circle
            cx="12"
            cy="12"
            r="6.75"
            fill={gradId}
            fillOpacity={0.24}
            stroke={strokeColor}
            strokeWidth={1.75}
          />
          <path
            d="M12 9.25V14.75M9.25 12H14.75"
            stroke={strokeColor}
            strokeWidth={2}
            strokeLinecap="round"
          />
          <path
            d="M4.9 6.4C3.55 7.95 2.75 9.9 2.75 12C2.75 14.1 3.55 16.05 4.9 17.6M19.1 6.4C20.45 7.95 21.25 9.9 21.25 12C21.25 14.1 20.45 16.05 19.1 17.6"
            stroke={strokeColor}
            strokeWidth={1.65}
            strokeLinecap="round"
          />
        </>
      )}
    </IconCanvas>
  );
}

// ---------------------------------------------------------------------------
// 3. ECG / Blood Pressure Telemetry Wave
// ---------------------------------------------------------------------------
export function EcgTelemetryIcon({ animated = false, ...props }: AladaIconProps) {
  return (
    <IconCanvas defaultTone="medical" {...props}>
      {({ gradId, strokeColor }) => (
        <>
          <rect
            x="2.75"
            y="4.25"
            width="18.5"
            height="15.5"
            rx="4"
            fill={gradId}
            fillOpacity={0.16}
            stroke={strokeColor}
            strokeWidth={1.75}
          />
          <path
            d="M5.5 12.25H8.4L9.95 8.5L12.15 15.75L14.1 10.6L15.35 12.25H18.5"
            stroke={strokeColor}
            strokeWidth={1.85}
            strokeLinecap="round"
            strokeLinejoin="round"
            className={animated ? 'animate-ecg-trace' : undefined}
          />
        </>
      )}
    </IconCanvas>
  );
}

// ---------------------------------------------------------------------------
// 4. Blood Drop Donor
// ---------------------------------------------------------------------------
export function BloodDropIcon(props: AladaIconProps) {
  return (
    <IconCanvas defaultTone="emergency" {...props}>
      {({ gradId, strokeColor }) => (
        <>
          <path
            d="M12 3C12 3 5.75 9.85 5.75 14.4C5.75 17.9 8.55 20.75 12 20.75C15.45 20.75 18.25 17.9 18.25 14.4C18.25 9.85 12 3 12 3Z"
            fill={gradId}
            fillOpacity={0.22}
            stroke={strokeColor}
            strokeWidth={1.75}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M12 12.1V16.6M9.75 14.35H14.25"
            stroke={strokeColor}
            strokeWidth={1.75}
            strokeLinecap="round"
          />
          <path
            d="M8.85 13.1C8.85 11.65 9.65 10.1 10.6 9.15"
            stroke={strokeColor}
            strokeOpacity={0.55}
            strokeWidth={1.4}
            strokeLinecap="round"
          />
        </>
      )}
    </IconCanvas>
  );
}

// ---------------------------------------------------------------------------
// 5. Smart Watch Sync (Alada Watch)
// ---------------------------------------------------------------------------
export function SmartWatchSyncIcon(props: AladaIconProps) {
  return (
    <IconCanvas defaultTone="medical" {...props}>
      {({ gradId, strokeColor }) => (
        <>
          <path
            d="M9.25 3.25H14.75L15.35 6.1H8.65L9.25 3.25ZM8.65 17.9H15.35L14.75 20.75H9.25L8.65 17.9Z"
            fill={gradId}
            fillOpacity={0.25}
            stroke={strokeColor}
            strokeWidth={1.65}
            strokeLinejoin="round"
          />
          <circle
            cx="12"
            cy="12"
            r="6.25"
            fill={gradId}
            fillOpacity={0.16}
            stroke={strokeColor}
            strokeWidth={1.75}
          />
          <path
            d="M9.5 12.15H10.9L11.65 10.4L12.75 13.65L13.5 12.15H14.65"
            stroke={strokeColor}
            strokeWidth={1.65}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M19.6 9.5C20.35 10.22 20.75 11.08 20.75 12C20.75 12.92 20.35 13.78 19.6 14.5"
            stroke={strokeColor}
            strokeWidth={1.65}
            strokeLinecap="round"
          />
        </>
      )}
    </IconCanvas>
  );
}

// ---------------------------------------------------------------------------
// 6. Ambulance GPS Beacon / Map Marker
// ---------------------------------------------------------------------------
export function AmbulanceBeaconIcon(props: AladaIconProps) {
  return (
    <IconCanvas defaultTone="emergency" {...props}>
      {({ gradId, strokeColor }) => (
        <>
          <path
            d="M12 21.25C12 21.25 18.5 15.6 18.5 10.25C18.5 6.66 15.59 3.75 12 3.75C8.41 3.75 5.5 6.66 5.5 10.25C5.5 15.6 12 21.25 12 21.25Z"
            fill={gradId}
            fillOpacity={0.22}
            stroke={strokeColor}
            strokeWidth={1.75}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle
            cx="12"
            cy="10.25"
            r="3.6"
            fill={gradId}
            fillOpacity={0.26}
            stroke={strokeColor}
            strokeWidth={1.5}
          />
          <path
            d="M12 8.45V12.05M10.2 10.25H13.8"
            stroke={strokeColor}
            strokeWidth={1.75}
            strokeLinecap="round"
          />
        </>
      )}
    </IconCanvas>
  );
}

// ---------------------------------------------------------------------------
// 7. 24/7 AI First-Aid & Pharmacy Cross
// ---------------------------------------------------------------------------
export function AiPharmacyIcon(props: AladaIconProps) {
  return (
    <IconCanvas defaultTone="vital" {...props}>
      {({ gradId, strokeColor }) => (
        <>
          <path
            d="M9.25 3.75H14.75V9.25H20.25V14.75H14.75V20.25H9.25V14.75H3.75V9.25H9.25V3.75Z"
            fill={gradId}
            fillOpacity={0.2}
            stroke={strokeColor}
            strokeWidth={1.75}
            strokeLinejoin="round"
          />
          <circle cx="12" cy="12" r="2" fill={strokeColor} fillOpacity={0.25} />
          <path
            d="M18.6 4.1L19.15 5.45L20.5 6L19.15 6.55L18.6 7.9L18.05 6.55L16.7 6L18.05 5.45L18.6 4.1Z"
            fill={strokeColor}
          />
        </>
      )}
    </IconCanvas>
  );
}

// ---------------------------------------------------------------------------
// 8. Ward / Elderly Guardian Care
// ---------------------------------------------------------------------------
export function WardElderlyIcon(props: AladaIconProps) {
  return (
    <IconCanvas defaultTone="amber" {...props}>
      {({ gradId, strokeColor }) => (
        <>
          <circle
            cx="9"
            cy="7.5"
            r="2.75"
            fill={gradId}
            fillOpacity={0.24}
            stroke={strokeColor}
            strokeWidth={1.75}
          />
          <circle
            cx="15.75"
            cy="8.75"
            r="2.15"
            fill={gradId}
            fillOpacity={0.18}
            stroke={strokeColor}
            strokeWidth={1.65}
          />
          <path
            d="M3.75 18.75C3.75 15.75 6.1 13.5 9 13.5C11.9 13.5 14.25 15.75 14.25 18.75"
            fill={gradId}
            fillOpacity={0.16}
            stroke={strokeColor}
            strokeWidth={1.75}
            strokeLinecap="round"
          />
          <path
            d="M14.75 14.1C17.2 14.3 19.25 16.15 19.5 18.75L19.75 20.5"
            stroke={strokeColor}
            strokeWidth={1.75}
            strokeLinecap="round"
          />
        </>
      )}
    </IconCanvas>
  );
}

// ---------------------------------------------------------------------------
// 9. Accessibility Vision Eye
// ---------------------------------------------------------------------------
export function VisionAccessibilityIcon(props: AladaIconProps) {
  return (
    <IconCanvas defaultTone="medical" {...props}>
      {({ gradId, strokeColor }) => (
        <>
          <path
            d="M2.75 12C4.65 7.9 8.02 5.75 12 5.75C15.98 5.75 19.35 7.9 21.25 12C19.35 16.1 15.98 18.25 12 18.25C8.02 18.25 4.65 16.1 2.75 12Z"
            fill={gradId}
            fillOpacity={0.18}
            stroke={strokeColor}
            strokeWidth={1.75}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle
            cx="12"
            cy="12"
            r="3"
            fill={gradId}
            fillOpacity={0.34}
            stroke={strokeColor}
            strokeWidth={1.75}
          />
          <path
            d="M3.5 5.25H6M3.5 5.25V7.75M20.5 5.25H18M20.5 5.25V7.75"
            stroke={strokeColor}
            strokeWidth={1.55}
            strokeLinecap="round"
          />
        </>
      )}
    </IconCanvas>
  );
}

// ---------------------------------------------------------------------------
// 10. Secret Admin Vault Shield
// ---------------------------------------------------------------------------
export function AdminVaultShieldIcon(props: AladaIconProps) {
  return (
    <IconCanvas defaultTone="slate" {...props}>
      {({ gradId, strokeColor }) => (
        <>
          <path
            d="M12 2.75L4.75 5.75V11.5C4.75 16.35 7.85 20.38 12 21.75C16.15 20.38 19.25 16.35 19.25 11.5V5.75L12 2.75Z"
            fill={gradId}
            fillOpacity={0.2}
            stroke={strokeColor}
            strokeWidth={1.75}
            strokeLinejoin="round"
          />
          <rect
            x="9.25"
            y="10.75"
            width="5.5"
            height="4.75"
            rx="1.25"
            fill={gradId}
            fillOpacity={0.3}
            stroke={strokeColor}
            strokeWidth={1.65}
          />
          <path
            d="M10.4 10.75V9.35C10.4 8.47 11.12 7.75 12 7.75C12.88 7.75 13.6 8.47 13.6 9.35V10.75"
            stroke={strokeColor}
            strokeWidth={1.65}
            strokeLinecap="round"
          />
        </>
      )}
    </IconCanvas>
  );
}

// ---------------------------------------------------------------------------
// 11. Doctor Stethoscope
// ---------------------------------------------------------------------------
export function DoctorStethoscopeIcon(props: AladaIconProps) {
  return (
    <IconCanvas defaultTone="medical" {...props}>
      {({ gradId, strokeColor }) => (
        <>
          <path
            d="M6.25 4.25V9.5C6.25 12.4 8.6 14.75 11.5 14.75C14.4 14.75 16.75 12.4 16.75 9.5V4.25"
            stroke={strokeColor}
            strokeWidth={1.75}
            strokeLinecap="round"
          />
          <path
            d="M4.75 4.25H7.75M15.25 4.25H18.25"
            stroke={strokeColor}
            strokeWidth={1.85}
            strokeLinecap="round"
          />
          <path
            d="M11.5 14.75V17.25C11.5 19.18 13.07 20.75 15 20.75C16.93 20.75 18.5 19.18 18.5 17.25V15.5"
            stroke={strokeColor}
            strokeWidth={1.75}
            strokeLinecap="round"
          />
          <circle
            cx="18.5"
            cy="13.5"
            r="2.25"
            fill={gradId}
            fillOpacity={0.28}
            stroke={strokeColor}
            strokeWidth={1.75}
          />
        </>
      )}
    </IconCanvas>
  );
}

// ---------------------------------------------------------------------------
// 12. Shift Schedule Calendar
// ---------------------------------------------------------------------------
export function ShiftCalendarIcon(props: AladaIconProps) {
  return (
    <IconCanvas defaultTone="medical" {...props}>
      {({ gradId, strokeColor }) => (
        <>
          <rect
            x="3.25"
            y="5"
            width="17.5"
            height="15.75"
            rx="3.25"
            fill={gradId}
            fillOpacity={0.16}
            stroke={strokeColor}
            strokeWidth={1.75}
          />
          <path
            d="M3.5 9.5H20.5M8 3.25V6.5M16 3.25V6.5"
            stroke={strokeColor}
            strokeWidth={1.75}
            strokeLinecap="round"
          />
          <circle
            cx="15.25"
            cy="15"
            r="3"
            fill={gradId}
            fillOpacity={0.28}
            stroke={strokeColor}
            strokeWidth={1.55}
          />
          <path
            d="M15.25 13.75V15.15L16.25 15.75"
            stroke={strokeColor}
            strokeWidth={1.45}
            strokeLinecap="round"
          />
        </>
      )}
    </IconCanvas>
  );
}

// ---------------------------------------------------------------------------
// 13. Hospital Facility
// ---------------------------------------------------------------------------
export function HospitalBuildingIcon(props: AladaIconProps) {
  return (
    <IconCanvas defaultTone="medical" {...props}>
      {({ gradId, strokeColor }) => (
        <>
          <rect
            x="4.5"
            y="4.25"
            width="15"
            height="16.5"
            rx="2.75"
            fill={gradId}
            fillOpacity={0.18}
            stroke={strokeColor}
            strokeWidth={1.75}
          />
          <path
            d="M12 7.5V11.5M10 9.5H14M9.5 20.75V16.25H14.5V20.75"
            stroke={strokeColor}
            strokeWidth={1.75}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}
    </IconCanvas>
  );
}

// ---------------------------------------------------------------------------
// 14. Medication Reminder Capsule
// ---------------------------------------------------------------------------
export function MedicationPillIcon(props: AladaIconProps) {
  return (
    <IconCanvas defaultTone="vital" {...props}>
      {({ gradId, strokeColor }) => (
        <>
          <rect
            x="4.2"
            y="10.1"
            width="15.6"
            height="7.4"
            rx="3.7"
            transform="rotate(-38 12 12)"
            fill={gradId}
            fillOpacity={0.2}
            stroke={strokeColor}
            strokeWidth={1.75}
          />
          <path
            d="M9.65 9.65L14.35 14.35"
            stroke={strokeColor}
            strokeWidth={1.75}
            strokeLinecap="round"
          />
        </>
      )}
    </IconCanvas>
  );
}

// ---------------------------------------------------------------------------
// 15. Consultation Chat
// ---------------------------------------------------------------------------
export function ConsultationChatIcon(props: AladaIconProps) {
  return (
    <IconCanvas defaultTone="medical" {...props}>
      {({ gradId, strokeColor }) => (
        <>
          <path
            d="M4 6.75C4 5.1 5.34 3.75 7 3.75H17C18.66 3.75 20 5.1 20 6.75V13.75C20 15.4 18.66 16.75 17 16.75H10.25L6.25 20.25V16.75C4.95 16.55 4 15.3 4 13.75V6.75Z"
            fill={gradId}
            fillOpacity={0.18}
            stroke={strokeColor}
            strokeWidth={1.75}
            strokeLinejoin="round"
          />
          <path
            d="M8.25 10.25H10.5L11.5 8.5L12.75 12L13.75 10.25H15.75"
            stroke={strokeColor}
            strokeWidth={1.65}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}
    </IconCanvas>
  );
}

// ---------------------------------------------------------------------------
// 16. Medical Disclaimer Clinical Shield
// ---------------------------------------------------------------------------
export function DisclaimerAlertIcon(props: AladaIconProps) {
  return (
    <IconCanvas defaultTone="amber" {...props}>
      {({ gradId, strokeColor }) => (
        <>
          <path
            d="M12 3.25L20.5 7.85V16.15L12 20.75L3.5 16.15V7.85L12 3.25Z"
            fill={gradId}
            fillOpacity={0.2}
            stroke={strokeColor}
            strokeWidth={1.75}
            strokeLinejoin="round"
          />
          <path
            d="M12 8.25V12.75"
            stroke={strokeColor}
            strokeWidth={1.9}
            strokeLinecap="round"
          />
          <circle cx="12" cy="15.85" r="1.05" fill={strokeColor} />
        </>
      )}
    </IconCanvas>
  );
}

// ---------------------------------------------------------------------------
// 17. Open Source Attribution ("Açyk çeşmeler")
// ---------------------------------------------------------------------------
export function OpenSourceLayersIcon(props: AladaIconProps) {
  return (
    <IconCanvas defaultTone="medical" {...props}>
      {({ gradId, strokeColor }) => (
        <>
          <path
            d="M12 3.5L20.25 8L12 12.5L3.75 8L12 3.5Z"
            fill={gradId}
            fillOpacity={0.24}
            stroke={strokeColor}
            strokeWidth={1.75}
            strokeLinejoin="round"
          />
          <path
            d="M3.75 12.25L12 16.75L20.25 12.25M3.75 16.25L12 20.75L20.25 16.25"
            stroke={strokeColor}
            strokeWidth={1.75}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}
    </IconCanvas>
  );
}

// ---------------------------------------------------------------------------
// 18. Verified / Confirmed Check
// ---------------------------------------------------------------------------
export function CheckVerifiedIcon(props: AladaIconProps) {
  return (
    <IconCanvas defaultTone="vital" {...props}>
      {({ gradId, strokeColor }) => (
        <>
          <circle
            cx="12"
            cy="12"
            r="8.75"
            fill={gradId}
            fillOpacity={0.2}
            stroke={strokeColor}
            strokeWidth={1.75}
          />
          <path
            d="M8.5 12.25L10.85 14.6L15.75 9.65"
            stroke={strokeColor}
            strokeWidth={1.9}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}
    </IconCanvas>
  );
}

// ---------------------------------------------------------------------------
// 19. Modal Close Cross
// ---------------------------------------------------------------------------
export function CloseCrossIcon(props: AladaIconProps) {
  return (
    <IconCanvas defaultTone="slate" {...props}>
      {({ gradId, strokeColor }) => (
        <>
          <circle
            cx="12"
            cy="12"
            r="8.75"
            fill={gradId}
            fillOpacity={0.14}
            stroke={strokeColor}
            strokeWidth={1.65}
          />
          <path
            d="M9.25 9.25L14.75 14.75M14.75 9.25L9.25 14.75"
            stroke={strokeColor}
            strokeWidth={1.75}
            strokeLinecap="round"
          />
        </>
      )}
    </IconCanvas>
  );
}

// ---------------------------------------------------------------------------
// 20. Directional Chevron
// ---------------------------------------------------------------------------
export interface ChevronArrowIconProps extends AladaIconProps {
  direction?: 'right' | 'left' | 'up' | 'down';
}

const DIRECTION_ROTATION: Record<NonNullable<ChevronArrowIconProps['direction']>, string> = {
  right: 'rotate-0',
  down: 'rotate-90',
  left: 'rotate-180',
  up: '-rotate-90',
};

export function ChevronArrowIcon({
  direction = 'right',
  className = '',
  ...props
}: ChevronArrowIconProps) {
  return (
    <IconCanvas
      defaultTone="slate"
      className={`${DIRECTION_ROTATION[direction]} ${className}`}
      {...props}
    >
      {({ strokeColor }) => (
        <path
          d="M9.5 6.5L15 12L9.5 17.5"
          stroke={strokeColor}
          strokeWidth={1.85}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </IconCanvas>
  );
}

// ---------------------------------------------------------------------------
// 21. Phone Call Confirmation ("Hassa/Hossara jaň edildi")
// ---------------------------------------------------------------------------
export function PhoneCallIcon(props: AladaIconProps) {
  return (
    <IconCanvas defaultTone="vital" {...props}>
      {({ gradId, strokeColor }) => (
        <>
          <path
            d="M5.25 6.4C5.25 5.21 6.21 4.25 7.4 4.25H9.35C9.89 4.25 10.36 4.61 10.5 5.13L11.2 7.8C11.33 8.28 11.15 8.79 10.74 9.08L9.35 10.08C10.32 12.02 11.98 13.68 13.92 14.65L14.92 13.26C15.21 12.85 15.72 12.67 16.2 12.8L18.87 13.5C19.39 13.64 19.75 14.11 19.75 14.65V16.6C19.75 17.79 18.79 18.75 17.6 18.75H16.5C10.29 18.75 5.25 13.71 5.25 7.5V6.4Z"
            fill={gradId}
            fillOpacity={0.22}
            stroke={strokeColor}
            strokeWidth={1.75}
            strokeLinejoin="round"
          />
          <path
            d="M14.75 5.25C16.55 5.65 18.35 7.45 18.75 9.25M14.75 8.15C15.45 8.4 16 8.95 16.25 9.65"
            stroke={strokeColor}
            strokeWidth={1.65}
            strokeLinecap="round"
          />
        </>
      )}
    </IconCanvas>
  );
}

// ---------------------------------------------------------------------------
// 22. Audio Alert Chime Toggle
// ---------------------------------------------------------------------------
export function SoundWaveBellIcon(props: AladaIconProps) {
  return (
    <IconCanvas defaultTone="medical" {...props}>
      {({ gradId, strokeColor }) => (
        <>
          <path
            d="M6.75 10C6.75 7.1 9.1 4.75 12 4.75C14.9 4.75 17.25 7.1 17.25 10V14.25L19 16.25H5L6.75 14.25V10Z"
            fill={gradId}
            fillOpacity={0.2}
            stroke={strokeColor}
            strokeWidth={1.75}
            strokeLinejoin="round"
          />
          <path
            d="M10 18.75C10.45 19.65 11.16 20.25 12 20.25C12.84 20.25 13.55 19.65 14 18.75"
            stroke={strokeColor}
            strokeWidth={1.75}
            strokeLinecap="round"
          />
        </>
      )}
    </IconCanvas>
  );
}

// ---------------------------------------------------------------------------
// Centralized Registry & Leaflet Custom Marker SVG Generator
// ---------------------------------------------------------------------------
export const ALADA_ICON_REGISTRY = {
  logo: AladaLogoIcon,
  sos: SosBeaconIcon,
  telemetry: EcgTelemetryIcon,
  blood: BloodDropIcon,
  watch: SmartWatchSyncIcon,
  ambulance: AmbulanceBeaconIcon,
  aiPharmacy: AiPharmacyIcon,
  wardElderly: WardElderlyIcon,
  vision: VisionAccessibilityIcon,
  adminVault: AdminVaultShieldIcon,
  doctor: DoctorStethoscopeIcon,
  shiftCalendar: ShiftCalendarIcon,
  hospital: HospitalBuildingIcon,
  medication: MedicationPillIcon,
  chat: ConsultationChatIcon,
  disclaimer: DisclaimerAlertIcon,
  openSource: OpenSourceLayersIcon,
  verified: CheckVerifiedIcon,
  close: CloseCrossIcon,
  chevron: ChevronArrowIcon,
  phoneCall: PhoneCallIcon,
  soundBell: SoundWaveBellIcon,
} as const;

export type AladaIconName = keyof typeof ALADA_ICON_REGISTRY;

/**
 * Pure SVG string factory for Leaflet `L.divIcon` map markers
 * (SOS Alert, Moving Ambulance, Elderly Ward, 24/7 Hospital/Pharmacy) — zero stock PNG pins.
 */
export function buildLeafletMarkerMarkup(
  kind: 'sos' | 'ambulance' | 'ward' | 'hospital' | 'pharmacy',
  badgeLabel?: string,
): string {
  const palette = {
    sos: { bg: '#E11D48', ring: 'rgba(244,63,94,0.42)' },
    ambulance: { bg: '#0284C7', ring: 'rgba(56,189,248,0.32)' },
    ward: { bg: '#D97706', ring: 'rgba(217,119,6,0.28)' },
    hospital: { bg: '#0369A1', ring: 'rgba(2,132,199,0.24)' },
    pharmacy: { bg: '#059669', ring: 'rgba(5,150,105,0.26)' },
  }[kind];

  const glyph =
    kind === 'ward'
      ? '<circle cx="18" cy="14" r="3" fill="#fff"/><path d="M12.5 23c0-3 2.5-5 5.5-5s5.5 2 5.5 5" stroke="#fff" stroke-width="2" stroke-linecap="round" fill="none"/>'
      : kind === 'sos'
        ? '<circle cx="18" cy="18" r="4.2" fill="#fff"/><path d="M18 10v3M18 23v3M10 18h3M23 18h3" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>'
        : kind === 'ambulance'
          ? '<rect x="11.5" y="13" width="13" height="9" rx="2" stroke="#fff" stroke-width="1.9" fill="none"/><path d="M18 15v5M15.5 17.5h5" stroke="#fff" stroke-width="2" stroke-linecap="round"/>'
          : '<path d="M18 12v12M12 18h12" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>';

  const pulseClass = kind === 'sos' ? 'class="animate-sos-ripple"' : '';
  const pill = badgeLabel
    ? `<div style="margin-top:2px;padding:1px 6px;border-radius:999px;background:#0B1120;color:#fff;font-size:10px;font-weight:800;white-space:nowrap;border:1px solid rgba(255,255,255,0.25);text-align:center;">${badgeLabel}</div>`
    : '';

  return `<div style="display:flex;flex-direction:column;align-items:center;">
    <svg width="36" height="36" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="18" cy="18" r="17" fill="${palette.ring}" ${pulseClass} />
      <circle cx="18" cy="18" r="12.5" fill="${palette.bg}" stroke="#FFFFFF" stroke-width="2" />
      ${glyph}
    </svg>
    ${pill}
  </div>`;
}
