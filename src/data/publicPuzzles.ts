/**
 * The public puzzles (R5): Lichess puzzles (CC0-1.0) picked and checked beforehand by
 * `scripts/build-public-puzzles.mjs`, for readers whose own games give too few. One file per topic
 * on the app's own site, fetched when the topic is first opened and then kept on the device (`kv`,
 * `public:puzzles:<topic>`). Lichess itself is never asked. docs/sources/study.md.
 */
import { REQUEST_TIMEOUT_MS } from './http';
import { local } from './local';
import endgameUrl from './publicPuzzles/endgame.json?url';
import middlegameUrl from './publicPuzzles/middlegame.json?url';
import openingUrl from './publicPuzzles/opening.json?url';
import tacticsUrl from './publicPuzzles/tactics.json?url';

export type PublicTopic = 'opening' | 'middlegame' | 'endgame' | 'tactics';

/** Raised with the files (`SET_VERSION`, scripts/public-puzzle-rules.mjs): kept copies are replaced. */
export const PUBLIC_SET_VERSION = 1;
export const PUBLIC_PER_TOPIC = 1500;
/** A connection that never answers counts as none after this, the body included. */
export const PUBLIC_FETCH_TIMEOUT_MS = REQUEST_TIMEOUT_MS;

export interface PublicPuzzle {
  /** The id Lichess gave it. */
  id: string;
  topic: PublicTopic;
  /** The position before the opponent's move, which is the first of `moves`. */
  fen: string;
  /** In UCI: the opponent's move, then the reader's and the opponent's in turn. */
  moves: readonly string[];
  /** Its Lichess puzzle rating. */
  rating: number;
}

function puzzleOf(row: unknown, topic: PublicTopic): PublicPuzzle | null {
  if (!Array.isArray(row)) return null;
  const [id, fen, line, rating] = row as unknown[];
  if (typeof id !== 'string' || typeof fen !== 'string') return null;
  if (typeof line !== 'string' || typeof rating !== 'number') return null;
  const moves = line.split(' ');
  if (moves.length < 2 || moves.length % 2 !== 0) return null;
  return { id, topic, fen, moves, rating };
}

const versionOf = (value: unknown) => (value as { version?: unknown } | null | undefined)?.version;

/** Null unless `value` is a whole file of this topic (of any version). */
export function parsePublicSet(value: unknown, topic: PublicTopic): PublicPuzzle[] | null {
  if (typeof versionOf(value) !== 'number') return null;
  const { topic: own, puzzles } = value as { topic?: unknown; puzzles?: unknown };
  if (own !== topic || !Array.isArray(puzzles) || puzzles.length !== PUBLIC_PER_TOPIC) return null;
  const parsed: PublicPuzzle[] = [];
  for (const row of puzzles) {
    const puzzle = puzzleOf(row, topic);
    if (!puzzle) return null;
    parsed.push(puzzle);
  }
  return parsed;
}

export interface PublicDeps {
  read(topic: PublicTopic): Promise<unknown>;
  keep(topic: PublicTopic, value: unknown): Promise<void>;
  /** Rejects when the file cannot be had. */
  fetchFile(topic: PublicTopic): Promise<unknown>;
}

const URLS: Record<PublicTopic, string> = {
  opening: openingUrl,
  middlegame: middlegameUrl,
  endgame: endgameUrl,
  tactics: tacticsUrl,
};

const DEPS: PublicDeps = {
  read: (topic) => local.getPublicPuzzles(topic),
  keep: (topic, value) => local.setPublicPuzzles(topic, value),
  async fetchFile(topic) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), PUBLIC_FETCH_TIMEOUT_MS);
    try {
      const response = await fetch(URLS[topic], { signal: controller.signal });
      if (!response.ok) throw new Error(`public puzzles: HTTP ${response.status}`);
      return (await response.json()) as unknown;
    } finally {
      clearTimeout(timer);
    }
  },
};

type Loaded = { ok: true; puzzles: PublicPuzzle[] } | { ok: false };

/** The loads under way: a topic asked for twice at the same moment is read and fetched once. */
const underWay = new WeakMap<PublicDeps, Map<PublicTopic, Promise<Loaded>>>();

/**
 * The puzzles of one topic: the copy kept on the device, else the file from the site, which is
 * then kept. A copy of an older version is used only when the new file cannot be fetched.
 */
export function loadPublicPuzzles(topic: PublicTopic, deps: PublicDeps = DEPS): Promise<Loaded> {
  const loads = underWay.get(deps) ?? new Map<PublicTopic, Promise<Loaded>>();
  underWay.set(deps, loads);
  const load = loads.get(topic) ?? read(topic, deps).finally(() => loads.delete(topic));
  loads.set(topic, load);
  return load;
}

async function read(topic: PublicTopic, deps: PublicDeps): Promise<Loaded> {
  // Storage that cannot be read is as good as empty here: the file can still be fetched.
  const kept = await deps.read(topic).catch(() => undefined);
  const mine = parsePublicSet(kept, topic);
  if (mine && versionOf(kept) === PUBLIC_SET_VERSION) return { ok: true, puzzles: mine };

  const file = await deps.fetchFile(topic).catch(() => undefined);
  const fetched = parsePublicSet(file, topic);
  if (!fetched) return mine ? { ok: true, puzzles: mine } : { ok: false };
  // A full device: played from memory, and fetched again the next time.
  await deps.keep(topic, file).catch(() => {});
  return { ok: true, puzzles: fetched };
}
