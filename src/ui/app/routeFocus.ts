import { useLayoutEffect, useRef, type RefObject } from 'react';
import { NavigationType, useLocation, useNavigationType } from 'react-router';

/** Focus on the main heading of `root`: read out by a screen reader, and Tab goes on from there. */
export function focusHeading(root: ParentNode): void {
  const heading = root.querySelector('h1');
  if (!heading) return;
  // Reachable by script only: a heading is no stop of its own on the way through with Tab.
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
}

/**
 * Going to another screen moves focus to its main heading (accessibility round 1). Without this
 * focus stays on the menu, or is lost with the control that was pressed. `screens` holds the
 * screens, not the menu beside them.
 *
 * - A screen that is still loading has no heading yet: it gets focus when it is drawn, and again
 *   if the loading header is replaced, until the reader does something.
 * - A screen that puts focus on its own field (Board, opened to paste a PGN) keeps it there.
 * - The first screen is left alone, also when the app moves on from it by itself (/ to /welcome).
 * - Only the path counts: the moves in the analysis board's address change nothing.
 */
export function useRouteFocus(screens: RefObject<HTMLElement | null>): void {
  const { pathname } = useLocation();
  const type = useNavigationType();
  const shown = useRef(pathname);

  // With the drawing of the screen, not after it: a key pressed at once finds focus in place.
  useLayoutEffect(() => {
    if (shown.current === pathname) return;
    shown.current = pathname;
    const root = screens.current;
    // data-input (inputMode.ts) is not there before the first key or press.
    const untouched = document.documentElement.dataset.input === undefined;
    if (!root || (untouched && type === NavigationType.Replace)) return;

    const settle = () => {
      if (root.contains(document.activeElement) || document.querySelector('dialog[open]')) return;
      focusHeading(root);
    };
    const observer = new MutationObserver(settle);
    const stop = () => {
      observer.disconnect();
      document.removeEventListener('pointerdown', stop, true);
      document.removeEventListener('keydown', stop, true);
      document.removeEventListener('focusin', onFocus);
    };
    const onFocus = (event: FocusEvent) => {
      if (!(event.target instanceof HTMLHeadingElement)) stop();
    };
    observer.observe(root, { childList: true, subtree: true });
    document.addEventListener('pointerdown', stop, true);
    document.addEventListener('keydown', stop, true);
    document.addEventListener('focusin', onFocus);
    settle();
    return stop;
  }, [pathname, type, screens]);
}
