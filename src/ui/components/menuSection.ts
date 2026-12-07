/** Which menu item a screen belongs to: the review and the analysis board are opened from Games
 *  and Board, Mirror play from Mirror, a Study puzzle from Study, and Settings from Home (the v5
 *  desktop drawing shows Games chosen on the review). */
export function sectionOf(path: string): string {
  if (path.startsWith('/review/') || path === '/games') return '/games';
  if (path === '/study' || path.startsWith('/study/')) return '/study';
  if (path.startsWith('/mirror')) return '/mirror';
  if (path === '/search' || path === '/analysis') return '/search';
  return '/';
}
