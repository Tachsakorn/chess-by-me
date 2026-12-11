import { useMessages } from '@/ui/i18n/LanguageContext';
import { BadgeMark } from '@/ui/review/BoardBadge';
import styles from './MirrorPlayScreen.module.css';

/**
 * Next to a bot move from the user's own book: the Book badge's open book, drawn in the Book
 * colour with no circle, sized for the move strip (owner, 2026-12-11; it was a small square).
 */
export function BookMark() {
  const t = useMessages().mirror;
  return (
    <span className={styles.book} role="img" aria-label={t.bookMove} title={t.bookMove}>
      <BadgeMark mark="book" />
    </span>
  );
}
