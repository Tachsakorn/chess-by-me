/**
 * The Mirror bot during a game (1.4): starts the engine with the screen, and on the bot's turn
 * picks a move (src/analysis/mirror/picker.ts), waits the time the user would have taken, then
 * plays it, or resigns where the user usually does. Leaving the screen closes the engine.
 */
import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { createMirrorEngine } from '@/analysis';
import type { UciEngine } from '@/analysis/engine';
import type { Behaviour } from '@/analysis/mirror/behaviour';
import { phaseOf } from '@/analysis/mirror/phase';
import {
  BULLET_NODES,
  MULTI_PV,
  NODES,
  pickMove,
  winOf,
  type BotModel,
  type Pick as BotPick,
  type PickerEngine,
} from '@/analysis/mirror/picker';
import type { TcBucket } from '@/analysis/mirror/timeBucket';
import { resignsAt, thinkMs } from './botHabits';
import {
  fenOf,
  playMove,
  remaining,
  resign,
  turnOf,
  type BotMoveInfo,
  type MirrorGame,
} from './game';

/** The bot never resigns before this many plies (est.): an early collapse is played out. */
const MIN_RESIGN_PLY = 20;
/** The bot's first move, before any clock runs, comes quickly (est.). */
const FIRST_MOVE_MAX_MS = 1500;

export type EngineStatus = 'loading' | 'ready' | 'failed';

/** The pick without the move itself, kept on the played move. */
function botInfo(pick: BotPick): BotMoveInfo {
  const { source, loss, phase, clock, book, blunderChance, owed } = pick;
  return { source, loss, phase, clock, book, blunderChance, owed };
}

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(new Error('aborted'));
    const timer = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(new Error('aborted'));
    });
  });
}

export function useMirrorBot(input: {
  game: MirrorGame;
  setGame: Dispatch<SetStateAction<MirrorGame>>;
  model: BotModel;
  behaviour: Pick<Behaviour, 'moveTime' | 'resignBelow'>;
  bucket: TcBucket;
}): { engine: EngineStatus; thinking: boolean; lastWin: number | null } {
  const { game, setGame, model, behaviour, bucket } = input;
  const [engine, setEngine] = useState<EngineStatus>('loading');
  const uci = useRef<UciEngine | null>(null);
  const [thinking, setThinking] = useState(false);
  /** The bot's own win% in the last position it searched (for a draw offer). */
  const [lastWin, setLastWin] = useState<number | null>(null);

  useEffect(() => {
    let live = true;
    createMirrorEngine(MULTI_PV).then(
      (made) => {
        if (!live) return made.close();
        uci.current = made;
        setEngine('ready');
      },
      () => {
        if (live) setEngine('failed');
      },
    );
    return () => {
      live = false;
      uci.current?.close();
      uci.current = null;
    };
  }, []);

  const bot = game.userColor === 'white' ? 'black' : 'white';
  const botToMove = !game.result && turnOf(game) === bot;

  useEffect(() => {
    const made = uci.current;
    if (engine !== 'ready' || !made || !botToMove) return;
    const controller = new AbortController();
    const startedAt = Date.now();
    const at = game;
    let best: number | null = null;
    const searcher: PickerEngine = {
      async evaluate(fen, depth, signal, options) {
        const result = await made.evaluate(fen, depth, signal, options);
        if (best === null && result.lines[0]) best = winOf(result.lines[0].score);
        return result;
      },
    };
    setThinking(true);
    (async () => {
      const fen = fenOf(at);
      const clockMs = remaining(at, bot, startedAt);
      const pick = await pickMove({
        fen,
        ply: at.moves.length,
        clockSeconds: clockMs / 1000,
        lastMove: at.moves.at(-1)?.uci ?? null,
        ownLastMove: at.moves.at(-2)?.uci ?? null,
        // Blunders owed by the bot's earlier moves in this game (a take-back takes them back too).
        owed: at.moves.findLast((m) => m.bot !== null)?.bot?.owed ?? 0,
        model,
        engine: searcher,
        random: Math.random,
        nodes: bucket === 'bullet' || bucket === 'ultraBullet' ? BULLET_NODES : NODES,
        signal: controller.signal,
      });
      setLastWin(best);
      if (best !== null && at.moves.length >= MIN_RESIGN_PLY && resignsAt(best, behaviour)) {
        setGame((current) => (current === at ? resign(current, bot, Date.now()) : current));
        return;
      }
      let think = thinkMs({
        moveTime: behaviour.moveTime,
        phase: phaseOf(fen, at.moves.length),
        clockMs,
        random: Math.random,
      });
      if (at.moves.length < 2) think = Math.min(think, FIRST_MOVE_MAX_MS);
      const left = think - (Date.now() - startedAt);
      if (left > 0) await wait(left, controller.signal);
      setGame((current) =>
        current === at ? playMove(current, pick.uci, Date.now(), botInfo(pick)) : current,
      );
    })()
      .catch(() => {
        // Aborted by a take-back, the end of the game or leaving: nothing to do. A real engine
        // failure shows as the engine being unusable.
        if (!controller.signal.aborted) setEngine('failed');
      })
      .finally(() => {
        if (!controller.signal.aborted) setThinking(false);
      });
    return () => {
      controller.abort();
      setThinking(false);
    };
    // The search starts again only when the game changes (a move, a take-back, the end).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine, game]);

  return { engine, thinking: thinking && botToMove, lastWin };
}
