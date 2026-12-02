import type { Color, PositionEval } from '@/contract';
import { useMessages } from '@/ui/i18n/LanguageContext';
import { evalBar } from './evalBarState';
import styles from './EvalBar.module.css';

interface EvalBarProps {
  /** The evaluation of the position on the board; undefined until it is analysed. */
  position: PositionEval | undefined;
  /** The side at the bottom of the board: White's part of the bar is on White's side. */
  bottom: Color;
}

/**
 * The evaluation bar to the left of the board (owner, 2026-11-15): 10px, flush with it (UI v5).
 * No figure: the Move panel shows the evaluation, and the label says it.
 */
export function EvalBar({ position, bottom }: EvalBarProps) {
  const text = useMessages().review;
  const bar = evalBar(position);
  const label =
    bar.ready && bar.text && bar.leader ? text.evalLabel(bar.text, bar.leader) : text.evalPending;
  const whiteEnd = bottom === 'white' ? 'bottom' : 'top';

  return (
    <div
      role="img"
      aria-label={label}
      className={`${styles.bar} ${bar.ready ? '' : styles.pending}`}
      data-white={whiteEnd}
    >
      <span className={styles.white} style={{ height: `${bar.white * 100}%` }} />
      <span className={styles.middle} />
    </div>
  );
}
