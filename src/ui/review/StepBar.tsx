import { ActionBar, type BarTool } from '@/ui/components/ActionBar';
import { useMessages } from '@/ui/i18n/LanguageContext';
import { BadgeMark } from './BoardBadge';
import type { NavigationAction } from './model';
import styles from './StepBar.module.css';

/** Show and Best, the review's two tools about the engine's best move. */
export interface ShowBest {
  /** The engine's best move is drawn on the board (Show, again to hide it). */
  showing: boolean;
  /** There is a best move to show for the position on the board. */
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

interface StepBarProps {
  /** At the foot of the right-hand column on a wide screen. */
  docked: boolean;
  /** Which steps there are to take from here. */
  can: { first: boolean; previous: boolean; next: boolean; last: boolean };
  /** `repeat`: a step that repeats while the button is held down (it makes no sound). */
  onAction(action: NavigationAction, repeat?: boolean): void;
  /** The review's Show and Best, first in the bar. */
  showBest?: ShowBest;
  /** The review on a phone: Start, End and Back are left out (its move strip steps back). */
  nextOnly?: boolean;
}

/**
 * The bar that steps through a game (Review and the analysis board): Show and Best on the review,
 * Flip, Start, End, Back, and Next, the blue one (owner, 2026-12-31). Back and Next go on while
 * held. After Best, Next goes on in the game, and "Back to game" above the card is the one way
 * back (owner, 2026-12-11: no Resume).
 */
export function StepBar({ docked, can, onAction, showBest, nextOnly = false }: StepBarProps) {
  const text = useMessages().review;
  const { bar, stepper } = text;
  const tools: BarTool[] = [];
  if (showBest) {
    const { showing, canShow, canPlay, waiting, onShow, onBest, onWaiting } = showBest;
    tools.push(
      {
        icon: 'hint',
        label: bar.show,
        spoken: bar.showLabel,
        title: docked ? bar.showLabel : undefined,
        on: showing,
        disabled: !canShow,
        onPress: onShow,
      },
      {
        // the Best badge (star) as on the board
        icon: {
          drawing: (
            <span aria-hidden="true" className={styles.star}>
              <BadgeMark mark="star" iconClassName={styles.starIcon} />
            </span>
          ),
        },
        label: bar.best,
        spoken: bar.bestLabel,
        title: waiting ? bar.bestWaiting : docked ? bar.bestLabel : undefined,
        disabled: !canPlay && !waiting,
        waiting,
        onPress: waiting ? onWaiting : onBest,
      },
    );
  }
  tools.push({
    icon: 'flip',
    label: bar.flip,
    spoken: stepper.flip,
    onPress: () => onAction('flip'),
  });
  if (!nextOnly) {
    tools.push(
      {
        icon: 'first',
        label: bar.start,
        spoken: stepper.start,
        disabled: !can.first,
        onPress: () => onAction('first'),
      },
      {
        icon: 'last',
        label: bar.end,
        spoken: stepper.end,
        disabled: !can.last,
        onPress: () => onAction('last'),
      },
      {
        icon: 'back',
        label: bar.back,
        spoken: stepper.back,
        disabled: !can.previous,
        holds: true,
        onPress: (repeat) => onAction('previous', repeat),
      },
    );
  }
  return (
    <ActionBar
      label={stepper.label}
      docked={docked}
      tools={tools}
      main={{
        label: bar.next,
        // The move strip over the phone's bar has a "Next move" of its own.
        spoken: nextOnly ? bar.next : stepper.next,
        short: true,
        disabled: !can.next,
        holds: true,
        onPress: (repeat) => onAction('next', repeat),
      }}
    />
  );
}
