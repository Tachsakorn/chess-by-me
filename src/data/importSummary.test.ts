import { describe, expect, it } from 'vitest';
import type { ImportReport } from './chesscom';
import { mergeChessCom, mergeLichess, variantTotal } from './importSummary';

const report = (over: Partial<ImportReport>): ImportReport => ({
  monthsRead: 1,
  olderNotRead: true,
  variants: 0,
  unreadable: 0,
  failedMonths: [],
  variantsByMonth: {},
  ...over,
});

describe('import summary', () => {
  it('keeps what the first walk left out when a later update reads one month', () => {
    const first = mergeChessCom(null, report({ variantsByMonth: { '2026/11': 2, '2025/12': 1 } }));
    expect(variantTotal(first)).toBe(3);
    const next = mergeChessCom(first, report({ variantsByMonth: { '2026/11': 2 } }));
    expect(variantTotal(next)).toBe(3);
    const more = mergeChessCom(next, report({ variantsByMonth: { '2026/11': 3 } }));
    expect(variantTotal(more)).toBe(4);
  });

  it('takes the last update for older-not-read and failures', () => {
    const failed = mergeChessCom(null, report({ failedMonths: ['m'], olderNotRead: true }));
    expect(failed).toMatchObject({ failed: 1, olderNotRead: true });
    expect(mergeChessCom(failed, report({ olderNotRead: false }))).toMatchObject({
      failed: 0,
      olderNotRead: false,
    });
  });

  it('adds up the variants each Lichess update left out, not unreadable games', () => {
    const lichess = { olderNotRead: true, variants: 1, unreadable: 1, failed: 0 };
    const first = mergeLichess(null, lichess);
    expect(variantTotal(mergeLichess(first, { ...lichess, variants: 2, failed: 1 }))).toBe(3);
    expect(variantTotal(null)).toBe(0);
  });
});
