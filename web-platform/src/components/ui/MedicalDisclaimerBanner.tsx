import { MEDICAL_DISCLAIMER } from '@alada/shared';
import { DisclaimerAlertIcon } from '../icons/AladaIcons';

export interface MedicalDisclaimerBannerProps {
  compact?: boolean;
  className?: string;
}

/**
 * Mandatory clinical safety notice required on AI First-Aid & Pharmacy guidance
 * and medical support surfaces (Turkmen Latin script).
 */
export function MedicalDisclaimerBanner({
  compact = false,
  className = '',
}: MedicalDisclaimerBannerProps) {
  return (
    <aside
      role="note"
      aria-label="Lukmançylyk duýduryşy"
      className={`flex items-start gap-3 rounded-2xl border border-alada-amber/30 bg-alada-amber-soft/90 ${
        compact ? 'px-3.5 py-2.5 text-xs' : 'p-4 text-xs sm:text-sm'
      } text-ink-primary ${className}`}
    >
      <DisclaimerAlertIcon size={compact ? 20 : 22} tone="amber" className="mt-0.5" />
      <div className="leading-relaxed">
        <span className="font-display font-bold text-alada-amber-dark">
          Lukmançylyk duýduryşy:{' '}
        </span>
        <span className="font-medium text-ink-primary">{MEDICAL_DISCLAIMER}</span>
      </div>
    </aside>
  );
}
