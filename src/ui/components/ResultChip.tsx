import type { Outcome } from '@/ui/model/games';
import { useMessages } from '@/ui/i18n/LanguageContext';
import styles from './ResultChip.module.css';

/**
 * The result of a game from the user's side (v6): a 34px chip, W / L / D in the result's colours.
 * Unknown (a game whose side is not the user's): the neutral chip with a dash. The letter is
 * hidden from screen readers; the word is read instead, before the rest of the row.
 */
export function ResultChip({
  outcome,
  spoken = true,
}: {
  outcome: Outcome | null;
  /** False when the row reads the result itself, first, and shows the chip at its end. */
  spoken?: boolean;
}) {
  const text = useMessages();
  return (
    <>
      <span aria-hidden="true" className={`${styles.chip} ${styles[outcome ?? 'draw']}`}>
        {outcome ? text.game.outcomeLetter[outcome] : text.game.noValue}
      </span>
      {spoken && outcome && <span className="visually-hidden">{text.game.outcome[outcome]}, </span>}
    </>
  );
}
