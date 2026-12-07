/**
 * What the Home graph draws for a turning point (direction C, 2026-12-05). The shape carries the
 * meaning as well as the colour (Apple HIG, Charts: never colour alone): an error that cost a lot
 * (mistake, miss, blunder) is a diamond, every other move a circle.
 */
import type { MoveCategory } from '@/contract';

export type MarkShape = 'diamond' | 'circle';

export function markShape(category: MoveCategory): MarkShape {
  return category === 'mistake' || category === 'miss' || category === 'blunder'
    ? 'diamond'
    : 'circle';
}

/** The four corners of a diamond of half-width `r` around (x, y), for an SVG polygon. */
export function diamondPoints(x: number, y: number, r: number): string {
  return `${x},${y - r} ${x + r},${y} ${x},${y + r} ${x - r},${y}`;
}

/**
 * The colours of a turning-point chip: the category's word shade on its 8% tint, both from
 * tokens.css (contrast.test.ts checks every pair). Miss has no shades of its own: it is drawn as
 * Mistake; Blunder's word is its icon colour.
 */
export function chipColors(category: MoveCategory): { text: string; ground: string; mark: string } {
  const tone = category === 'miss' ? 'mistake' : category;
  // Every word in its -text shade (Blunder's own since 2026-12-05, lighter in dark mode).
  const text = `var(--q-${tone}-text, var(--q-${tone}))`;
  return { text, ground: `var(--q-${tone}-tint)`, mark: `var(--q-${tone})` };
}
