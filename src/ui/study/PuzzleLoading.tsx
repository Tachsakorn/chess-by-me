import { useNavigate } from 'react-router';
import type { StudyCategory } from '@/analysis';
import { usePageTitle } from '@/ui/app/pageTitle';
import { BackButton } from '@/ui/components/BackButton';
import { Page } from '@/ui/components/Page';
import { useMessages } from '@/ui/i18n/LanguageContext';
import { useWide } from '@/ui/review/useWide';
import styles from './StudyPuzzleScreen.module.css';

/**
 * While the puzzle or its game's analysis is read (a reload, a link, and a moment on each Next):
 * the screen's own header, and placeholders where the card and the board will be, the board at
 * the app's one size and place, so nothing moves when the puzzle comes. The placeholders fade in
 * only after a moment (CSS), so a quick read shows no flash; they breathe as the hub's do, still
 * with reduced motion.
 */
export function PuzzleLoading({
  topic,
  label,
}: {
  /** Null while it is not known yet: the header says Study. */
  topic: StudyCategory | null;
  /** Spoken, in place of "Loading the puzzle". */
  label?: string;
}) {
  const messages = useMessages();
  usePageTitle(
    topic ? messages.pageTitles.puzzle(messages.study.topicNames[topic]) : messages.study.title,
  );
  const navigate = useNavigate();
  const wide = useWide();
  const header = (
    <header className={styles.header}>
      <BackButton onBack={() => void navigate('/study', { replace: true, viewTransition: true })} />
      <h1 className="t-nav-title">
        {topic ? messages.study.topicNames[topic] : messages.study.title}
      </h1>
    </header>
  );
  const card = (
    <div className={`${styles.card} ${styles.skelCard}`} aria-hidden="true">
      <span className={styles.skel} />
      <span className={`${styles.skel} ${styles.skelShort}`} />
    </div>
  );
  const board = (
    <div className={styles.boardRow} aria-hidden="true">
      <span className={styles.noBar} />
      <span className={`${styles.skel} ${styles.skelBoard}`} data-skeleton-board="" />
    </div>
  );
  const status = (
    <p role="status" className="visually-hidden">
      {label ?? messages.study.puzzle.loading}
    </p>
  );
  if (wide) {
    return (
      <Page mode="fixed" className={`${styles.page} ${styles.wide}`}>
        <div className={styles.wideBoard}>
          <span className={styles.row} />
          {board}
          <span className={styles.row} />
        </div>
        <div className={styles.wideSide}>
          {header}
          {status}
          {card}
        </div>
      </Page>
    );
  }
  return (
    <Page mode="fixed" className={styles.page}>
      {header}
      {status}
      <div className="above-board">{card}</div>
      <div className={styles.column}>{board}</div>
    </Page>
  );
}
