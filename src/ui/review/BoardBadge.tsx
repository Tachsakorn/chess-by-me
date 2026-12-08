import { useLayoutEffect, useRef, type CSSProperties } from 'react';
import type { Color, MoveCategory } from '@/contract';
import { getMessages } from '@/i18n';
import { badgeFor, badgeSpot, calloutPlace } from './badge';
import { MARK_BASELINE, MARK_EM, MARK_GLYPHS } from './markGlyphs';
import styles from './ReviewBoard.module.css';

// The timing the owner approved (2026-11-15, third version), in milliseconds.
/** Every category but Brilliant: the badge pops up, nothing else. */
const POP = 160;
/** Brilliant: the callout first, alone; the badge pops up only as the callout fades. */
const CALLOUT_IN = 160;
const CALLOUT_HOLD = 1100;
const CALLOUT_OUT = 1250;
const EASE_POP = 'cubic-bezier(.34,1.56,.64,1)';
const EASE_SOFT = 'cubic-bezier(.2,.8,.2,1)';

interface BoardBadgeProps {
  category: MoveCategory;
  /** Where the move landed ("e4"). */
  square: string;
  bottom: Color;
  /** Play the animation: only on a single step forward, never with reduced motion. */
  animate: boolean;
}

/**
 * The quality badge in the top right corner of the square a move landed on (owner, 2026-11-15).
 * On a step forward it pops up; a Brilliant move first raises a white callout with its name, and
 * its badge pops up only as the callout fades. Mounted again for every move, so a new move cuts the animation off at once.
 */
export function BoardBadge({ category, square, bottom, animate }: BoardBadgeProps) {
  const badgeRef = useRef<HTMLSpanElement>(null);
  const calloutRef = useRef<HTMLSpanElement>(null);
  const badge = badgeFor(category);
  const spot = badgeSpot(square, bottom);
  const play =
    animate && badge !== null && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  useLayoutEffect(() => {
    const circle = badgeRef.current;
    if (!play || !circle) return;
    const callout = calloutRef.current;
    const board = callout?.parentElement;
    const pop = [{ scale: 0 }, { scale: 1.3, offset: 0.6 }, { scale: 1 }];
    const animations: Animation[] = [];
    if (!callout || !board) {
      animations.push(circle.animate(pop, { duration: POP, easing: EASE_POP }));
    } else {
      const { left, top } = calloutPlace(
        spot,
        { width: callout.offsetWidth, height: callout.offsetHeight },
        board.clientWidth,
      );
      callout.style.left = `${left}px`;
      callout.style.top = `${top}px`;
      // The callout rises at once, holds, then shrinks and fades; as it fades, the small badge
      // pops up in the corner of the square, so the two are never seen on top of each other.
      const at = (ms: number) => ms / CALLOUT_OUT;
      animations.push(
        callout.animate(
          [
            { scale: 0.55, opacity: 0, easing: EASE_SOFT },
            { scale: 1.06, opacity: 1, offset: at(CALLOUT_IN * 0.6), easing: EASE_SOFT },
            { scale: 1, opacity: 1, offset: at(CALLOUT_IN) },
            { scale: 1, opacity: 1, offset: at(CALLOUT_HOLD), easing: EASE_SOFT },
            { scale: 0.9, opacity: 0 },
          ],
          { duration: CALLOUT_OUT },
        ),
        circle.animate(pop, {
          delay: CALLOUT_HOLD,
          duration: CALLOUT_OUT - CALLOUT_HOLD,
          easing: EASE_POP,
          fill: 'backwards',
        }),
      );
    }
    return () => {
      for (const animation of animations) animation.cancel();
    };
    // Mounted once per move: the move, the board's side and `animate` never change in its life.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!badge) return null;
  const name = getMessages().category[category];

  return (
    <>
      <span
        ref={badgeRef}
        className={`${styles.badge} ${styles[`tone-${badge.tone}`] ?? ''}`}
        style={{ '--col': spot.column, '--row': spot.row } as CSSProperties}
      >
        <BadgeMark mark={badge.mark} iconClassName={styles.icon} />
      </span>
      {play && badge.callout && (
        <span ref={calloutRef} className={styles.callout}>
          <span className={styles.calloutMark}>
            <BadgeMark mark={badge.mark} />
          </span>
          <span className={styles.calloutName}>{name}</span>
        </span>
      )}
    </>
  );
}

/** Best's five-pointed star and the tick of Excellent and Good: our own drawings (owner,
 *  2026-11-15), not Chess.com's icons. */
const STAR_PATH =
  'M12 4.2l2.35 4.9 5.35.7-3.9 3.7.98 5.3L12 16.2l-4.78 2.6.98-5.3-3.9-3.7 5.35-.7z';
const CHECK_PATH = 'M5.5 12.5l4.2 4.2 8.8-9';
/** Book's open book and Brilliant's four-pointed sparkle, in a 100 box (owner, 2026-12-01). */
const BOOK_PATH =
  'M50 32 C41 26 29 25 21 28 V69 C29 66 41 67 50 73 C59 67 71 66 79 69 V28 C71 25 59 26 50 32 Z';
const SPARKLE_PATH = 'M50 20 Q55 45 80 50 Q55 55 50 80 Q45 55 20 50 Q45 45 50 20 Z';

/**
 * What a quality badge shows: its mark, or an icon. Also used by the move lists, the label dots
 * and Study. Book and Brilliant are drawn for the whole circle (the figure spans 20 to 80 of 100),
 * so they fill the badge (`.badge-drawing`); the star and the tick keep `iconClassName`. The
 * written marks (??, ?, ?!, !, ×) are Inter ExtraBold's outlines (markGlyphs.ts), one em high in
 * the badge's own font size, where the text sat on 1.4.1 (owner, 2026-12-08).
 */
export function BadgeMark({ mark, iconClassName }: { mark: string; iconClassName?: string }) {
  if (mark === 'book') {
    return (
      <svg
        viewBox="0 0 100 100"
        className="badge-drawing"
        fill="none"
        stroke="currentColor"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <path d={BOOK_PATH} strokeWidth={7} />
        <line x1="50" y1="33" x2="50" y2="72" strokeWidth={6} />
      </svg>
    );
  }
  if (mark === 'sparkle') {
    return (
      <svg
        viewBox="0 0 100 100"
        className="badge-drawing"
        fill="currentColor"
        stroke="currentColor"
      >
        <path d={SPARKLE_PATH} strokeWidth={7} strokeLinejoin="round" />
      </svg>
    );
  }
  const icon = (d: string, look: { fill: string; strokeWidth: number }) => (
    <svg
      viewBox="0 0 24 24"
      className={iconClassName}
      fill={look.fill}
      stroke="currentColor"
      strokeWidth={look.strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={d} />
    </svg>
  );
  if (mark === 'star') return icon(STAR_PATH, { fill: 'currentColor', strokeWidth: 1.6 });
  if (mark === 'check') return icon(CHECK_PATH, { fill: 'none', strokeWidth: 3 });
  const glyph = MARK_GLYPHS[mark];
  if (!glyph) return null;
  return (
    <svg
      viewBox={`0 ${-MARK_BASELINE} ${glyph.advance} ${MARK_EM}`}
      width={`${glyph.advance / MARK_EM}em`}
      height="1em"
      className="badge-glyph"
      data-mark={mark}
      fill="currentColor"
    >
      <path d={glyph.d} />
    </svg>
  );
}
