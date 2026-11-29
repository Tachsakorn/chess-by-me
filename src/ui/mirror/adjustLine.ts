/**
 * The M6 lines in the Mirror's box (docs/mirror-m6-plan.md section 10): where the Mirror is for the
 * kind of game picked, and how far the count has got. Pure.
 */
import {
  windowOf,
  WINDOW,
  type CountedGame,
  type MirrorAdjustment,
} from '@/analysis/mirror/adjust';
import type { TcBucket } from '@/analysis/mirror/timeBucket';
import type { Messages } from '@/i18n/messages/en';

export interface AdjustLines {
  /** The main line; null before any change, when the progress says it all. */
  line: string | null;
  /** The count, or the switch being off. */
  caption: string;
  canReset: boolean;
}

export function adjustLines(
  t: Messages['mirror']['adjust'],
  adjust: MirrorAdjustment,
  games: readonly CountedGame[],
  bucket: TcBucket,
): AdjustLines {
  if (!adjust.enabled) return { line: null, caption: t.off, canReset: false };
  const kind = t.kinds[bucket];
  const state = adjust.byBucket[bucket];
  const step = state?.step ?? 0;
  const played = Math.min(WINDOW, windowOf(adjust, games, bucket).length);
  const last = state?.last ?? null;
  if (step === 0 && last === null) {
    return { line: null, caption: t.first(played, WINDOW, kind), canReset: false };
  }
  const caption = t.since(played, WINDOW, kind);
  if (last === null) return { line: t.made(step, null), caption, canReset: step !== 0 };
  const stronger = last.direction === 'stronger';
  const why = t.why({ ...last, stronger }, WINDOW, kind);
  if (step === 0) return { line: t.back(why), caption, canReset: false };
  // The last change went the way the Mirror now is: one sentence. Else it was a step back.
  const line =
    stronger === step > 0
      ? t.made(step, why)
      : `${t.made(step, null)} ${t.stepBack(stronger, why)}`;
  return { line, caption, canReset: true };
}
