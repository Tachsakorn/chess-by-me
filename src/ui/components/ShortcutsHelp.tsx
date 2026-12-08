import { Fragment, useId, useRef } from 'react';
import { SHORTCUT_GROUPS, STUDY_SHORTCUT_GROUPS } from '@/ui/app/shortcuts';
import { useMessages } from '@/ui/i18n/LanguageContext';
import styles from './ShortcutsHelp.module.css';
import { useSheet } from './useSheet';

/**
 * The list of keyboard shortcuts (U7), opened with ? on the review and the analysis board (the
 * `board` list) and on a Study puzzle (`study`, R3): the sheet of ConfirmSheet, so focus stays
 * inside and Escape, Close or a click above it closes it.
 */
export function ShortcutsHelp({
  open,
  onClose,
  list = 'board',
}: {
  open: boolean;
  onClose(): void;
  list?: 'board' | 'study';
}) {
  const text = useMessages().shortcuts;
  const rows =
    list === 'study'
      ? STUDY_SHORTCUT_GROUPS.map(({ action, keys }) => ({ name: text.studyActions[action], keys }))
      : SHORTCUT_GROUPS.map(({ action, keys }) => ({ name: text.actions[action], keys }));
  const close = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const onEscape = useSheet(dialog, open, onClose, () => close.current?.focus());

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      className={`${styles.sheet} sheet-motion squircle`}
      onCancel={onEscape}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className={styles.body}>
        <h2 id={titleId} className="t-section">
          {text.title}
        </h2>
        <dl className={styles.list}>
          {rows.map(({ name, keys }) => (
            <div key={name} className={styles.row}>
              <dt className="t-body">{name}</dt>
              <dd className={styles.keys}>
                {keys.map((key, i) => (
                  <Fragment key={key}>
                    {i > 0 && <span className="t-caption c-2">{text.or}</span>}
                    <kbd className={`${styles.cap} t-caption w-600`} aria-label={text.spoken[key]}>
                      {text.caps[key] ?? key}
                    </kbd>
                  </Fragment>
                ))}
              </dd>
            </div>
          ))}
        </dl>
        <button
          ref={close}
          type="button"
          className={`${styles.close} btn-secondary`}
          onClick={onClose}
        >
          {text.close}
        </button>
      </div>
    </dialog>
  );
}
