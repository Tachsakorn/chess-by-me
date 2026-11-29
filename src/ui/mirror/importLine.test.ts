import { describe, expect, it } from 'vitest';
import { en } from '@/i18n/messages/en';
import { importLine } from './importLine';

const t = en.mirror.imported;
const summary = { variants: { '2026/11': 2, '2025/12': 7 }, olderNotRead: true, failed: 0 };

describe('importLine', () => {
  it('says how many games are used, that older ones were not read, and the variants left out', () => {
    expect(importLine(t, { source: 'chesscom', used: 200, summary, progress: null })).toBe(
      '200 used (the newest) · older games not read · 9 variant games left out',
    );
  });

  it('says every game was read for a small account, with no variants', () => {
    const all = { variants: {}, olderNotRead: false, failed: 0 };
    expect(importLine(t, { source: 'lichess', used: 12, summary: all, progress: null })).toBe(
      '12 used · every game read',
    );
  });

  it('names failed months on Chess.com and failed older games on Lichess', () => {
    const failed = { ...summary, variants: {}, failed: 1 };
    expect(importLine(t, { source: 'chesscom', used: 69, summary: failed, progress: null })).toBe(
      "69 used (the newest) · older games not read · 1 month couldn't be read, trying again next update",
    );
    expect(importLine(t, { source: 'lichess', used: 5, summary: failed, progress: null })).toBe(
      "5 used (the newest) · older games not read · Older games couldn't be read, trying again next update",
    );
  });

  it('shows the update in progress instead, with the month being read', () => {
    const progress = { month: '2025/12', games: 150, target: 200 };
    expect(importLine(t, { source: 'chesscom', used: 15, summary, progress })).toBe(
      'Reading Chess.com: Dec 2025 · 150 of 200 games',
    );
    const lichess = { month: null, games: 0, target: 200 };
    expect(importLine(t, { source: 'lichess', used: 0, summary: null, progress: lichess })).toBe(
      'Reading Lichess · 0 of 200 games',
    );
  });

  it('says nothing for an account imported before the app kept a summary', () => {
    expect(
      importLine(t, { source: 'chesscom', used: 15, summary: null, progress: null }),
    ).toBeNull();
  });
});
