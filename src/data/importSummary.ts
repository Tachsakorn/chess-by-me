/**
 * What the app knows about how an account's games were imported, kept per account so Mirror setup
 * can say "200 used (the newest) · older games not read · 9 variant games left out"
 * (docs/import-depth-plan.md 4.4, owner Q2 2026-11-28: no reading every month only to count).
 * Pure: each update's report is merged into the summary saved before.
 */
import type { ImportReport } from './chesscom';
import type { LichessReport } from './lichess';

export interface ImportSummary {
  /**
   * Variant games left out: per Chess.com month (`YYYY/MM`), as a month read again must not count
   * twice; `all` for Lichess, whose updates never read a game twice. Unreadable PGNs (rare) are
   * neither shown nor kept.
   */
  variants: Record<string, number>;
  /** Older games may be on the site and were not read. */
  olderNotRead: boolean;
  /** Months (Chess.com) or requests (Lichess) the last update could not read. */
  failed: number;
}

/** How far an update has got, for "Reading Chess.com: Dec 2025 · 150 of 200 games". */
export interface ImportProgress {
  /** The Chess.com month just read (`YYYY/MM`); null before the first, and for Lichess. */
  month: string | null;
  games: number;
  target: number;
}

export function mergeChessCom(before: ImportSummary | null, report: ImportReport): ImportSummary {
  const variants = { ...(before?.variants ?? {}) };
  for (const [month, count] of Object.entries(report.variantsByMonth)) {
    // The month still being played can gain games, never lose them.
    variants[month] = Math.max(variants[month] ?? 0, count);
  }
  return { variants, olderNotRead: report.olderNotRead, failed: report.failedMonths.length };
}

export function mergeLichess(before: ImportSummary | null, report: LichessReport): ImportSummary {
  const variants = { ...(before?.variants ?? {}) };
  if (report.variants > 0) variants.all = (variants.all ?? 0) + report.variants;
  return { variants, olderNotRead: report.olderNotRead, failed: report.failed };
}

export function variantTotal(summary: ImportSummary | null): number {
  return Object.values(summary?.variants ?? {}).reduce((sum, n) => sum + n, 0);
}
