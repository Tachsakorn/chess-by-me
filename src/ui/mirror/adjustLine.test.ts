import { describe, expect, it } from 'vitest';
import {
  emptyAdjustment,
  setEnabled,
  type CountedGame,
  type LastChange,
  type MirrorAdjustment,
} from '@/analysis/mirror/adjust';
import { en } from '@/i18n/messages/en';
import { adjustLines } from './adjustLine';

const t = en.mirror.adjust;
const OWNER = 'chesscom:someone';
const SINCE = '2026-11-29T10:00:00.000Z';

const games = (count: number, step = 0): CountedGame[] =>
  Array.from({ length: count }, (_, i) => ({
    mode: 'serious',
    owner: OWNER,
    level: null,
    outcome: 'win',
    playedAt: new Date(Date.parse(SINCE) + (i + 1) * 60_000).toISOString(),
    bucket: 'blitz',
    step,
  }));

const at = (step: number, last: LastChange | null): MirrorAdjustment => ({
  ...emptyAdjustment(OWNER),
  byBucket: { blitz: { step, since: SINCE, base: null, last } },
});

const change = (
  direction: 'stronger' | 'weaker',
  wins: number,
  draws: number,
  losses: number,
): LastChange => ({ at: SINCE, direction, wins, draws, losses });

describe('adjustLines', () => {
  it('counts towards the first change', () => {
    expect(adjustLines(t, emptyAdjustment(OWNER), games(3), 'blitz')).toEqual({
      line: null,
      caption: 'Serious blitz games tune your Mirror: 3 of 10 played.',
      canReset: false,
    });
  });

  it('says it was made a bit stronger, and why', () => {
    const lines = adjustLines(t, at(1, change('stronger', 8, 0, 2)), games(4, 1), 'blitz');
    expect(lines.line).toBe(
      'Made a bit stronger after you won 8 of your last 10 Serious blitz games.',
    );
    expect(lines.caption).toBe('4 of 10 Serious blitz games since then.');
    expect(lines.canReset).toBe(true);
  });

  it('gives the score when there were draws', () => {
    expect(adjustLines(t, at(2, change('stronger', 6, 3, 1)), [], 'blitz').line).toBe(
      'Made stronger after you scored 7½ of your last 10 Serious blitz games.',
    );
  });

  it('says weaker after losses, and the limit', () => {
    expect(adjustLines(t, at(-3, change('weaker', 2, 0, 8)), [], 'blitz').line).toBe(
      'Made much weaker (the limit) after you lost 8 of your last 10 Serious blitz games.',
    );
  });

  it('tells a step back apart', () => {
    expect(adjustLines(t, at(1, change('weaker', 3, 0, 7)), [], 'blitz').line).toBe(
      'Made a bit stronger. Last change: a step weaker after you lost 7 of your last 10 Serious blitz games.',
    );
    const back = adjustLines(t, at(0, change('weaker', 3, 0, 7)), [], 'blitz');
    expect(back.line).toBe(
      'Back to your Mirror as built after you lost 7 of your last 10 Serious blitz games.',
    );
    expect(back.canReset).toBe(false);
  });

  it('names the kind of game picked', () => {
    expect(adjustLines(t, emptyAdjustment(OWNER), games(3), 'rapid').caption).toBe(
      'Serious rapid games tune your Mirror: 0 of 10 played.',
    );
  });

  it('says when Auto-adjust is off', () => {
    const off = setEnabled(at(2, change('stronger', 8, 0, 2)), false, SINCE);
    expect(adjustLines(t, off, games(4), 'blitz')).toEqual({
      line: null,
      caption: 'Auto-adjust is off. Your Mirror plays as built from your games.',
      canReset: false,
    });
  });
});
