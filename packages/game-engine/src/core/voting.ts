import type { PlayerId } from '@gece-yarisi/shared';

export const SKIP = 'SKIP' as const;
export type Ballot = PlayerId | typeof SKIP;

/** Oylama önerisi eşiği: yaşayanların salt çoğunluğu — 5 kişi → 3, 4 kişi → 3, 6 kişi → 4. */
export function majorityOf(count: number): number {
  return Math.floor(count / 2) + 1;
}

export interface Tally {
  /** Aday → oy sayısı (oy almayan adaylar 0 ile yer alır). */
  counts: Record<PlayerId, number>;
  skips: number;
  /** En yüksek oyu alan aday(lar). Hiç oy yoksa boş. */
  leaders: PlayerId[];
  topCount: number;
}

export function tally(ballots: Record<PlayerId, Ballot>, candidates: readonly PlayerId[]): Tally {
  const counts: Record<PlayerId, number> = {};
  for (const c of candidates) counts[c] = 0;
  let skips = 0;
  for (const b of Object.values(ballots)) {
    if (b === SKIP) skips++;
    else if (b in counts) counts[b] = (counts[b] ?? 0) + 1;
  }
  let topCount = 0;
  for (const c of candidates) topCount = Math.max(topCount, counts[c] ?? 0);
  const leaders = topCount === 0 ? [] : candidates.filter((c) => counts[c] === topCount);
  return { counts, skips, leaders, topCount };
}
