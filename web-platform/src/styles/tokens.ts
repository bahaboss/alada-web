/**
 * Programmatic 2026 Healthcare Design Tokens for JS/TS consumers
 * (Recharts charts, Leaflet custom SVG markers, GSAP timelines).
 */
export const ALADA_TOKENS = {
  colors: {
    canvas: '#F6F8FB',
    surface: '#FFFFFF',
    commandDark: '#0B1120',
    commandSurface: '#111A2E',
    emergency: {
      DEFAULT: '#E11D48',
      light: '#F43F5E',
      dark: '#BE123C',
      soft: '#FFF1F2',
    },
    medical: {
      DEFAULT: '#0284C7',
      light: '#38BDF8',
      dark: '#0369A1',
      soft: '#F0F9FF',
    },
    vital: {
      DEFAULT: '#059669',
      light: '#34D399',
      dark: '#047857',
      soft: '#ECFDF5',
    },
    amber: {
      DEFAULT: '#D97706',
      light: '#FBBF24',
      dark: '#B45309',
      soft: '#FFFBEB',
    },
    ink: {
      primary: '#0F172A',
      secondary: '#334155',
      muted: '#64748B',
    },
    border: 'rgba(15, 23, 42, 0.08)',
  },
  fonts: {
    display: '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif',
    sans: '"Inter", ui-sans-serif, system-ui, sans-serif',
  },
  radii: {
    bentoSm: 16,
    bento: 24,
    bentoLg: 32,
  },
} as const;
