import { Link, Outlet, useLocation } from 'react-router';
import { useMessages } from '@/ui/i18n/LanguageContext';
import { Icon } from './Icon';
import { TABS } from './TabBar';
import styles from './SideRail.module.css';

/** Screens with no menu on a phone and none on a big screen: before an account, and the pages
 *  that only open a link and move on. */
const NO_RAIL = /^\/(connect|share|lichess\/|chesscom\/)/;

/** Which menu item a screen belongs to: the review and the analysis board are opened from Games
 *  and Board, Mirror play from Mirror, Settings and Courses from Home (the v5 desktop drawing shows
 *  Games chosen on the review). */
function sectionOf(path: string): string {
  if (path.startsWith('/review/') || path === '/games') return '/games';
  if (path.startsWith('/mirror')) return '/mirror';
  if (path === '/search' || path === '/analysis') return '/search';
  return '/';
}

/**
 * The menu of a big screen (U7, 1024px wide and more): an 88px white rail on the left with the
 * short wordmark and the four places of the tab bar, on every screen (the review too, as drawn).
 * Hidden by CSS below 1024px, where the tab bar capsule is the menu.
 */
export function SideRail() {
  const text = useMessages().nav;
  const { pathname } = useLocation();
  if (NO_RAIL.test(pathname)) return null;
  const section = sectionOf(pathname);
  return (
    <nav aria-label={text.mainMenu} className={styles.rail}>
      <p className={styles.mark} aria-label={text.railMarkLabel} role="img">
        {text.railMark.name}
        <span className={styles.dot}>{text.railMark.dot}</span>
        {text.railMark.end}
      </p>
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
  return (
    <>
      <div className={rail ? styles.room : undefined}>
        <Outlet />
      </div>
      <SideRail />
    </>
  );
}
