import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { VisionLevel, isAccessibilityModeRequired } from '@alada/shared';
import { VisionAccessibilityIcon } from '../components/icons/AladaIcons';

export type AccessibilityTier = 'standard' | 'elevated' | 'maximum';

interface ProfileAccessibilityInput {
  visionLevel?: VisionLevel | null;
  hasDisability?: boolean | null;
}

interface AccessibilityContextValue {
  /** Currently active tier applied to `<html data-a11y="...">`. */
  tier: AccessibilityTier;
  /** Whether elevated or maximum high-contrast / large-font mode is active. */
  isAccessibleMode: boolean;
  /** Explicit user override (`null` means automatic from profile). */
  manualOverride: AccessibilityTier | null;
  /** Set manual accessibility override (`null` resets to automatic profile mode). */
  setManualOverride: (tier: AccessibilityTier | null) => void;
  /** Cycle through standard -> elevated (1.25x) -> maximum (1.4x high contrast). */
  cycleAccessibilityTier: () => void;
  /** Bind the logged-in or previewed patient's vision/disability attributes. */
  syncProfileAccessibility: (profile: ProfileAccessibilityInput | null) => void;
}

const STORAGE_KEY = 'alada.v1.a11yOverride';

const TIER_LABELS: Record<AccessibilityTier, string> = {
  standard: 'Adaty görnüş',
  elevated: 'Ulaldylan (1.25x)',
  maximum: 'Ýokary kontrast (1.4x)',
};

const AccessibilityContext = createContext<AccessibilityContextValue | null>(null);

function readStoredOverride(): AccessibilityTier | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === 'standard' || raw === 'elevated' || raw === 'maximum') {
      return raw;
    }
    return null;
  } catch {
    return null;
  }
}

export function deriveTierFromProfile(
  profile: ProfileAccessibilityInput | null,
): AccessibilityTier {
  if (!profile) return 'standard';
  const visionLevel = profile.visionLevel ?? VisionLevel.GOOD;
  const hasDisability = Boolean(profile.hasDisability);

  if (visionLevel === VisionLevel.BLIND) {
    return 'maximum';
  }
  if (isAccessibilityModeRequired({ visionLevel, hasDisability })) {
    return 'elevated';
  }
  return 'standard';
}

export function AccessibilityProvider({
  initialProfile = null,
  children,
}: {
  initialProfile?: ProfileAccessibilityInput | null;
  children: ReactNode;
}) {
  const [profileState, setProfileState] = useState<ProfileAccessibilityInput | null>(
    initialProfile,
  );
  const [manualOverride, setManualOverrideState] = useState<AccessibilityTier | null>(() =>
    readStoredOverride(),
  );

  const profileTier = deriveTierFromProfile(profileState);
  const tier: AccessibilityTier = manualOverride ?? profileTier;

  useEffect(() => {
    document.documentElement.dataset.a11y = tier;
  }, [tier]);

  const setManualOverride = useCallback((next: AccessibilityTier | null) => {
    setManualOverrideState(next);
    try {
      if (next === null) {
        window.localStorage.removeItem(STORAGE_KEY);
      } else {
        window.localStorage.setItem(STORAGE_KEY, next);
      }
    } catch {
      // Ignore storage quota restrictions
    }
  }, []);

  const cycleAccessibilityTier = useCallback(() => {
    const order: AccessibilityTier[] = ['standard', 'elevated', 'maximum'];
    const nextIndex = (order.indexOf(tier) + 1) % order.length;
    setManualOverride(order[nextIndex]);
  }, [tier, setManualOverride]);

  const syncProfileAccessibility = useCallback(
    (profile: ProfileAccessibilityInput | null) => {
      setProfileState(profile);
      // When a profile explicitly requires accessibility adaptation (LOW / BLIND / disability),
      // clear any stale guest override so the medical profile adaptation takes effect immediately.
      if (profile && deriveTierFromProfile(profile) !== 'standard') {
        setManualOverrideState(null);
        try {
          window.localStorage.removeItem(STORAGE_KEY);
        } catch {
          // Ignore
        }
      }
    },
    [],
  );

  const value = useMemo<AccessibilityContextValue>(
    () => ({
      tier,
      isAccessibleMode: tier !== 'standard',
      manualOverride,
      setManualOverride,
      cycleAccessibilityTier,
      syncProfileAccessibility,
    }),
    [tier, manualOverride, setManualOverride, cycleAccessibilityTier, syncProfileAccessibility],
  );

  return <AccessibilityContext.Provider value={value}>{children}</AccessibilityContext.Provider>;
}

export function useAccessibility(): AccessibilityContextValue {
  const ctx = useContext(AccessibilityContext);
  if (!ctx) {
    throw new Error('useAccessibility must be used within an AccessibilityProvider');
  }
  return ctx;
}

/** Compact icon-only accessibility button (cycles standard -> 1.25x -> 1.4x high contrast). */
export function AccessibilityToggleButton({
  className = '',
  showLabel = false,
}: {
  className?: string;
  showLabel?: boolean;
}) {
  const { tier, cycleAccessibilityTier } = useAccessibility();
  const active = tier !== 'standard';

  return (
    <button
      type="button"
      onClick={cycleAccessibilityTier}
      title={TIER_LABELS[tier]}
      aria-label={`Elýeterlilik tertibi: ${TIER_LABELS[tier]}. Üýtgetmek üçin basyň`}
      aria-pressed={active}
      className={`inline-flex items-center justify-center gap-1.5 rounded-full border transition ${
        showLabel ? 'h-9 px-3 text-xs font-semibold' : 'size-9'
      } ${
        active
          ? 'border-sky-400/60 bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/35'
          : 'border-white/15 bg-white/[0.06] text-ink-primary hover:border-alada-blue/45 hover:bg-alada-blue-soft'
      } ${className}`}
    >
      <VisionAccessibilityIcon size={18} tone="medical" />
      {showLabel ? <span>{TIER_LABELS[tier]}</span> : null}
    </button>
  );
}
