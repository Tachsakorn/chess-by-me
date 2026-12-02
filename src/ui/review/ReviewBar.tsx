import { Icon } from '@/ui/components/Icon';
import { useMessages } from '@/ui/i18n/LanguageContext';
import { BadgeMark } from './BoardBadge';
import { HoldButton } from './Stepper';
import styles from './ReviewBar.module.css';

interface ReviewBarProps {
  /** The engine's best move is drawn on the board (Show, again to hide it). */
  showing: boolean;
  /** There is a best move to show or play for the position on the board. */
  canShow: boolean;
  /** The best move can be played on the board (the game is analysed). */
  canPlay: boolean;
  canNext: boolean;
  /** Best's move is on the board: the green button is Resume, back to the game move. */
  resume: boolean;
  onShow(): void;
  onBest(): void;
  onFlip(): void;
  onNext(repeat: boolean): void;
  onResume(): void;
}

/**
 * The foot of the review on a phone (Walnut + Forest, 2026-12-01, drawing FINAL 3): Show (the
 * engine's best move as an arrow, a tap again hides it), Best (the engine's best move in place of
 * the game move on the board; greyed while it is shown and when the game move was the best), Flip,
 * and the green Next, held to keep stepping, which is Resume while Best's move is shown.
 */
export function ReviewBar({
  showing,
  canShow,
  canPlay,
  canNext,
  resume,
  onShow,
  onBest,
  onFlip,
  onNext,
  onResume,
}: ReviewBarProps) {
  const text = useMessages().review;
  return (
    <nav aria-label={text.stepper.label} className={styles.bar}>
      <button
        type="button"
        aria-pressed={showing}
        aria-label={text.bar.showLabel}
        disabled={!canShow}
        className={`${styles.action}${showing ? ` ${styles.on}` : ''} pressable`}
        onClick={onShow}
      >
        <span className={styles.icon}>
          <Icon name="hint" size={26} stroke={2.2} />
        </span>
        {text.bar.show}
      </button>
      <button
        type="button"
        aria-label={text.bar.bestLabel}
        disabled={!canPlay}
        className={`${styles.action} pressable`}
        onClick={onBest}
      >
        <span className={styles.icon}>
          <span aria-hidden="true" className={styles.star}>
            <BadgeMark mark="star" iconClassName={styles.starIcon} />
          </span>
        </span>
        {text.bar.best}
      </button>
      <button
        type="button"
        aria-label={text.stepper.flip}
        className={`${styles.action} pressable`}
        onClick={onFlip}
      >
        <span className={styles.icon}>
          <Icon name="flip" size={26} stroke={2.2} />
        </span>
        {text.bar.flip}
      </button>
      {resume ? (
        <button
          type="button"
          aria-label={text.bar.resumeLabel}
          className={`${styles.next} btn-primary`}
          onClick={onResume}
        >
          {text.bar.resume}
        </button>
      ) : (
        <HoldButton
          label={text.bar.next}
          disabled={!canNext}
          className={`${styles.next} btn-primary`}
          onStep={onNext}
        >
          {text.bar.next}
        </HoldButton>
      )}
    </nav>
  );
}
