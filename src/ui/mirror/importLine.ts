/**
 * The line under "Built from" on Mirror setup (docs/import-depth-plan.md 4.4, owner Q2): while an
 * update runs, how far it has got; otherwise, only when games were left out, how many are used and
 * why the others were left out. Pure.
 */
import { variantTotal, type ImportProgress, type ImportSummary } from '@/data/importSummary';
import type { AccountSource } from '@/data/ratings';
import type { Messages } from '@/i18n/messages/en';
import { formatArchiveMonth } from '@/ui/model/games';

export function importLine(
  t: Messages['mirror']['imported'],
  input: {
    source: AccountSource;
    /** The account's games kept in the app. */
    used: number;
    summary: ImportSummary | null;
    progress: ImportProgress | null;
  },
): string | null {
  const { source, used, summary, progress } = input;
  if (progress) {
    const month = progress.month === null ? null : formatArchiveMonth(progress.month);
    return t.reading(source, month, progress.games, progress.target);
  }
  // Imported before the app kept a summary: said after the next update.
  if (!summary) return null;
  // Every game read and none left out: nothing to say (UX review 2026-12-11).
  const parts = summary.olderNotRead ? [t.used(used)] : [];
  const variants = variantTotal(summary);
  if (variants > 0) parts.push(t.variants(variants));
  if (summary.failed > 0) {
    parts.push(source === 'chesscom' ? t.failedMonths(summary.failed) : t.failedLichess);
  }
  return parts.length > 0 ? parts.join(' · ') : null;
}
