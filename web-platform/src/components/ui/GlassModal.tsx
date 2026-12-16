import { useEffect, useId, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CloseCrossIcon } from '../icons/AladaIcons';

export interface GlassModalProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  subtitle?: ReactNode;
  icon?: ReactNode;
  maxWidth?: 'md' | 'lg' | 'xl' | '2xl' | 'full';
  /** Removes inner content margin/padding so full-frame maps fill 100% of the modal body. */
  flushBody?: boolean;
  footer?: ReactNode;
  children: ReactNode;
}

const WIDTH_CLASSES: Record<NonNullable<GlassModalProps['maxWidth']>, string> = {
  md: 'max-w-md max-h-[90dvh]',
  lg: 'max-w-lg max-h-[90dvh]',
  xl: 'max-w-xl max-h-[90dvh]',
  '2xl': 'max-w-2xl max-h-[90dvh]',
  full: 'max-w-[92vw] h-[85dvh]',
};

export function GlassModal({
  open,
  onClose,
  title,
  subtitle,
  icon,
  maxWidth = 'lg',
  flushBody = false,
  footer,
  children,
}: GlassModalProps) {
  const titleId = useId();
  const subtitleId = useId();

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  const isFull = maxWidth === 'full';

  return createPortal(
    <div
      className="fixed inset-0 z-[2000] flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={subtitle ? subtitleId : undefined}
    >
      <div
        className="fixed inset-0 bg-[#020612]/72 backdrop-blur-md transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        className={`alada-glass-neon relative z-10 flex w-full flex-col overflow-hidden rounded-[var(--radius-bento-lg)] ${WIDTH_CLASSES[maxWidth]} ${
          flushBody ? 'p-4 sm:p-5' : 'p-5 sm:p-7'
        }`}
      >
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-500/15 pb-3.5">
          <div className="flex items-start gap-3">
            {icon ? (
              <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-2xl border border-slate-500/15 bg-surface">
                {icon}
              </span>
            ) : null}
            <div>
              <h2 id={titleId} className="font-display text-lg font-bold text-ink-primary sm:text-xl">
                {title}
              </h2>
              {subtitle ? (
                <p id={subtitleId} className="mt-0.5 text-xs text-ink-secondary sm:text-sm">
                  {subtitle}
                </p>
              ) : null}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Penjiräni ýapmak"
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-ink-secondary transition hover:bg-slate-500/12 hover:text-ink-primary"
          >
            <CloseCrossIcon size={22} />
          </button>
        </header>

        <div
          className={
            isFull || flushBody
              ? 'mt-3 min-h-0 flex-1 overflow-hidden'
              : 'mt-4 min-h-0 flex-1 overflow-y-auto text-sm text-ink-secondary'
          }
        >
          {children}
        </div>

        {footer ? (
          <footer className="mt-4 flex shrink-0 flex-wrap items-center justify-end gap-3 border-t border-slate-500/15 pt-3.5">
            {footer}
          </footer>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}
