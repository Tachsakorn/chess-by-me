import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import type { GameRecord } from '@/contract';
import { Icon } from '@/ui/components/Icon';
import { useMessages } from '@/ui/i18n/LanguageContext';
import type { AnalysisState } from './analysisState';
import { bookRange, listBadge } from './badge';
import { ListBadge } from './ReviewPanels';
import { HoldButton } from '@/ui/components/HoldButton';
import { centredScroll, plyAtCentre, type StripItem } from './stripCentre';
import styles from './MoveStrip.module.css';

interface MoveStripProps {
  game: GameRecord;
  /** The review's analysis, for the badge of the move on the board; null where there is none. */
  state: AnalysisState | null;
  /** The move on the board (0: the start, -1: none of the game's, as in a line of one's own). */
  ply: number;
  onGoTo(ply: number): void;
  /** The arrows at both ends; left out where the screen has no stepping (Mirror play). */
  steps?: {
    previous: boolean;
    next: boolean;
    onPrevious(repeat: boolean): void;
    onNext(repeat: boolean): void;
  };
}

/**
 * The moves in one line (Walnut + Forest, 2026-12-01, drawing FINAL 3): the move on the board in a
 * neutral chip, underlined, with its quality badge, kept in the middle. Sliding the strip changes
 * the move on the board as it goes, as on chess.com: the move nearest the middle is the one shown,
 * through the same `onGoTo` as a tap. Holding an arrow keeps stepping, as the stepper did.
 *
 * Only a scroll that follows the reader's own slide (finger, pressed pointer) or wheel picks a move. A
 * change from elsewhere (Next, an arrow, a tap, a key) centres its move by a scroll of the strip's
 * own, which picks nothing; a move picked by sliding is not centred again under the finger.
 */
export function MoveStrip({ game, state, ply, onGoTo, steps }: MoveStripProps) {
  const text = useMessages();
  const scroller = useRef<HTMLOListElement>(null);
  /** The move on the board, as the scroll handler sees it. */
  const shown = useRef(ply);
  /** The move the reader slid to: not centred again when it arrives as `ply`. */
  const slidTo = useRef<number | null>(null);
  /** A scroll the strip makes itself: its scroll events pick nothing. */
  const ownScroll = useRef(false);
  /**
   * Until when a scroll is the reader's: from a finger or a pressed pointer moving on the strip, or
   * a wheel, kept going while it scrolls (a fling goes on after the finger is up). A tap is not a
   * slide; any other scroll (the browser snapping again after a move's chip changed width, say)
   * picks nothing.
   */
  const readerUntil = useRef(0);
  const reader = () => {
    readerUntil.current = performance.now() + 600;
  };
  const frame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  const book = useMemo(
    () => (state ? bookRange(state.reviews.map((review) => review?.category)) : null),
    [state],
  );

  // The move on the board in the middle of the line (no scrolling of the page itself). In a line
  // of the reader's own (ply -1) the strip stays where it is.
  useLayoutEffect(() => {
    shown.current = ply;
    const list = scroller.current;
    if (!list) return;
    if (slidTo.current === ply) {
      slidTo.current = null;
      return;
    }
    slidTo.current = null;
    if (ply < 0) return;
    const current = list.querySelector<HTMLElement>('[aria-current="true"]');
    const left = current
      ? centredScroll(
          { ply, start: current.offsetLeft, width: current.offsetWidth },
          list.clientWidth,
        )
      : 0;
    if (Math.abs(list.scrollLeft - left) < 1) return;
    ownScroll.current = true;
    list.scrollLeft = left;
    // Its scroll event comes before the next frame; from the one after, scrolls are the reader's.
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        ownScroll.current = false;
      }),
    );
  }, [ply, game.moves.length]);

  /** Sliding: once a frame at most, the move nearest the middle goes on the board. */
  const onScroll = () => {
    if (ownScroll.current || performance.now() > readerUntil.current) return;
    reader();
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      const list = scroller.current;
      if (!list || ownScroll.current) return;
      const items: StripItem[] = [...list.querySelectorAll<HTMLElement>('[data-ply]')].map(
        (element) => ({
          ply: Number(element.dataset.ply),
          start: element.offsetLeft,
          width: element.offsetWidth,
        }),
      );
      const at = plyAtCentre(items, list.scrollLeft, list.clientWidth);
      if (at === null || at === shown.current) return;
      shown.current = at;
      slidTo.current = at;
      onGoTo(at);
    });
  };

  return (
    <div className={styles.strip}>
      {steps && (
        <HoldButton
          label={text.review.stepper.previous}
          disabled={!steps.previous}
          className={styles.arrow!}
          onStep={steps.onPrevious}
        >
          <Icon name="back" size={22} stroke={2.6} />
        </HoldButton>
      )}
      <ol
        ref={scroller}
        aria-label={text.review.stripLabel}
        className={`${styles.moves} tabular`}
        onScroll={onScroll}
        onTouchMove={reader}
        onPointerMove={(event) => {
          if (event.buttons !== 0) reader();
        }}
        onWheel={reader}
      >
        {game.moves.length === 0 && <li className={`${styles.none} c-3`}>{text.review.noMoves}</li>}
        {game.moves.map((move, i) => {
          const at = i + 1;
          const on = at === ply;
          const category = state?.reviews[i]?.category;
          const badge = on && category ? listBadge(category, at, book) : null;
          return (
            <li key={at} className={styles.item}>
              {move.color === 'white' && (
                <span aria-hidden="true" className={`${styles.number} c-3`}>
                  {move.moveNumber}.
                </span>
              )}
              <button
                type="button"
                aria-current={on ? 'true' : undefined}
                data-ply={at}
                aria-label={text.review.stripMove(move.moveNumber, move.color, move.san)}
                className={`${styles.move}${on ? ` ${styles.on}` : ''}`}
                onClick={() => onGoTo(at)}
              >
                <span className={styles.chip}>
                  {badge && <ListBadge badge={badge} />}
                  {move.san}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      {steps && (
        <HoldButton
          label={text.review.stepper.next}
          disabled={!steps.next}
          className={styles.arrow!}
          onStep={steps.onNext}
        >
          <Icon name="chevron" size={22} stroke={2.6} />
        </HoldButton>
      )}
    </div>
  );
}
