import { useEffect, useRef, useState } from 'react';
import type { MoveCategory } from '@/contract';
import { DEFAULT_PALETTE } from '@/ui/board/board';
import { useMessages } from '@/ui/i18n/LanguageContext';
import { ReviewBoard } from '@/ui/review/ReviewBoard';
import opera from './operaGame.json';
import styles from './WelcomeScreen.module.css';

/**
 * The marks on the moving board: one at a time, on the square the move just played landed on, for
 * every move, the opening's Book moves included, as the review board shows them; the badges are
 * all the board shows, no card (owner, 2026-12-20). Every mark is the one the app's own analysis
 * gave the move (operaGame.json, written by scripts/make-opera-game.script.ts);
 * nothing here is made up and no engine runs on this page. The badge is the review board's own
 * (ReviewBoard): same drawing, colours, size and corner, decorative (aria-hidden), and with
 * reduced motion it shows without its entrance.
 */
const MOVES = opera.moves as { san: string; uci: string; fen: string; category: MoveCategory }[];
const LAST = MOVES.length;

/** One move about every 1.2 s; a Brilliant move keeps its name strip up to the end (1.25 s). */
const STEP_MS = 1200;
const BRILLIANT_MS = 1900;
/** The final position (17. Rd8#) holds with its badge (owner, 2026-12-19), then the game starts
 *  again. */
const HOLD_MS = 8000;
/** Back to the start (owner, 2026-12-20): the board fades out, the pieces go home while it is
 *  unseen (they would slide across the board otherwise), then it fades in. FADE_MS matches
 *  --motion-enter, the fade in WelcomeScreen.module.css; SWAP_MS covers chessground's 150ms slide. */
const FADE_MS = 420;
const SWAP_MS = 200;

/** The return to the start: fading out, then the pieces home while the board is unseen. */
type Reset = 'out' | 'swap' | null;

const noMove = () => {};

function prefersStill(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * The landing page's board (owner, 2026-12-19): the app's own board alone (ReviewBoard, view-only,
 * so the pieces slide) plays Morphy's Opera Game, each move's badge on its square, and fades back to
 * the start. It waits while it is off-screen and while the tab is hidden; it has no
 * pause button (owner, 2026-12-19, an approved exception to WCAG 2.2.2). With reduced motion
 * nothing moves: the final position, with its badge. Moves are not read out; the board is named
 * once, with the game, who played and where.
 */
export function OperaBoard() {
  const text = useMessages().welcome;
  const [still] = useState(prefersStill);
  const [ply, setPly] = useState(still ? LAST : 0);
  const [reset, setReset] = useState<Reset>(null);
  const [inView, setInView] = useState(true);
  const [tabShown, setTabShown] = useState(() => document.visibilityState !== 'hidden');
  const box = useRef<HTMLDivElement>(null);
  const running = !still && inView && tabShown;

  useEffect(() => {
    const onVisibility = () => setTabShown(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useEffect(() => {
    if (!box.current) return;
    const observer = new IntersectionObserver(([entry]) =>
      setInView(entry?.isIntersecting ?? true),
    );
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!running) return;
    const shown = MOVES[ply - 1];
    let wait: number;
    let next: () => void;
    if (reset === 'out') {
      wait = FADE_MS;
      next = () => {
        setPly(0);
        setReset('swap');
      };
    } else if (reset === 'swap') {
      wait = SWAP_MS;
      next = () => setReset(null);
    } else if (ply === LAST) {
      wait = HOLD_MS;
      next = () => setReset('out');
    } else {
      wait = shown?.category === 'brilliant' ? BRILLIANT_MS : STEP_MS;
      next = () => setPly(ply + 1);
    }
    const timer = window.setTimeout(next, wait);
    return () => window.clearTimeout(timer);
  }, [running, ply, reset]);

  const move = MOVES[ply - 1];
  const category = move?.category ?? null;

  return (
    <figure className={styles.figure}>
      <div
        ref={box}
        className={styles.boardBox}
        data-ply={ply}
        data-running={running ? '' : undefined}
        data-fading={reset ? '' : undefined}
      >
        {/* The board's name says the game, who played and where; its moves are not read out. */}
        <ReviewBoard
          fen={move?.fen ?? opera.start}
          lastMove={move?.uci ?? null}
          orientation="white"
          palette={DEFAULT_PALETTE}
          label={text.boardLabel}
          ply={ply}
          category={category}
          stepped={!still}
          movable={null}
          onMove={noMove}
          checking={false}
        />
      </div>
    </figure>
  );
}
