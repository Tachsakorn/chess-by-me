import { useEffect, useId, useRef, type KeyboardEvent } from 'react';
import { Icon } from '@/ui/components/Icon';
import { useMessages } from '@/ui/i18n/LanguageContext';
import { TIME_CHOICES, type TimeChoice } from './game';
import { bucketOfChoice } from './setup';
import styles from './TimeSheet.module.css';

/** "3+0 Blitz": the time and its kind of game, as the row and the sheet show it. */
export function useTimeValue(): (time: TimeChoice) => string {
  const text = useMessages();
  return (time) => {
    const bucket = bucketOfChoice(time);
    return text.mirror.timeValue(
      time,
      text.timeClass[bucket === 'ultraBullet' ? 'bullet' : (bucket as 'bullet')],
    );
  };
}

/**
 * The six times of Mirror setup (U5, plan 3.2 item 6): a bottom sheet like the analysis board's
 * settings, opened from the Time control row. A tap picks a time and closes the sheet; the
 * arrow keys move between the times and Enter or Space picks one.
 */
export function TimeSheet({
  open,
  value,
  onPick,
  onClose,
}: {
  open: boolean;
  value: TimeChoice;
  onPick(time: TimeChoice): void;
  onClose(): void;
}) {
  const t = useMessages().mirror;
  const valueOf = useTimeValue();
  const dialog = useRef<HTMLDialogElement>(null);
  const options = useRef<(HTMLButtonElement | null)[]>([]);
  const titleId = useId();

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) {
      element.showModal();
      options.current[TIME_CHOICES.indexOf(value)]?.focus();
    }
    if (!open && element.open) element.close();
  }, [open, value]);

  const onKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
    if (step === undefined) return;
    event.preventDefault();
    const at = options.current.indexOf(document.activeElement as HTMLButtonElement);
    const next = (Math.max(0, at) + step + TIME_CHOICES.length) % TIME_CHOICES.length;
    options.current[next]?.focus();
  };

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      className={`${styles.sheet} squircle`}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose(); // the space above the sheet
      }}
    >
      <div className={styles.body}>
        <div className={styles.head}>
          <h2 id={titleId} className="t-section">
            {t.timeControl}
          </h2>
          <button
            type="button"
            aria-label={t.close}
            className={`${styles.close} pressable`}
            onClick={onClose}
          >
            <Icon name="close" size={18} stroke={2.5} />
          </button>
        </div>
        <div
          role="radiogroup"
          aria-labelledby={titleId}
          className={`${styles.list} ledge-card`}
          onKeyDown={onKeyDown}
        >
          {TIME_CHOICES.map((time, index) => {
            const on = time === value;
            return (
              <button
                key={time}
                ref={(element) => {
                  options.current[index] = element;
                }}
                type="button"
                role="radio"
                aria-checked={on}
                className={`${styles.option} pressable`}
                onClick={() => onPick(time)}
              >
                <span className="t-row w-700 tabular">{valueOf(time)}</span>
                {on && <Icon name="check" size={20} stroke={2.6} className={styles.check} />}
              </button>
            );
          })}
        </div>
      </div>
    </dialog>
  );
}
