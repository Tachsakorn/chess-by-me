/** Icon paths from the drawings (viewBox 0 0 24 24, round caps and joins). */
export const ICON = {
  home: 'M4 11l8-7 8 7v9H4z',
  games: 'M4 4h16v16H4zM4 12h16M12 4v16',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
  back: 'M15 5l-7 7 7 7',
  chevron: 'M9 5l7 7-7 7',
  /** Two arrows, one each way: switch the ratings' site on Home (owner, 2026-11-15). */
  swap: 'M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4',
  first: 'M6 5v14M18 6l-8 6 8 6z',
  last: 'M18 5v14M6 6l8 6-8 6z',
  flip: 'M7 4v16M7 20l-3-3M7 20l3-3M17 20V4M17 4l-3 3M17 4l3 3',
  player: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 20a8 8 0 0 1 16 0',
  link: 'M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1',
  pgn: 'M8 4h8l3 3v13H5V4h3zM8 11h8M8 15h6',
  /** Three sliders: the analysis board's settings (2026-11-26). */
  sliders: 'M4 7h10M18 7h2M4 17h4M12 17h8M16 4v6M10 14v6',
  /** A crescent moon: Settings › Appearance, light or dark (2026-12-05). */
  theme: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z',
  close: 'M6 6l12 12M18 6L6 18',
  /** A triangle with an exclamation mark: a warning, such as Home's sync banner (2026-12-06). */
  warning: 'M12 4L2.8 19.5h18.4zM12 10v4.2M12 17v.01',
  /** Show the best move (Walnut + Forest, 2026-12-01). */
  hint: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6a3 3 0 0 0 0 6z',
  /** A lightbulb: Hint on a Study puzzle (owner, 2026-12-07; our own path). */
  bulb: 'M9 15.5c0-1.6-.7-2.4-1.7-3.4A6 6 0 1 1 16.7 12.1c-1 1-1.7 1.8-1.7 3.4zM9.5 19h5M11 22h2',
  /** A board with an arrow on it: the way into the analysis board from Search. */
  analysis: 'M4 4h16v16H4zM8 16l8-8M11 8h5v5',
  /** A tray with an arrow up out of it: Share (2026-11-27). */
  share: 'M12 3v12M8 7l4-4 4 4M6 11H5v9h14v-9h-1',
  /** v6 Settings rows (as drawn): Sound, Version, Privacy. */
  play: 'M8 5l11 7-11 7z',
  /** A closed lock: the landing page's "Private" line (owner, 2026-12-19). */
  lock: 'M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3',
  flag: 'M6 21V4h11l-2 4 2 4H6',
  book: 'M5 4h10a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z',
  /** A circle split down the middle, one half hatched: the way into Mirror (1.4). */
  mirror: 'M12 4a8 8 0 1 0 0 16a8 8 0 0 0 0-16zM12 4v16M12 8h3.5M12 12h4M12 16h3.5',
  /** U4 tab bar (v6 drawing): Games = three lines, Mirror = two rings, Board = a 2×2 board. */
  tabGames: 'M5 6h14M5 12h14M5 18h14',
  tabMirror: 'M14 12a5 5 0 1 0-10 0a5 5 0 1 0 10 0zM20 12a5 5 0 1 0-10 0a5 5 0 1 0 10 0z',
  /** A graduation cap: Study (R2, owner 2026-12-07). */
  tabStudy: 'M2.5 9.5L12 5l9.5 4.5L12 14zM6.5 11.5v4.5c3 2.4 8 2.4 11 0v-4.5M21.5 9.5v5',
  /** Study topics (R2): an open book, a crosshair, a king, a bolt. */
  studyOpening:
    'M3 6.5c3-1.6 6-1.6 9 0v12.5c-3-1.6-6-1.6-9 0zM12 6.5c3-1.6 6-1.6 9 0v12.5c-3-1.6-6-1.6-9 0z',
  studyMiddlegame: 'M12 3v4M12 17v4M3 12h4M17 12h4M12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8z',
  studyEndgame: 'M8 20h8M9 20l1-7h4l1 7M10 13l-2-3h8l-2 3M12 4v4M10 6h4',
  studyTactics: 'M13 3L5 14h6l-1 7 8-11h-6z',
  tabBoard:
    'M6 4h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM12 4v16M4 12h16',
  /** U5 Mirror play actions: Take back (an arrow turning back, as drawn), Offer draw (= in a
   *  circle); Resign uses `flag`. */
  undo: 'M9 7L4 12l5 5M4 12h10a6 6 0 0 1 0 8',
  /** The chosen time in the U5 time sheet. */
  check: 'M5 12.5l4.5 4.5L19 7.5',
  draw: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM8.5 10h7M8.5 14h7',
  /** Two sliders: Settings at the top of Home (v6 drawing). */
  settings:
    'M4 7h9M19 7h1M4 17h1M11 17h9M18.4 7a2.4 2.4 0 1 0-4.8 0a2.4 2.4 0 1 0 4.8 0zM10.4 17a2.4 2.4 0 1 0-4.8 0a2.4 2.4 0 1 0 4.8 0z',
} as const;

export type IconName = keyof typeof ICON;
