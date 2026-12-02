/**
 * The move strip of the review on a phone (Walnut + Forest, 2026-12-01): sliding it changes the
 * move on the board, as on chess.com. The move whose middle is nearest the middle of the strip is
 * the one shown; the strip centres the move on the board when it changes by other means.
 */
export interface StripItem {
  ply: number;
  /** Left edge in the strip's scrolled content, in px. */
  start: number;
  width: number;
}

/** The ply of the move nearest the middle of a strip scrolled to `scrollLeft`; null if empty. */
export function plyAtCentre(
  items: readonly StripItem[],
  scrollLeft: number,
  viewWidth: number,
): number | null {
  const centre = scrollLeft + viewWidth / 2;
  let best: StripItem | null = null;
  let bestDistance = Infinity;
  for (const item of items) {
    const distance = Math.abs(item.start + item.width / 2 - centre);
    if (distance < bestDistance) {
      best = item;
      bestDistance = distance;
    }
  }
  return best?.ply ?? null;
}

/** The scroll that puts `item` in the middle of a strip `viewWidth` wide. */
export function centredScroll(item: StripItem, viewWidth: number): number {
  return item.start + item.width / 2 - viewWidth / 2;
}
