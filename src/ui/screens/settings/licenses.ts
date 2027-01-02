/**
 * What the app ships and under which licence (Settings › Open-source licenses), from
 * docs/STACK.md. Keep in step with it when a dependency, font or piece set is added. The full
 * licence texts and copyright notices are in THIRD-PARTY-NOTICES.txt, written by the build
 * (scripts/third-party-notices.mjs) and linked from the same page.
 */
/** `href`: the licence text of an item that is not a package (served from public/licenses/). */
export const LICENSES: { name: string; license: string; href?: string }[] = [
  { name: 'React, React DOM, Scheduler', license: 'MIT' },
  { name: 'React Router', license: 'MIT' },
  { name: 'route-pattern, cookie-es', license: 'MIT' },
  { name: 'Zustand', license: 'MIT' },
  { name: 'idb', license: 'ISC' },
  { name: 'Fraunces (titles) · The Fraunces Project Authors', license: 'OFL-1.1' },
  // The badge marks are drawings of Inter's outlines, not the font (owner, 2026-12-08).
  {
    name: 'Inter (badge marks) · The Inter Project Authors',
    license: 'OFL-1.1',
    href: '/licenses/inter.txt',
  },
  { name: 'chess.js', license: 'BSD-2-Clause' },
  { name: 'Chessground', license: 'GPL-3.0' },
  { name: 'Stockfish 17.1', license: 'GPL-3.0' },
  {
    name: 'cburnett pieces · Colin M.L. Burnett',
    license: 'GPL-2.0+',
    href: '/licenses/cburnett.txt',
  },
  { name: 'WintrChess (move labels)', license: 'GPL-3.0' },
  { name: 'Lichess (accuracy method)', license: '' },
  { name: 'Lichess chess-openings', license: 'CC0-1.0' },
  { name: 'Lichess puzzle database', license: 'CC0-1.0' },
  { name: 'Lichess–Chess.com rating conversion · Théophile Wallez', license: 'CC-BY-4.0' },
];
