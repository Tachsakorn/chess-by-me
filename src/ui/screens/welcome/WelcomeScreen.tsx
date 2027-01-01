import { Link } from 'react-router';
import { Icon } from '@/ui/components/Icon';
import type { IconName } from '@/ui/components/icons';
import { LargeTitle } from '@/ui/components/LargeTitle';
import { usePageTitle } from '@/ui/app/pageTitle';
import { useMessages } from '@/ui/i18n/LanguageContext';
import { OperaBoard } from './OperaBoard';
import styles from './WelcomeScreen.module.css';

/** The three feature lines and their icons, in the neutral chip of a Settings row. */
const FEATURES: { key: 'marks' | 'accuracy' | 'privacy'; icon: IconName }[] = [
  { key: 'marks', icon: 'check' },
  { key: 'accuracy', icon: 'analysis' },
  { key: 'privacy', icon: 'lock' },
];

/**
 * The landing page (owner, 2026-12-19, fourth pass): a top bar, the content in a centred frame
 * (at most 1200 wide, two columns from 1024: words left, the review-like board right) and a quiet
 * line pinned to the foot. On a wide screen it is all one screen. A visitor with no account opening
 * `/` comes here (RequireAccount); Review my games and Open the app go on to Connect.
 */
export function WelcomeScreen() {
  const { app, welcome: text } = useMessages();
  usePageTitle(null);

  return (
    <div className={styles.page}>
      <header className={styles.topbar}>
        <span className={styles.brand}>
          <img src="/icons/icon.svg" alt="" width={28} height={28} className={styles.brandIcon} />
          {app.name}
        </span>
        <Link to="/connect" viewTransition className={`${styles.topLink} t-body w-600 pressable`}>
          {text.openApp}
        </Link>
      </header>

      <main className={styles.content}>
        <div className={styles.hero}>
          <LargeTitle className={styles.title}>{text.title}</LargeTitle>
          <p className={`${styles.promise} c-2`}>{text.promise}</p>
        </div>

        <div className={styles.actions}>
          <Link to="/connect" viewTransition className={`${styles.primary} btn-primary`}>
            {text.start}
          </Link>
          <Link
            to="/search"
            state={{ pgn: true }}
            viewTransition
            className={`${styles.link} t-body w-600 pressable`}
          >
            {text.pasteInstead}
          </Link>
        </div>

        <ul aria-label={text.featuresLabel} className={styles.features}>
          {FEATURES.map((item) => (
            <li key={item.key} className={styles.feature}>
              <span aria-hidden="true" className="icon-chip icon-chip-sm">
                <Icon name={item.icon} size={18} stroke={2.2} />
              </span>
              <span>
                <b className={styles.featureLead}>{text.features[item.key].lead}</b>
                <span className={styles.featureLine}>{text.features[item.key].line}</span>
              </span>
            </li>
          ))}
        </ul>

        <OperaBoard />
      </main>

      <footer className={styles.footer}>
        <p>{text.footer}</p>
      </footer>
    </div>
  );
}
