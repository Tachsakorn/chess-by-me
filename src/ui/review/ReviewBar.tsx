import { Icon } from '@/ui/components/Icon';
import { useMessages } from '@/ui/i18n/LanguageContext';
import { BadgeMark } from './BoardBadge';
import { HoldButton } from './Stepper';
import styles from './ReviewBar.module.css';

interface ShowBestProps {
  /** The engine's best move is drawn on the board (Show, again to hide it). */
  showing: boolean;
  /** There is a best move to show or play for the position on the board. */
  canShow: boolean;
  /** The best move can be played on the board (the game is analysed). */
  canPlay: boolean;
  /**
   * Best is greyed only because the game is still being analysed (owner, 2026-12-08): it stays
   * pressable, and a press calls `onWaiting`, which says so, instead of `onBest`.
   */
  waiting: boolean;
  onShow(): void;
  onBest(): void;
  onWaiting(): void;
}

/** Best's button, greyed: `disabled`, or only `aria-disabled` while it explains itself. */
function bestState(canPlay: boolean, waiting: boolean) {
  return {
    disabled: !canPlay && !waiting,
    'aria-disabled': waiting ? true : undefined,
  } as const;
}

/** Show and Best, the first two actions of the foot bar on a phone. */
function ShowBest({
  showing,
  canShow,
  canPlay,
  waiting,
  onShow,
  onBest,
  onWaiting,
}: ShowBestProps) {
  const text = useMessages().review;
  return (
    <>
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
        title={waiting ? text.bar.bestWaiting : undefined}
        {...bestState(canPlay, waiting)}
        className={`${styles.action} pressable`}
        onClick={waiting ? onWaiting : onBest}
      >
        <span className={styles.icon}>
          <span aria-hidden="true" className={styles.star}>
            <BadgeMark mark="star" iconClassName={styles.starIcon} />
          </span>
        </span>
        {text.bar.best}
      </button>
    </>
  );
}

/**
 * Show and Best on a wide screen (owner, 2026-12-08, option B): icon-only, at the left of the step
 * bar at the foot of the right-hand column, before a thin divider. The same states as on a phone:
 * Show on is the accent tint, Best greyed where it does not apply. The label is also the tooltip.
 * After Best, the line's "Back to game" takes Resume's place.
 */
export function StepperShowBest({
  showing,
  canShow,
  canPlay,
  waiting,
  onShow,
  onBest,
  onWaiting,
}: ShowBestProps) {
  const text = useMessages().review;
  return (
    <>
      <button
        type="button"
        aria-pressed={showing}
        aria-label={text.bar.showLabel}
        title={text.bar.showLabel}
        disabled={!canShow}
        className={`${styles.iconAction}${showing ? ` ${styles.on}` : ''} pressable`}
        onClick={onShow}
      >
        <Icon name="hint" size={24} stroke={2.2} />
      </button>
      <button
        type="button"
        aria-label={text.bar.bestLabel}
        title={waiting ? text.bar.bestWaiting : text.bar.bestLabel}
        {...bestState(canPlay, waiting)}
        className={`${styles.iconAction} pressable`}
        onClick={waiting ? onWaiting : onBest}
      >
        <span aria-hidden="true" className={styles.star}>
          <BadgeMark mark="star" iconClassName={styles.starIcon} />
        </span>
      </button>
    </>
  );
}

interface ReviewBarProps {
  /** The engine's best move is drawn on the board (Show, again to hide it). */
  showing: boolean;
  /** There is a best move to show or play for the position on the board. */
  canShow: boolean;
  /** The best move can be played on the board (the game is analysed). */
  canPlay: boolean;
  /** Best greyed only while the game is analysed: a press says why (`onWaiting`). */
  waiting: boolean;
  canNext: boolean;
  /** Best's move is on the board: the green button is Resume, back to the game move. */
  resume: boolean;
  onShow(): void;
  onBest(): void;
  onWaiting(): void;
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
  waiting,
  canNext,
  resume,
  onShow,
  onBest,
  onWaiting,
  onFlip,
  onNext,
  onResume,
}: ReviewBarProps) {
  const text = useMessages().review;
  return (
    <nav aria-label={text.stepper.label} className={styles.bar}>
      <ShowBest
        showing={showing}
        canShow={canShow}
        canPlay={canPlay}
        waiting={waiting}
        onShow={onShow}
        onBest={onBest}
        onWaiting={onWaiting}
      />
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
