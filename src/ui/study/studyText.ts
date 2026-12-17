/**
 * What the Study hub shows, worked out from the puzzles and the results kept on the device (R2).
 * No chess here: the puzzles come from src/analysis/study.
 */
import { STUDY_CATEGORIES, type StudyCategory, type StudyPuzzle } from '@/analysis/study';
import type { StudyResult } from '@/data/local';

/**
 * The puzzle to practise next. Solved ones are left out, and it keeps to one topic when `category`
 * is given. In order:
 * 1. never tried and not opened this visit, in the order the puzzles come in;
 * 2. failed or answer shown, not opened this visit, in the same order (they go to the back);
 * 3. opened this visit, the least recently opened first.
 * `visited` holds the ids opened on the puzzle screen this visit, oldest first; the last one is the
 * puzzle on the screen and is never given back. Null when nothing is left.
 */
export function nextPuzzle(
  puzzles: readonly StudyPuzzle[],
  results: Readonly<Record<string, StudyResult>>,
  category?: StudyCategory,
  visited: readonly string[] = [],
): StudyPuzzle | null {
  const opened = visited;
  const onScreen = opened[opened.length - 1];
  // Where each puzzle was last opened this visit.
  const lastOpened = new Map<string, number>();
  opened.forEach((id, at) => lastOpened.set(id, at));
  const open = puzzles.filter(
    (p) =>
      (category === undefined || p.category === category) &&
      p.id !== onScreen &&
      results[p.id]?.result !== 'solved',
  );
  const fresh = open.filter((p) => !lastOpened.has(p.id));
  const again = open
    .filter((p) => lastOpened.has(p.id))
    .sort((a, b) => lastOpened.get(a.id)! - lastOpened.get(b.id)!);
  return fresh.find((p) => results[p.id] === undefined) ?? fresh[0] ?? again[0] ?? null;
}

/** How many puzzles of a topic are not solved yet. */
export function leftIn(
  puzzles: readonly StudyPuzzle[],
  results: Readonly<Record<string, StudyResult>>,
  category: StudyCategory,
): number {
  return puzzles.filter((p) => p.category === category && results[p.id]?.result !== 'solved')
    .length;
}

/**
 * How many puzzles are not solved yet, every topic (failed, shown and untried ones count). The
 * background asks for older games when fewer than 20 are left (R4 Task 9).
 */
export function openPuzzles(
  puzzles: readonly StudyPuzzle[],
  results: Readonly<Record<string, StudyResult>>,
): number {
  return puzzles.filter((p) => results[p.id]?.result !== 'solved').length;
}

export type HubState = 'no-games' | 'outdated' | 'no-puzzles' | 'ready';

/**
 * What the hub shows. `outdated`: no analysis of the current rules, but some of older rules, which
 * give puzzles once Game Review updates them.
 */
export function hubState({
  analysed,
  puzzles,
  outdated = 0,
}: {
  analysed: number;
  puzzles: number;
  outdated?: number;
}): HubState {
  if (analysed === 0) return outdated > 0 ? 'outdated' : 'no-games';
  return puzzles === 0 ? 'no-puzzles' : 'ready';
}

/**
 * The address of a puzzle (its id holds ':' and '#'). Opened from a topic row on the hub, it
 * carries the topic (`?topic=endgame`), so Next and Skip keep to it, after a reload too.
 */
export function puzzlePath(id: string, topic?: StudyCategory): string {
  return `/study/${encodeURIComponent(id)}${topic ? `?topic=${topic}` : ''}`;
}

/** The topic of a puzzle's address (its query string); undefined when there is none. */
export function topicOf(search: string): StudyCategory | undefined {
  const topic = new URLSearchParams(search).get('topic');
  return STUDY_CATEGORIES.find((category) => category === topic);
}
