import type { Phase } from '@gece-yarisi/shared';
import { colors } from './tokens';

export interface PhaseTheme {
  /** Arka plan gradyanı: üst → alt */
  gradient: readonly [string, string];
  accent: string;
  glow: string;
}

const night: PhaseTheme = {
  gradient: [colors.night.bg, colors.bg.base],
  accent: colors.night.accent,
  glow: colors.night.glow,
};

const day: PhaseTheme = {
  gradient: [colors.day.bg, colors.bg.base],
  accent: colors.day.accent,
  glow: colors.day.glow,
};

const danger: PhaseTheme = {
  gradient: [colors.blood.deep, colors.bg.base],
  accent: colors.blood.base,
  glow: '#FF6B81',
};

/** Faz → tema. Geçişler PhaseThemeProvider'da (4. aşama) interpolateColor ile yumuşatılacak. */
export function themeForPhase(phase: Phase): PhaseTheme {
  switch (phase) {
    case 'DAY_ANNOUNCE':
    case 'DAY_DISCUSSION':
    case 'SPY_QUESTIONING':
      return day;
    case 'VOTING':
    case 'VOTE_RESULT':
    case 'SPY_FINAL_VOTE':
      return danger;
    default:
      return night;
  }
}
