/** Tasarım tokenları — docs/ARCHITECTURE.md §7.1 ile birebir. */
export const colors = {
  bg: { base: '#0A0B14', surface: '#141626', elevated: '#1D2036' },
  text: { primary: '#F2F0FA', secondary: '#A6A3BF', muted: '#6E6B88' },
  border: { subtle: '#2A2D45', strong: '#3A3E5E' },
  night: { bg: '#0B1030', accent: '#7C5CFF', glow: '#B9A6FF' },
  day: { bg: '#1A140C', accent: '#F5B33D', glow: '#FFD98A' },
  blood: { base: '#C8102E', deep: '#6E0A1A' },
  spy: { accent: '#2DD4BF', glow: '#99F6E4', bg: '#062A2A', deep: '#0B3B38' },
  success: '#34D399',
  danger: '#F87171',
} as const;

export const fonts = {
  display: 'Cinzel_700Bold',
  displaySemi: 'Cinzel_600SemiBold',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemi: 'Inter_600SemiBold',
} as const;

export const type = { xs: 12, sm: 14, md: 16, lg: 20, xl: 28, xxl: 40 } as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;
export const radius = { sm: 8, md: 14, lg: 20, pill: 999 } as const;

/** Minimum dokunma alanı (dp). */
export const HIT = 48;

export const motion = {
  cardFlipMs: 450,
  phaseColorMs: 600,
  phaseCinematicMs: 1200,
} as const;
