import styles from './EmptyState.module.css';

/**
 * Nothing to list: a white group with what is missing (600) and the next step under it (caption).
 * My Games' empty list, and Home when the account has no games yet (DESIGN.md, states).
 */
export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className={styles.empty}>
      <p className="t-body w-600">{title}</p>
      {hint && <p className="t-caption c-3">{hint}</p>}
    </div>
  );
}
