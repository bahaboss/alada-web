import type { HTMLAttributes, ReactNode } from 'react';

export type BentoVariant = 'default' | 'interactive' | 'glass' | 'command' | 'emergency';

export interface BentoCardProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  as?: 'section' | 'article' | 'div';
  variant?: BentoVariant;
  padding?: 'sm' | 'md' | 'lg';
  icon?: ReactNode;
  eyebrow?: string;
  title?: ReactNode;
  subtitle?: ReactNode;
  headerAction?: ReactNode;
  children?: ReactNode;
}

const VARIANT_CLASSES: Record<BentoVariant, string> = {
  default: 'alada-bento-surface',
  interactive: 'alada-bento-surface alada-bento-interactive cursor-pointer group',
  glass: 'alada-glass rounded-[var(--radius-bento)]',
  command:
    'alada-glass-dark rounded-[var(--radius-bento)]',
  emergency:
    'alada-bento-surface border-alada-red/40 shadow-[-10px_0_32px_-16px_rgba(255,42,75,0.42),0_18px_44px_-14px_rgba(2,6,23,0.45)]',
};

const PADDING_CLASSES: Record<NonNullable<BentoCardProps['padding']>, string> = {
  sm: 'p-4 sm:p-5',
  md: 'p-5 sm:p-6',
  lg: 'p-6 sm:p-8',
};

export function BentoCard({
  as: Component = 'section',
  variant = 'default',
  padding = 'md',
  icon,
  eyebrow,
  title,
  subtitle,
  headerAction,
  className = '',
  children,
  ...rest
}: BentoCardProps) {
  const isCommand = variant === 'command';
  const hasHeader = Boolean(icon || eyebrow || title || subtitle || headerAction);

  return (
    <Component
      className={`${VARIANT_CLASSES[variant]} ${PADDING_CLASSES[padding]} ${className}`}
      {...rest}
    >
      {hasHeader ? (
        <header className="mb-4 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            {icon ? (
              <span
                className={`inline-flex size-10 shrink-0 items-center justify-center rounded-2xl border ${
                  isCommand
                    ? 'border-sky-400/20 bg-sky-400/10'
                    : 'border-white/10 bg-white/5'
                }`}
              >
                {icon}
              </span>
            ) : null}
            <div className="min-w-0">
              {eyebrow ? (
                <p
                  className={`text-[11px] font-semibold tracking-wider uppercase ${
                    isCommand ? 'text-sky-300' : 'text-alada-blue'
                  }`}
                >
                  {eyebrow}
                </p>
              ) : null}
              {title ? (
                <h3
                  className={`font-display text-base font-bold sm:text-lg ${
                    isCommand ? 'text-white' : 'text-ink-primary'
                  }`}
                >
                  {title}
                </h3>
              ) : null}
              {subtitle ? (
                <p
                  className={`mt-0.5 text-xs sm:text-sm ${
                    isCommand ? 'text-slate-300' : 'text-ink-secondary'
                  }`}
                >
                  {subtitle}
                </p>
              ) : null}
            </div>
          </div>
          {headerAction ? <div className="shrink-0">{headerAction}</div> : null}
        </header>
      ) : null}
      {children}
    </Component>
  );
}
