import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from 'react';
import { Icon } from './Icon';
import styles from './ChoiceList.module.css';

export interface Choice<T> {
  value: T;
  label: string;
}

type Phase = 'closed' | 'open' | 'closing';

/**
 * A row's list of choices (2026-12-06, in place of a <select>): the browser's own list cannot be
 * animated, and only some browsers let a page draw it, so the app draws it everywhere. Laid over
 * the whole row like the <select> was, so a tap anywhere on the row opens it. The list grows out
 * from under the row (above it when there is no room below) and fades back when it closes.
 *
 * Read out and used as a select-only combobox (WAI-ARIA APG): Enter, Space or the arrows open it;
 * in the list the arrows, Home and End move, Enter or Space choose, Escape and Tab close. A tap
 * outside closes it. On the top layer (popover), so a sheet's edge or scroll never cuts it.
 */
export function ChoiceList<T extends string | number>({
  label,
  value,
  choices,
  onChange,
  describedBy,
}: {
  label: string;
  value: T;
  choices: readonly Choice<T>[];
  onChange(value: T): void;
  describedBy?: string;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const options = useRef<(HTMLLIElement | null)[]>([]);
  const [phase, setPhase] = useState<Phase>('closed');
  const [place, setPlace] = useState<{ style: CSSProperties; above: boolean } | null>(null);
  const chosen = Math.max(
    0,
    choices.findIndex((choice) => choice.value === value),
  );
  const shown = choices[chosen]?.label ?? '';

  const open = () => {
    const row = trigger.current?.getBoundingClientRect();
    if (!row) return;
    // Under the row, its right edge under the value; placed again once its height is known.
    setPlace({
      style: { top: row.bottom + 4, right: window.innerWidth - row.right + 8 },
      above: false,
    });
    setPhase('open');
  };
  const close = (refocus: boolean) => {
    setPhase((now) => (now === 'open' ? 'closing' : now));
    if (refocus) trigger.current?.focus();
  };
  const choose = (index: number) => {
    const choice = choices[index];
    if (choice && choice.value !== value) onChange(choice.value);
    close(true);
  };

  // Opened: on the top layer, flipped above the row when it does not fit below, and the keyboard
  // on the chosen line.
  useLayoutEffect(() => {
    const element = list.current;
    if (phase !== 'open' || !element) return;
    if (!element.matches(':popover-open')) element.showPopover?.();
    const row = trigger.current?.getBoundingClientRect();
    if (row && row.bottom + 4 + element.offsetHeight > window.innerHeight - 8) {
      setPlace({
        style: {
          bottom: window.innerHeight - row.top + 4,
          right: window.innerWidth - row.right + 8,
        },
        above: true,
      });
    }
    options.current[chosen]?.focus({ preventScroll: true });
    // Only when it opens: a change of choice closes it anyway.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  // While open: a tap outside, a scroll or a resize closes it.
  useEffect(() => {
    if (phase !== 'open') return;
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (list.current?.contains(target) || trigger.current?.contains(target)) return;
      close(false);
    };
    const away = (event: Event) => {
      if (list.current?.contains(event.target as Node)) return;
      close(false);
    };
    document.addEventListener('pointerdown', outside, true);
    window.addEventListener('scroll', away, true);
    window.addEventListener('resize', away);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      window.removeEventListener('scroll', away, true);
      window.removeEventListener('resize', away);
    };
  }, [phase]);

  // Closing: gone once its fade has run (or at once where nothing runs).
  useEffect(() => {
    const element = list.current;
    if (phase !== 'closing' || !element) return;
    let stopped = false;
    const moving = (element.getAnimations?.() ?? []).map((animation) => animation.finished);
    void Promise.allSettled(moving).then(() => {
      if (stopped) return;
      if (element.matches(':popover-open')) element.hidePopover?.();
      setPhase('closed');
    });
    return () => {
      stopped = true;
    };
  }, [phase]);

  const onTriggerKey = (event: KeyboardEvent) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      open();
    }
  };
  const onListKey = (event: KeyboardEvent) => {
    const at = options.current.indexOf(document.activeElement as HTMLLIElement);
    const last = choices.length - 1;
    const go = (index: number) => options.current[index]?.focus({ preventScroll: false });
    switch (event.key) {
      case 'ArrowDown':
        go(Math.min(last, at + 1));
        break;
      case 'ArrowUp':
        go(Math.max(0, at - 1));
        break;
      case 'Home':
        go(0);
        break;
      case 'End':
        go(last);
        break;
      case 'Enter':
      case ' ':
        choose(Math.max(0, at));
        break;
      case 'Escape':
      case 'Tab':
        close(true);
        break;
      default:
        return;
    }
    // Taken here: Escape must not also close a sheet the list sits in.
    event.preventDefault();
    event.stopPropagation();
  };

  return (
    <>
      <button
        ref={trigger}
        type="button"
        role="combobox"
        aria-label={label}
        aria-describedby={describedBy}
        aria-haspopup="listbox"
        aria-expanded={phase === 'open'}
        aria-controls={phase === 'closed' ? undefined : `${id}-list`}
        className={`row-select ${styles.trigger}`}
        onClick={() => (phase === 'open' ? close(true) : open())}
        onKeyDown={onTriggerKey}
      >
        <span className="visually-hidden">{shown}</span>
      </button>
      {phase !== 'closed' && place && (
        <ul
          ref={list}
          id={`${id}-list`}
          role="listbox"
          aria-label={label}
          popover="manual"
          className={`${styles.list} squircle`}
          style={place.style}
          data-above={place.above ? '' : undefined}
          data-closing={phase === 'closing' ? '' : undefined}
          onKeyDown={onListKey}
        >
          {choices.map((choice, index) => (
            <li
              key={String(choice.value)}
              ref={(element) => {
                options.current[index] = element;
              }}
              role="option"
              aria-selected={index === chosen}
              tabIndex={-1}
              className={styles.option}
              onClick={() => choose(index)}
            >
              <span className={styles.optionLabel}>{choice.label}</span>
              {index === chosen && (
                <Icon name="check" size={18} stroke={2.4} className={styles.check} />
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
