import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Icon } from './Icon';
import type { IconName } from './icons';
import styles from './GroupedList.module.css';

/**
 * A white group of rows, its title in sentence case over it and a note under it (2026-12-05, after
 * Home): Settings, Mirror, Licenses, Privacy and the analysis board's settings sheet. Rows are 56
 * high; a row may carry an icon chip.
 */
export function Group({
  title,
  note,
  children,
  className,
}: {
  title?: string;
  note?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={className}>
      {title && <h2 className={styles.title}>{title}</h2>}
      <div className={styles.card}>{children}</div>
      {note && <p className={`${styles.note} t-caption c-3`}>{note}</p>}
    </section>
  );
}

interface RowProps {
  label: ReactNode;
  /** The label goes on to another line rather than end in "…". */
  wrap?: boolean;
  /** v6: an icon chip before the label (rows of a `card` group). */
  icon?: IconName;
  value?: ReactNode;
  /** A green dot before the value: the account is connected. */
  dot?: boolean;
  /** Where the row leads; a row without `to` or `onClick` only shows information (no chevron). */
  to?: string;
  state?: unknown;
  onClick?: () => void;
  href?: string;
  /** Something laid over the whole row, such as a real <select>. */
  overlay?: ReactNode;
  dotLabel?: string;
  /** A line under the label that belongs to this row alone (the row grows to fit it). Give it
   *  `noteId` so the row's control can point at it with aria-describedby. */
  note?: string;
  noteId?: string;
}

/**
 * A 48px row with an on/off switch (owner, 2026-11-16: Sound). The whole row is the label, so a
 * tap anywhere on it flips the switch; the switch is a real checkbox, read out as a switch.
 */
export function SwitchRow({
  label,
  checked,
  onChange,
  icon,
  note,
  noteId,
}: {
  label: string;
  checked: boolean;
  onChange(checked: boolean): void;
  icon?: IconName;
  /** A short line under the label (R4 Task 7: the background status), read as the description. */
  note?: string;
  noteId?: string;
}) {
  return (
    <label
      className={`${styles.row}${note ? ` ${styles.withNote}` : ''} ${styles.leads} pressable`}
    >
      {icon && <RowIcon name={icon} />}
      <span className={`${styles.label} ${styles.wraps} t-row`}>{label}</span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        aria-describedby={note ? noteId : undefined}
        className={styles.switch}
      />
      {note && (
        <span id={noteId} className={`${styles.rowNote} t-caption c-3`}>
          {note}
        </span>
      )}
    </label>
  );
}

/**
 * A row of a `card` group with its control on the right instead of a value (U5, Mirror setup:
 * Play as and Mode as segmented controls, as drawn). The control names itself (aria-label).
 */
export function ControlRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={`${styles.row} ${styles.controlRow}`}>
      <span aria-hidden="true" className={`${styles.label} t-row`}>
        {label}
      </span>
      {children}
    </div>
  );
}

/** The 36px chip of a Settings row (v6): the icon 55% of it, accent. */
function RowIcon({ name }: { name: IconName }) {
  return (
    <span aria-hidden="true" className={`${styles.rowIcon} icon-chip icon-chip-sm`}>
      <Icon name={name} size={20} stroke={2.3} />
    </span>
  );
}

/** One 48px row: label, value, chevron when it leads somewhere. */
export function Row({
  label,
  wrap,
  icon,
  value,
  dot,
  to,
  state,
  onClick,
  href,
  overlay,
  dotLabel,
  note,
  noteId,
}: RowProps) {
  const leads = Boolean(to || onClick || href || overlay);
  const body = (
    <>
      {icon && <RowIcon name={icon} />}
      <span className={`${styles.label}${wrap ? ` ${styles.wraps}` : ''} t-row`}>{label}</span>
      {dot && (
        <span className={styles.dot} role="img" aria-label={dotLabel} aria-hidden={!dotLabel} />
      )}
      {value !== undefined && <span className={`${styles.value} t-row c-3 tabular`}>{value}</span>}
      {leads && <Icon name="chevron" size={14} stroke={3} className={styles.chevron} />}
      {note && (
        <span id={noteId} className={`${styles.rowNote} t-caption c-3`}>
          {note}
        </span>
      )}
      {overlay}
    </>
  );
  const className = `${styles.row}${note ? ` ${styles.withNote}` : ''}${leads ? ` ${styles.leads} pressable` : ''}`;
  if (to) {
    return (
      <Link to={to} state={state} className={className}>
        {body}
      </Link>
    );
  }
  if (href) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
        {body}
      </a>
    );
  }
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={className}>
        {body}
      </button>
    );
  }
  return <div className={className}>{body}</div>;
}
