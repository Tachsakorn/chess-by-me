import type { ReactNode, Ref } from 'react';
import { HoldButton } from './HoldButton';
import { Icon } from './Icon';
import type { IconName } from './icons';
import styles from './ActionBar.module.css';

/** What every button of the bar has: the word on it, its spoken name, and what it does. */
interface BarButton {
  label: string;
  /** Its spoken name, where the word alone does not say enough ("Flip" is "Flip board"). */
  spoken?: string;
  /** The tooltip on a pointer device. */
  title?: string;
  disabled?: boolean;
  /** A press; `repeat` while a button that `holds` is kept down. */
  onPress(repeat?: boolean): void;
  /** Kept down, it goes on (Back and Next step on through the moves). */
  holds?: boolean;
}

export interface BarTool extends BarButton {
  /** One of the app's line icons, or a drawing of its own (the Best badge's star). */
  icon: IconName | { drawing: ReactNode };
  /** A tool that is on or off (Show): the accent tint while on. */
  on?: boolean;
  /** Greyed, but a press still answers: it says why (Best while the game is analyzed). */
  waiting?: boolean;
  /** Red words: Resign. */
  negative?: boolean;
}

interface ActionBarProps {
  /** The spoken name of the bar. */
  label: string;
  tools: readonly BarTool[];
  /** The main action of the moment, the one blue button of the screen, at the right. */
  main?: BarButton & {
    /** One short word (Next): on a wide screen it leaves the tools more room. */
    short?: boolean;
  };
  /** At the foot of the right-hand column of a wide screen, instead of the foot of the page. */
  docked?: boolean;
  ref?: Ref<HTMLElement>;
}

/**
 * The bottom bar of every screen with a board: Review, Analysis, a Study puzzle and Mirror play
 * (owner, 2026-12-31, option C). A white group of tools, each an icon with its word under it, and
 * beside it the main action, where there is one. One size and one place on all of them; with
 * nothing to press (a move being checked) the bar keeps its room, so nothing jumps.
 */
export function ActionBar({ label, tools, main, docked = false, ref }: ActionBarProps) {
  return (
    <nav
      ref={ref}
      aria-label={label}
      className={`${styles.bar}${docked ? ` ${styles.docked}` : ''}`}
    >
      {tools.length > 0 && (
        <div className={styles.tools} data-tools="">
          {tools.map((tool) => (
            <Tool key={tool.spoken ?? tool.label} tool={tool} />
          ))}
        </div>
      )}
      {main && <Main key={main.spoken ?? main.label} main={main} />}
    </nav>
  );
}

function Tool({ tool }: { tool: BarTool }) {
  const { label, spoken = label, title, disabled = false, waiting = false, on, icon } = tool;
  const className = [styles.tool, on && styles.on, tool.negative && styles.negative]
    .filter(Boolean)
    .join(' ');
  const content = (
    <>
      <span className={styles.icon}>
        {typeof icon === 'string' ? <Icon name={icon} size={24} stroke={2.2} /> : icon.drawing}
      </span>
      <span>{label}</span>
    </>
  );
  if (tool.holds) {
    return (
      <HoldButton label={spoken} disabled={disabled} className={className} onStep={tool.onPress}>
        {content}
      </HoldButton>
    );
  }
  return (
    <button
      type="button"
      aria-label={spoken}
      aria-pressed={on}
      aria-disabled={waiting ? true : undefined}
      title={title}
      disabled={disabled}
      className={`${className} pressable`}
      onClick={() => tool.onPress()}
    >
      {content}
    </button>
  );
}

function Main({ main }: { main: NonNullable<ActionBarProps['main']> }) {
  const { label, spoken = label, disabled = false } = main;
  const className = `${styles.main}${main.short ? ` ${styles.short}` : ''} btn-primary`;
  if (main.holds) {
    return (
      <HoldButton
        primary
        label={spoken}
        disabled={disabled}
        className={className}
        onStep={main.onPress}
      >
        {label}
      </HoldButton>
    );
  }
  return (
    <button
      type="button"
      aria-label={spoken}
      title={main.title}
      disabled={disabled}
      data-primary=""
      className={className}
      onClick={() => main.onPress()}
    >
      {label}
    </button>
  );
}
