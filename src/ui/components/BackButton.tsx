import { flushSync } from 'react-dom';
import { useNavigate } from 'react-router';
import { useMessages } from '@/ui/i18n/LanguageContext';
import { Icon } from './Icon';
import styles from './BackButton.module.css';

/**
 * Going back as a View Transition (2026-12-05): the screen returned to settles down into place
 * instead of rising like a new one (base.css, data-vt="back").
 * - Back in the history: the router plays the transition itself when the way in had one (every
 *   link of the menu and the screens does), so this only marks it as going back.
 * - A screen's own way back (Find a player): its state changes at once inside a transition.
 * Where the browser has no View Transitions, it just goes back.
 */
function goingBack(go: () => void, router: boolean): void {
  const root = document.documentElement;
  if (typeof document.startViewTransition !== 'function') {
    go();
    return;
  }
  root.dataset.vt = 'back';
  if (router) {
    go();
    // The router's transition is over well within this; the mark goes with it.
    window.setTimeout(() => delete root.dataset.vt, 700);
    return;
  }
  const transition = document.startViewTransition(go);
  void transition.finished.finally(() => {
    delete root.dataset.vt;
  });
}

/**
 * The round back button (BRIEF-UI 5.1, v6: 40, --back-bg): goes back in the history, or Home when the page
 * was opened directly.
 */
export function BackButton({ onBack }: { onBack?: () => void } = {}) {
  const navigate = useNavigate();
  const label = useMessages().nav.back;
  const goBack = () => {
    // A screen's own way back (Find a player): its state changes at once, drawn right away.
    if (onBack) return goingBack(() => flushSync(onBack), false);
    const index = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (index > 0) goingBack(() => void navigate(-1), true);
    else void navigate('/', { replace: true, viewTransition: true });
  };
  return (
    <button
      type="button"
      aria-label={label}
      className={`${styles.back} tap-area pressable`}
      onClick={goBack}
    >
      <Icon name="back" size={22} stroke={2.6} />
    </button>
  );
}
