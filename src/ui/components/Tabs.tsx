import { useRef, type KeyboardEvent } from 'react';
import styles from './Tabs.module.css';

export interface TabOption<T extends string> {
  value: T;
  label: string;
  /** id of the panel the tab shows. */
  controls?: string;
}

interface TabsProps<T extends string> {
  options: readonly TabOption<NoInfer<T>>[];
  value: T;
  onChange: (value: NoInfer<T>) => void;
  label: string;
  className?: string;
  /** `pills`: a row of rounded chips, the chosen one green (Games, Walnut + Forest 2026-12-01). */
  variant?: 'line' | 'pills';
}

/**
 * Text tabs with a 3px accent line under the chosen one (UI v5): the panels of the review and
 * the analysis board. Arrow keys, Home and End move between them, as in a tab list.
 */
export function Tabs<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
  variant = 'line',
}: TabsProps<T>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const index = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );

  const onKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    let next: number | undefined;
    if (step !== undefined) next = (index + step + options.length) % options.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = options.length - 1;
    if (next === undefined) return;
    event.preventDefault();
    const option = options[next];
    if (option) onChange(option.value);
    refs.current[next]?.focus();
  };

  return (
    <div
      role="tablist"
      aria-label={label}
      className={`${variant === 'pills' ? styles.pills : styles.tabs}${className ? ` ${className}` : ''}`}
      onKeyDown={onKeyDown}
    >
      {options.map((option, i) => {
        const on = i === index;
        return (
          <button
            key={option.value}
            ref={(element) => {
              refs.current[i] = element;
            }}
            type="button"
            role="tab"
            aria-selected={on}
            aria-controls={option.controls}
            tabIndex={on ? 0 : -1}
            className={variant === 'pills' ? `${styles.pill} pressable` : `${styles.tab} t-tabs`}
            onClick={() => onChange(option.value)}
          >
            <span className={styles.label}>{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
