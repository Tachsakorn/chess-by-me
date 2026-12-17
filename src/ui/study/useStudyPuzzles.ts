/**
 * The Study puzzles of the connected accounts (R2): read from the analyses already saved on the
 * device, never searched here. Only the accounts' own games (not Mirror games, not other players'
 * games), only games whose user colour is known, and no move made on low time (spec 3.1). A
 * saved analysis that cannot be read is skipped; the error state is for storage that cannot be read.
 * The puzzles come from the Study index (R4 Task 5, `studyIndex.ts`); the analyses of games it has
 * no entry for are read once and added to it (the first open after the update).
 */
import { useEffect, useMemo, useState } from 'react';
import type { GameRecord } from '@/contract';
import type { StudyPuzzle } from '@/analysis';
import { local, type StudyResult } from '@/data/local';
import { useApp } from '@/ui/app/appStore';
import { indexEntryFor, puzzlesFromIndex, type StudyIndexEntry } from './studyIndex';

export interface StudyPuzzles {
  status: 'loading' | 'error' | 'ready';
  puzzles: StudyPuzzle[];
  results: Record<string, StudyResult>;
  /** How many of the account's games have an analysis of the current rules. */
  analysed: number;
  /** How many have only an analysis of older rules, to update in Game Review. */
  outdated: number;
  /** The games the puzzles come from, by id. */
  games: ReadonlyMap<string, GameRecord>;
  retry(): void;
}

interface Loaded {
  key: string;
  status: 'error' | 'ready';
  puzzles: StudyPuzzle[];
  results: Record<string, StudyResult>;
  analysed: number;
  outdated: number;
}

export function useStudyPuzzles(): StudyPuzzles {
  const loaded = useApp((s) => s.loaded);
  const accounts = useApp((s) => s.accounts);
  const games = useApp((s) => s.games);
  const summaries = useApp((s) => s.summaries);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<Loaded | null>(null);

  // The games with an analysis summary: read again when one is added.
  const analysedGames = useMemo(
    () => games.filter((game) => summaries[game.id] !== undefined),
    [games, summaries],
  );
  const byId = useMemo(() => new Map(games.map((game) => [game.id, game])), [games]);
  const analysedById = useMemo(
    () => new Map(analysedGames.map((game) => [game.id, game])),
    [analysedGames],
  );
  const key = `${attempt}:${analysedGames.map((game) => game.id).join(',')}`;

  useEffect(() => {
    if (!loaded) return;
    let live = true;
    void (async () => {
      try {
        const [index, results] = await Promise.all([
          local.getStudyIndex(),
          local.getStudyResults(),
        ]);
        const fromIndex = puzzlesFromIndex(index, analysedById, accounts);
        let list = fromIndex.list;
        const missing = fromIndex.missing;
        if (missing.length > 0) {
          // Games the index has no entry for: their analyses read once, and kept in the index.
          const built: Record<string, StudyIndexEntry> = {};
          for (const analysis of await local.getAnalyses(missing)) {
            const game = byId.get(analysis.gameId);
            const entry = game ? indexEntryFor(game, analysis, accounts) : null;
            if (entry) built[analysis.gameId] = entry;
          }
          // Not kept on a full device: read again next time.
          await local.addStudyIndexEntries(built).catch(() => {});
          const entries = { ...index.entries, ...built };
          list = puzzlesFromIndex({ entries }, analysedById, accounts).list;
        }
        // A damaged analysis is left out on its own (studyIndex.ts); the rest are shown.
        const { puzzles, analysed, outdated } = list;
        if (live) setState({ key, status: 'ready', puzzles, results, analysed, outdated });
      } catch {
        // The device storage itself cannot be read.
        if (live) {
          setState({ key, status: 'error', puzzles: [], results: {}, analysed: 0, outdated: 0 });
        }
      }
    })();
    return () => {
      live = false;
    };
    // `key` names the games read and the attempt; the rest follows from it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, key]);

  // A list already shown stays while it is read again (a game analysed in the background).
  const current = state && (state.key === key || state.status === 'ready') ? state : null;
  return {
    status: current?.status ?? 'loading',
    puzzles: current?.puzzles ?? [],
    results: current?.results ?? {},
    analysed: current?.analysed ?? 0,
    outdated: current?.outdated ?? 0,
    games: byId,
    retry: () => setAttempt((n) => n + 1),
  };
}
