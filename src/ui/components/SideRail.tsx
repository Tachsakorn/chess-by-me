import { useRef } from 'react';
import { Link, Outlet, useLocation } from 'react-router';
import { useRouteFocus } from '@/ui/app/routeFocus';
import { useMessages } from '@/ui/i18n/LanguageContext';
import { Icon } from './Icon';
import { sectionOf } from './menuSection';
import { TABS } from './TabBar';
import styles from './SideRail.module.css';

/** Screens with no menu on a phone and none on a big screen: before an account (the landing page
 *  and Connect), and the pages that only open a link and move on. */
const NO_RAIL = /^\/(welcome|connect|share|lichess\/|chesscom\/)/;

/**
 * The menu of a big screen (U7, 1024px wide and more): an 88px white rail on the left with the
 * app's icon and the five places of the tab bar, on every screen (the review too, as drawn).
 * Hidden by CSS below 1024px, where the tab bar capsule is the menu.
 */
export function SideRail() {
  const messages = useMessages();
  const text = messages.nav;
  const { pathname } = useLocation();
  if (NO_RAIL.test(pathname)) return null;
  const section = sectionOf(pathname);
  return (
    <nav aria-label={text.mainMenu} className={styles.rail}>
      {/* The app's icon, as it is (owner, 2026-12-08): a link to Home, named for the app. */}
      <Link
        to="/"
        viewTransition
        aria-label={messages.app.name}
        className={`${styles.mark} pressable`}
      >
        <img src="/icons/icon.svg" alt="" width={56} height={56} className={styles.markIcon} />
      </Link>
      {TABS.map((tab) => {
        const on = tab.to === section;
        return (
          <Link
            key={tab.to}
            to={tab.to}
            // As the tab bar: the pages cross over and the chosen item glides (base.css).
            viewTransition
            // Chosen by section, not by address: Games stays chosen on a review it opened.
            aria-current={on ? 'page' : undefined}
            className={`${styles.item} pressable${on ? ` ${styles.on}` : ''}`}
          >
            <Icon name={tab.icon} size={22} stroke={on ? 2.4 : 2} />
            <span className="t-tab">{text[tab.key]}</span>
          </Link>
        );
      })}
    </nav>
  );
}

/** Every screen, with room for the rail on its left where it has one (routes.tsx). */
export function RailLayout() {
  const rail = !NO_RAIL.test(useLocation().pathname);
  const screens = useRef<HTMLDivElement>(null);
  useRouteFocus(screens);
  return (
    <>
      <div ref={screens} className={rail ? styles.room : undefined}>
        <Outlet />
      </div>
      <SideRail />
    </>
  );
}
