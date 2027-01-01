import { useEffect } from 'react';
import { useMessages } from '@/ui/i18n/LanguageContext';

/**
 * The browser tab's name for the screen (accessibility round 1): "Games · Chess by me", the part
 * that tells screens apart first. `null` is the site's own title, as in index.html (the landing
 * page). Every screen calls it once; the last one drawn wins.
 */
export function usePageTitle(name: string | null): void {
  const { pageTitles } = useMessages();
  const title = name === null ? pageTitles.site : pageTitles.page(name);
  useEffect(() => {
    document.title = title;
  }, [title]);
}
