/** The line under Play Mirror on Home (UI v6): what the Mirror knows and where Auto-adjust is. Pure. */
import { WINDOW } from '@/analysis/mirror/adjust';
import type { TcBucket } from '@/analysis/mirror/timeBucket';
import type { Messages } from '@/i18n/messages/en';

export interface MirrorHomeFacts {
  /** Analysed games the Mirror learnt from. */
  analysed: number;
  /** The kind of game the user plays most (what Mirror setup picks first). */
  bucket: TcBucket;
  enabled: boolean;
  /** The Auto-adjust step of that kind of game, -3..3. */
  step: number;
  /** Serious games of that kind counted since the last change. */
  played: number;
}

export function mirrorHomeLine(t: Messages['home']['mirrorLine'], facts: MirrorHomeFacts): string {
  const analysed = t.analysed(facts.analysed);
  if (!facts.enabled) return `${analysed} · ${t.off}`;
  const step = facts.step > 0 ? `+${facts.step}` : facts.step < 0 ? `−${-facts.step}` : '0';
  return [
    analysed,
    t.level(t.kinds[facts.bucket], step),
    t.played(Math.min(WINDOW, facts.played), WINDOW),
  ].join(' · ');
}
