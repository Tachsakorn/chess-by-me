import { BackButton } from '@/ui/components/BackButton';
import { Page } from '@/ui/components/Page';
import { usePageTitle } from '@/ui/app/pageTitle';
import { useMessages } from '@/ui/i18n/LanguageContext';
import styles from './SettingsScreen.module.css';

/**
 * Settings › Add to Home Screen (1.2): how to put the app on an iPhone's Home Screen, where
 * Safari offers no install button of its own. Laid out like Privacy: white text groups under their
 * titles. The words of Safari's own buttons are written as Safari shows them in that language.
 */
export function HomeScreenGuide() {
  const text = useMessages().homeScreen;
  usePageTitle(text.title);
  return (
    <Page mode="scroll" className={styles.page}>
      <header className={styles.header}>
        <BackButton />
        <h1 className={`${styles.title} t-large-title`}>{text.title}</h1>
      </header>
      <section className={styles.group}>
        <p className={`${styles.textBox} t-body`}>{text.why}</p>
      </section>
      <section className={styles.group}>
        <h2 className={styles.textTitle}>{text.stepsTitle}</h2>
        <ol className={`${styles.textBox} ${styles.steps} t-body`}>
          {text.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </section>
      <section className={styles.group}>
        <h2 className={styles.textTitle}>{text.otherTitle}</h2>
        <p className={`${styles.textBox} t-body`}>{text.other}</p>
      </section>
    </Page>
  );
}
