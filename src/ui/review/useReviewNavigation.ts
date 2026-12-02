import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, type Dispatch } from 'react';
import type { GameRecord } from '@/contract';
import { soundFor } from '@/ui/sound/moveSound';
import { playMoveSound } from '@/ui/sound/player';
import type { ReviewNavigation } from './model';
import { dialogOpen, shortcutFor, typingInto } from '@/ui/app/shortcuts';
import { reviewNavigate, type ReviewAction, type ReviewPosition } from './tryLine';

/** Where the reader is: in the game, or in a line of their own that left it. */
export function useReviewPosition(game: GameRecord, initial: Partial<ReviewNavigation> = {}) {
  return useReducer(
    (current: ReviewPosition, action: ReviewAction) => reviewNavigate(current, action, game),
    { ply: initial.ply ?? 0, flipped: initial.flipped ?? false, line: null },
    (start) => reviewNavigate(start, { goTo: start.ply }, game),
  );
}

/** The engine's best reply to the position on the board (`on`, its FEN), when it is known. */
export type BestReply = { uci: string; on: string } | null;

/**
 * What the step bar and the keyboard do, with the keyboard shortcuts of the whole screen
 * (src/ui/app/shortcuts.ts, U7): arrows, j/k, n/p, Home, End, F to flip the board, Escape to leave
 * a line (owner, 2026-11-16), ? for the list of them (`onHelp`).
 *
 * "Next" at the end of a line plays the engine's best reply; it does nothing while that is not
 * known.
 *
 * Every action goes through here, moves made on the board too, so each one makes its sound
 * (src/ui/sound/moveSound.ts). `repeat`: the action repeats by itself (a held step button or
 * arrow key), which stays silent.
 */
export function useReviewActions(
  game: GameRecord,
  state: ReviewPosition,
  dispatch: Dispatch<ReviewAction>,
  bestReply: BestReply,
  onHelp: () => void = () => {},
) {
  const latest = useRef({ game, state, bestReply, onHelp });
  useEffect(() => {
    latest.current = { game, state, bestReply, onHelp };
  });

  const go = useCallback(
    (wanted: ReviewAction, repeat = false) => {
      const { line } = latest.current.state;
      let action = wanted;
      // In Best's line Next goes on in the game (tryLine.ts), not to the engine's reply.
      if (action === 'next' && line && !line.best && line.at >= line.moves.length) {
        const reply = latest.current.bestReply;
        if (!reply) return;
        action = { play: reply.uci, on: reply.on };
      }
      const before = latest.current.state;
      const after = reviewNavigate(before, action, latest.current.game);
      const sound = soundFor(latest.current.game, before, after, action, repeat);
      // Known at once, so a quick second step starts from where the first one went.
      latest.current = { ...latest.current, state: after };
      dispatch(action);
      if (sound) playMoveSound(sound);
    },
    [dispatch],
  );

  // Listening from the moment the screen is drawn, not just after it: a key pressed as soon as the
  // review shows (back from Settings) must step it.
  useLayoutEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || typingInto(event.target)) return;
      if (dialogOpen()) return;
      const action = shortcutFor(event.key);
      if (!action) return;
      // Escape is the screen's only while a line is on the board.
      if (action === 'exit' && !latest.current.state.line) return;
      event.preventDefault();
      if (action === 'help') latest.current.onHelp();
      else go(action, event.repeat);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [go]);

  return go;
}
