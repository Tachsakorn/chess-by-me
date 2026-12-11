/**
 * Which game the background analysis does next (R4, owner question 1, first option): the game in
 * progress at the last visit, then saved analyses made under older rules (rebuilt, no engine),
 * then games the reader opened but did not analyse, then the newest game first. Pure.
 */
import type { GameRecord } from '@/contract';
import { MAX_TRIES } from './scheduler';

const STANDARD_START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export type BackgroundJob = { kind: 'rebuild' | 'analyse'; gameId: string };

export interface OrderInput {
  /** The connected accounts' games (any order). */
  games: readonly GameRecord[];
  /** Game id → rules version of its saved analysis (undefined: saved before versions). */
  analysedRules: ReadonlyMap<string, number | undefined>;
  /** Ids of games the reader opened (a `progress` entry). */
  opened: ReadonlySet<string>;
  /** Failed tries per game, and the app version they happened in. */
  failures: Readonly<Record<string, { tries: number; version: string }>>;
  appVersion: string;
  /** The game in progress at the last visit. */
  current: string | null;
}

/** Games the background can analyse at all, newest first (no date last, then list order). */
function candidates(input: OrderInput): GameRecord[] {
  const usable = input.games.filter((game) => {
    if (game.initialFen !== STANDARD_START || game.moves.length === 0) return false;
    const failed = input.failures[game.id];
    return !(failed && failed.version === input.appVersion && failed.tries >= MAX_TRIES);
  });
  const time = (game: GameRecord) =>
    game.playedAt === null ? Number.NEGATIVE_INFINITY : Date.parse(game.playedAt);
  return usable
    .map((game, index) => ({ game, index }))
    .sort((a, b) => time(b.game) - time(a.game) || a.index - b.index)
    .map(({ game }) => game);
}

/** The next job, or null when every game the background can do is done. */
export function nextJob(input: OrderInput, rulesVersion: number): BackgroundJob | null {
  const games = candidates(input);
  const saved = (id: string) => input.analysedRules.has(id);
  const current = (id: string) => saved(id) && input.analysedRules.get(id) === rulesVersion;
  const job = (game: GameRecord): BackgroundJob => ({
    kind: saved(game.id) ? 'rebuild' : 'analyse',
    gameId: game.id,
  });

  const inProgress = games.find((game) => game.id === input.current && !current(game.id));
  if (inProgress) return job(inProgress);
  const outdated = games.find((game) => saved(game.id) && !current(game.id));
  if (outdated) return job(outdated);
  const opened = games.find((game) => !saved(game.id) && input.opened.has(game.id));
  if (opened) return job(opened);
  const fresh = games.find((game) => !saved(game.id));
  return fresh ? job(fresh) : null;
}

/** Games done under the current rules, out of the games the background can do. */
export function workLeft(input: OrderInput, rulesVersion: number): { done: number; total: number } {
  const games = candidates(input);
  const done = games.filter((game) => input.analysedRules.get(game.id) === rulesVersion).length;
  return { done, total: games.length };
}
