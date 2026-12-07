import { useEffect, useRef } from 'react';

interface CountFigureProps {
  /** The figure as the screen formats it ("94.1", "1915", or the dash when there is none). */
  text: string;
  /** Where the count starts: 0 for an accuracy, the rating before its change for a rating. */
  from?: number;
}

/** How long a figure takes to reach its value, in milliseconds. */
const DURATION = 900;

/** Ease out, cubic: quick at first, settling on the value. */
const easeOut = (t: number) => 1 - (1 - t) ** 3;

/**
 * A figure that counts to its value as it comes into view, so the number that matters is the one
 * thing on Home that moves (2026-12-06: our own few lines, in place of React Bits' CountUp and the
 * motion package). A dash or any other text stays as it is. With reduced motion the value shows at
 * once. The decimals follow the text, so "94.1" counts in tenths and a rating in whole points.
 * The figure is not a live region, so a screen reader reads whatever it holds when it gets there.
 */
export function CountFigure({ text, from = 0 }: CountFigureProps) {
  const value = Number(text);
  const counts = text.trim() !== '' && Number.isFinite(value);
  const decimals = text.includes('.') ? (text.split('.')[1]?.length ?? 0) : 0;
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const node = ref.current;
    if (!counts || !node) return undefined;
    const show = (n: number) => {
      node.textContent = n.toFixed(decimals);
    };
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || from === value) {
      show(value);
      return undefined;
    }
    show(from);
    let frame = 0;
    let start = 0;
    const step = (now: number) => {
      start ||= now;
      const t = Math.min(1, (now - start) / DURATION);
      show(from + (value - from) * easeOut(t));
      if (t < 1) frame = requestAnimationFrame(step);
    };
    // Counts once the figure is on screen; a figure below the fold waits until it is scrolled to.
    const seen = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      seen.disconnect();
      frame = requestAnimationFrame(step);
    });
    seen.observe(node);
    return () => {
      seen.disconnect();
      cancelAnimationFrame(frame);
      show(value);
    };
  }, [counts, value, from, decimals]);

  if (!counts) return <>{text}</>;
  return (
    // Keyed on the figure: the count writes the text itself, so a new figure gets a fresh span
    // rather than React updating a text node the count has replaced.
    <span key={`${from}:${text}`} ref={ref} style={{ fontVariantNumeric: 'tabular-nums' }}>
      {text}
    </span>
  );
}
