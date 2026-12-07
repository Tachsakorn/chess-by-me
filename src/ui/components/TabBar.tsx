import { NavLink } from 'react-router';
import { useMessages } from '@/ui/i18n/LanguageContext';
import { Icon } from './Icon';
import type { IconName } from './icons';
import floating from './FloatingBar.module.css';
import styles from './TabBar.module.css';

/**
 * Home / Games / Study / Mirror / Board (U4, owner answer 1a; Study joined in R2, owner 2026-12-07).
 * Board is the screen that was Search (its address stays /search, so shared and saved links keep
 * working). The Courses screen is gone: /courses opens Study.
 */
export const TABS: {
  to: string;
  icon: IconName;
  key: 'home' | 'games' | 'study' | 'mirror' | 'board';
}[] = [
  { to: '/', icon: 'home', key: 'home' },
  { to: '/games', icon: 'tabGames', key: 'games' },
  { to: '/study', icon: 'tabStudy', key: 'study' },
  { to: '/mirror', icon: 'tabMirror', key: 'mirror' },
  { to: '/search', icon: 'tabBoard', key: 'board' },
];

/** The tab bar capsule (UI v6): the chosen tab is a tinted pill, its icon drawn bolder (2.4).
 *  From 1024px wide the side rail (SideRail.tsx) takes its place. */
export function TabBar() {
  const text = useMessages().nav;
  return (
    <nav aria-label={text.mainMenu} className={`${floating.capsule} ${styles.bar}`}>
      {TABS.map((tab) => (
        <NavLink
          key={tab.to}
          to={tab.to}
          end={tab.to === '/'}
          // The browser's own View Transition: the pages cross over and the chosen pill glides
          // to the new tab (base.css, "Moving between screens").
          viewTransition
          className={({ isActive }) => `${styles.tab} pressable${isActive ? ` ${styles.on}` : ''}`}
        >
          {({ isActive }) => (
            <>
              <Icon name={tab.icon} size={25} stroke={isActive ? 2.4 : 2} />
              <span className="t-tab">{text[tab.key]}</span>
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
}
