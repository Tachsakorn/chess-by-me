import { useEffect, useRef, type RefObject } from 'react';

/**
 * A panel whose content changes in place (a tab chosen, a filter, a line tried) eases the new
 * content in: a short fade with a 4px rise, only the fade with reduced motion (2026-12-06). Not on
 * first show: the screen's own arrival covers that. The element itself stays (no remount), so its
 * scroll and focus are kept.
 */
export function useSwapMotion<T extends HTMLElement>(
  key: unknown,
  /** The element's ref when the screen already keeps one. */
  given?: RefObject<T | null>,
): RefObject<T | null> {
  const own = useRef<T>(null);
  const ref = given ?? own;
  const last = useRef(key);

  useEffect(() => {
    if (Object.is(last.current, key)) return;
    last.current = key;
    const element = ref.current;
    if (!element?.animate) return;
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const duration = Number.parseFloat(
      getComputedStyle(element).getPropertyValue('--motion-swap') || '200',
    );
    element.animate(
      still
        ? [{ opacity: 0 }, { opacity: 1 }]
        : [
            { opacity: 0, transform: 'translateY(4px)' },
            { opacity: 1, transform: 'none' },
          ],
      { duration, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
    );
  }, [key, ref]);

  return ref;
}
