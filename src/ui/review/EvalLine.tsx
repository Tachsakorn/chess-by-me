import type { PositionEval } from '@/contract';
import { useMessages } from '@/ui/i18n/LanguageContext';
import { evalBar } from './evalBarState';
import styles from './EvalLine.module.css';

interface EvalLineProps {
  /** The evaluation of the position on the board; undefined until it is analysed. */
  position: PositionEval | undefined;
}

/**
 * The evaluation bar across the top of the board (Walnut + Forest, 2026-12-01, drawings FINAL 3
 * and 5): White's share of the bar from the left is White's win chance, the figure written in the
 * white part (in the dark part, in white, when White's part is too small to hold it).
 */
export function EvalLine({ position }: EvalLineProps) {
  const text = useMessages().review;
  const bar = evalBar(position);
  const label =
    bar.ready && bar.text && bar.leader ? text.evalLabel(bar.text, bar.leader) : text.evalPending;
  const inWhite = bar.white >= 0.22;
  return (
    <div
      role="img"
      aria-label={label}
      className={`${styles.bar}${bar.ready ? '' : ` ${styles.pending}`}`}
    >
      <span className={styles.white} style={{ width: `${bar.white * 100}%` }}>
        {bar.ready && inWhite && (
          <span aria-hidden="true" className={`${styles.figure} tabular`}>
            {bar.text}
          </span>
        )}
      </span>
      {bar.ready && !inWhite && (
        <span aria-hidden="true" className={`${styles.figure} ${styles.onDark} tabular`}>
          {bar.text}
        </span>
      )}
    </div>
  );
}
