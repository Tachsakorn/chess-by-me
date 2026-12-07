/**
 * Development page: mockups of the Study screens for the owner to choose from (R2 Task 6). Built
 * from the app's own tokens and pieces (white groups, buttons, MiniBoard, the tab bar's styles),
 * with the puzzles the real selection rules pick from the three real-game fixtures. Served only by
 * the dev server (http://localhost:5173/dev/study-mockup/); never part of the build, and nothing in
 * src/ imports it. Nothing here is the Study screen itself: that is built after the owner chooses.
 *
 * Query:
 *   view=hub|hubA|hubB|puzzle   which mockup (default hub: the owner's choice, 2026-12-07)
 *   state=loading|no-games|no-puzzles|filled   the hub's state (default filled)
 *   stage=find|wrong|good|playing|proved       the puzzle's stage (default find)
 *   theme=dark              the dark theme
 */
import { StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { createMemoryRouter, RouterProvider } from 'react-router';
import type { GameAnalysis, GameRecord, MoveCategory } from '@/contract';
import '@/styles/tokens.css';
import '@/styles/tokens-dark.css';
import '@/styles/base.css';
import '@/styles/fonts.css';
import '@/styles/board.css';
import { findStudyPuzzles, type StudyCategory, type StudyPuzzle } from '@/analysis/study';
import { MiniBoard } from '@/ui/board/MiniBoard';
import { BackButton } from '@/ui/components/BackButton';
import { Group } from '@/ui/components/GroupedList';
import { Icon } from '@/ui/components/Icon';
import { LargeTitle } from '@/ui/components/LargeTitle';
import floating from '@/ui/components/FloatingBar.module.css';
import tabStyles from '@/ui/components/TabBar.module.css';
import rail from '@/ui/components/SideRail.module.css';
import { badgeFor } from '@/ui/review/badge';
import { ListBadge } from '@/ui/review/ReviewPanels';
import './mockup.css';

const params = new URLSearchParams(location.search);
const view = params.get('view') ?? 'hub';
const hubState = params.get('state') ?? 'filled';
const stage = params.get('stage') ?? 'find';
if (params.get('theme') === 'dark') document.documentElement.dataset.theme = 'dark';

// The real fixtures, read by the real selection rules (src/analysis/study/select.ts).
const USER = 'ni5hu';
const games = import.meta.glob<{ default: GameRecord }>('../../fixtures/*/game.json', {
  eager: true,
});
const analyses = import.meta.glob<{ default: GameAnalysis }>(
  '../../fixtures/*/analysis-lite.json',
  { eager: true },
);
const records = new Map<string, GameRecord>();
const sources = Object.entries(games).flatMap(([path, module]) => {
  const analysis = analyses[path.replace('game.json', 'analysis-lite.json')]?.default;
  const game = module.default;
  records.set(game.id, game);
  if (!analysis) return [];
  const userColor =
    game.white.name.toLowerCase() === USER ? ('white' as const) : ('black' as const);
  return [{ game, analysis, userColor }];
});
const analysed = sources.length;
const puzzles = findStudyPuzzles(sources).filter((p) => !p.lowTime);
const reviews = new Map(sources.map((s) => [s.game.id, s.analysis]));

/** Mockup-only line icons in the app's stroke style (the real ones join icons.ts in Task 7). */
const PATHS = {
  study: 'M2.5 9.5L12 5l9.5 4.5L12 14zM6.5 11.5v4.5c3 2.4 8 2.4 11 0v-4.5M21.5 9.5v5',
  opening:
    'M3 6.5c3-1.6 6-1.6 9 0v12.5c-3-1.6-6-1.6-9 0zM12 6.5c3-1.6 6-1.6 9 0v12.5c-3-1.6-6-1.6-9 0z',
  middlegame: 'M12 3v4M12 17v4M3 12h4M17 12h4M12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8z',
  endgame: 'M8 20h8M9 20l1-7h4l1 7M10 13l-2-3h8l-2 3M12 4v4M10 6h4',
  tactics: 'M13 3L5 14h6l-1 7 8-11h-6z',
} as const;

function Glyph({
  name,
  size = 20,
  stroke = 2.2,
}: {
  name: keyof typeof PATHS;
  size?: number;
  stroke?: number;
}) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}

const TOPICS: { key: StudyCategory; name: string; note: string }[] = [
  { key: 'opening', name: 'Opening', note: 'Mistakes in the first moves' },
  { key: 'middlegame', name: 'Middlegame', note: 'Plans and pieces in the middle' },
  { key: 'endgame', name: 'Endgame', note: 'Few pieces left' },
  { key: 'tactics', name: 'Tactics', note: 'A shot you missed' },
];
const count = (key: StudyCategory) => puzzles.filter((p) => p.category === key).length;

const TIME_WORD: Record<string, string> = {
  bullet: 'bullet',
  blitz: 'blitz',
  rapid: 'rapid',
  classical: 'classical',
  daily: 'daily',
};

function opponentOf(puzzle: StudyPuzzle): string {
  const game = records.get(puzzle.gameId)!;
  return puzzle.color === 'white' ? game.black.name : game.white.name;
}
function dateOf(puzzle: StudyPuzzle): string {
  return puzzle.playedAt
    ? new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', year: 'numeric' }).format(
        new Date(puzzle.playedAt),
      )
    : '';
}
function fromLine(puzzle: StudyPuzzle): string {
  const time = puzzle.timeClass ? `${TIME_WORD[puzzle.timeClass] ?? puzzle.timeClass} ` : '';
  return `From your ${time}game vs ${opponentOf(puzzle)}`;
}
function boardOf(puzzle: StudyPuzzle) {
  const game = records.get(puzzle.gameId)!;
  const move = game.moves[puzzle.ply - 1]!;
  const before = game.moves[puzzle.ply - 2];
  return { fen: move.fenBefore, lastMove: before?.uci ?? null, played: move };
}
const side = (puzzle: StudyPuzzle) => (puzzle.color === 'white' ? 'White' : 'Black');

/** The five-item menu as proposed: the tab bar below 1024px, the side rail from 1024px. */
function Menu({ chosen, tabBar = true }: { chosen: 'study'; tabBar?: boolean }) {
  const items: { key: string; label: string; icon?: Parameters<typeof Icon>[0]['name'] }[] = [
    { key: 'home', label: 'Home', icon: 'home' },
    { key: 'games', label: 'Games', icon: 'tabGames' },
    { key: 'study', label: 'Study' },
    { key: 'mirror', label: 'Mirror', icon: 'tabMirror' },
    { key: 'board', label: 'Board', icon: 'tabBoard' },
  ];
  const iconOf = (item: (typeof items)[number], size: number, on: boolean) =>
    item.icon ? (
      <Icon name={item.icon} size={size} stroke={on ? 2.4 : 2} />
    ) : (
      <Glyph name="study" size={size} stroke={on ? 2.4 : 2} />
    );
  return (
    <>
      {tabBar && (
        <nav
          aria-label="Main menu"
          className={`${floating.capsule} ${tabStyles.bar} mock-tabbar`}
          data-mock="tabbar"
        >
          {items.map((item) => {
            const on = item.key === chosen;
            return (
              <a
                key={item.key}
                href="#"
                aria-current={on ? 'page' : undefined}
                className={`${tabStyles.tab} pressable${on ? ` ${tabStyles.on}` : ''}`}
                data-mock="tab"
              >
                {iconOf(item, 25, on)}
                <span className="t-tab">{item.label}</span>
              </a>
            );
          })}
        </nav>
      )}
      <nav aria-label="Main menu" className={rail.rail}>
        <p className={rail.mark} role="img" aria-label="Chess by me">
          c<span className={rail.dot}>.</span>
        </p>
        {items.map((item) => {
          const on = item.key === chosen;
          return (
            <a
              key={item.key}
              href="#"
              aria-current={on ? 'page' : undefined}
              className={`${rail.item} pressable${on ? ` ${rail.on}` : ''}`}
            >
              {iconOf(item, 22, on)}
              <span className="t-tab">{item.label}</span>
            </a>
          );
        })}
      </nav>
    </>
  );
}

function HubFrame({ children }: { children: ReactNode }) {
  return (
    <div className={`mock-room ${rail.room}`}>
      <main className="mock-hub">
        <header className="mock-header">
          <LargeTitle>Study</LargeTitle>
          <p className="t-body c-2 mock-lede">Puzzles from the mistakes in your own games.</p>
        </header>
        <div className="mock-hub-body">{children}</div>
      </main>
      <Menu chosen="study" />
    </div>
  );
}

function Empty({ kind }: { kind: 'no-games' | 'no-puzzles' }) {
  return (
    <div className="mock-group mock-empty">
      <Glyph name="study" size={28} />
      <p className="mock-empty-title">
        {kind === 'no-games' ? 'Your course starts here' : 'No clear mistakes yet'}
      </p>
      <p className="t-caption c-3">
        {kind === 'no-games'
          ? 'Analyze a few of your games and the moves you can improve become puzzles.'
          : 'Your analysed games have no clear mistakes to practise. Analyze more games to add puzzles.'}
      </p>
      <button type="button" className="btn-primary mock-wide">
        Go to My Games
      </button>
    </div>
  );
}

function Skeleton({ rows }: { rows: number }) {
  return (
    <div className="mock-group mock-pad">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="mock-skel-row">
          <span className="mock-skel-chip" />
          <span className="mock-skel-lines">
            <span className="mock-skel-line" />
            <span className="mock-skel-line mock-skel-short" />
          </span>
        </div>
      ))}
    </div>
  );
}

function summary() {
  return `${puzzles.length} puzzles from ${analysed} analysed games`;
}

/** Direction A: one list of topics, with one button that starts the next puzzle. */
function HubA() {
  if (hubState === 'loading')
    return (
      <HubFrame>
        <Skeleton rows={4} />
      </HubFrame>
    );
  if (hubState === 'no-games' || hubState === 'no-puzzles')
    return (
      <HubFrame>
        <Empty kind={hubState} />
      </HubFrame>
    );
  return (
    <HubFrame>
      <div className="mock-start">
        <p className="t-caption c-2 tabular">{summary()}</p>
        <button type="button" className="btn-primary mock-wide">
          Start
        </button>
      </div>
      <Group title="Topics" className="mock-section">
        {TOPICS.map((topic) => {
          const n = count(topic.key);
          return (
            <div key={topic.key} className="mock-topic-row">
              <span className="icon-chip icon-chip-sm" aria-hidden="true">
                <Glyph name={topic.key} />
              </span>
              <span className="mock-topic-text">
                <span className="t-row">{topic.name}</span>
                <span className="t-caption c-3">{n === 0 ? 'None yet' : topic.note}</span>
              </span>
              <span className="t-row c-3 tabular">{n}</span>
              {n > 0 && <Icon name="chevron" size={14} stroke={3} className="mock-chevron" />}
            </div>
          );
        })}
      </Group>
    </HubFrame>
  );
}

/** Direction B: the next puzzle as a card with its board, then the topics as four tiles. */
function HubB() {
  if (hubState === 'loading')
    return (
      <HubFrame>
        <section className="mock-section">
          <div className="mock-group mock-next">
            <span className="mock-skel-board" />
            <span className="mock-skel-lines">
              <span className="mock-skel-line" />
              <span className="mock-skel-line mock-skel-short" />
            </span>
          </div>
        </section>
        <section className="mock-section">
          <div className="mock-tiles">
            {TOPICS.map((t) => (
              <div key={t.key} className="mock-group mock-tile mock-skel-tile" />
            ))}
          </div>
        </section>
      </HubFrame>
    );
  if (hubState === 'no-games' || hubState === 'no-puzzles')
    return (
      <HubFrame>
        <Empty kind={hubState} />
      </HubFrame>
    );
  const next = puzzles[0]!;
  const board = boardOf(next);
  return (
    <HubFrame>
      <section className="mock-section">
        <h2 className="mock-group-title">Next puzzle</h2>
        <div className="mock-group mock-next">
          <MiniBoard
            fen={board.fen}
            lastMove={board.lastMove}
            palette="wood"
            orientation={next.color}
            className="mock-next-board"
          />
          <div className="mock-next-text">
            <p className="t-caption c-2">
              {TOPICS.find((t) => t.key === next.category)!.name} · {dateOf(next)}
            </p>
            <p className="mock-next-title">Find a better move for {side(next)}</p>
            <p className="t-caption c-3">{fromLine(next)}</p>
          </div>
          <button type="button" className="btn-primary mock-next-button">
            Start
          </button>
        </div>
      </section>
      <section className="mock-section">
        <h2 className="mock-group-title">By topic</h2>
        <div className="mock-tiles">
          {TOPICS.map((topic) => {
            const n = count(topic.key);
            return (
              <button
                key={topic.key}
                type="button"
                className="mock-group mock-tile pressable"
                disabled={n === 0}
              >
                <span className="icon-chip icon-chip-sm" aria-hidden="true">
                  <Glyph name={topic.key} />
                </span>
                <span className="t-row">{topic.name}</span>
                <span className="t-caption c-3 tabular">
                  {n === 0 ? 'None yet' : `${n} ${n === 1 ? 'puzzle' : 'puzzles'}`}
                </span>
              </button>
            );
          })}
        </div>
      </section>
      <p className="t-caption c-3 mock-foot tabular">{summary()}</p>
    </HubFrame>
  );
}

/**
 * The owner's choice (2026-12-07): B's Next puzzle card on top, then A's topic list (rows as in
 * Settings and Mirror; a topic with none yet is not tappable). Wide screens: card | list.
 */
function Hub() {
  if (hubState === 'loading')
    return (
      <HubFrame>
        <section className="mock-section">
          <div className="mock-group mock-next">
            <span className="mock-skel-board" />
            <span className="mock-skel-lines">
              <span className="mock-skel-line" />
              <span className="mock-skel-line mock-skel-short" />
            </span>
          </div>
        </section>
        <section className="mock-section">
          <Skeleton rows={4} />
        </section>
      </HubFrame>
    );
  if (hubState === 'no-games' || hubState === 'no-puzzles')
    return (
      <HubFrame>
        <Empty kind={hubState} />
      </HubFrame>
    );
  const next = puzzles[0]!;
  const board = boardOf(next);
  return (
    <HubFrame>
      <section className="mock-section">
        <h2 className="mock-group-title">Next puzzle</h2>
        <div className="mock-group mock-next">
          <MiniBoard
            fen={board.fen}
            lastMove={board.lastMove}
            palette="wood"
            orientation={next.color}
            className="mock-next-board"
          />
          <div className="mock-next-text">
            <p className="t-caption c-2">
              {TOPICS.find((t) => t.key === next.category)!.name} · {dateOf(next)}
            </p>
            <p className="mock-next-title">Find a better move for {side(next)}</p>
            <p className="t-caption c-3">{fromLine(next)}</p>
          </div>
          <button type="button" className="btn-primary mock-next-button">
            Start
          </button>
        </div>
      </section>
      <Group title="Topics" className="mock-section">
        {TOPICS.map((topic) => {
          const n = count(topic.key);
          const Row = n > 0 ? 'button' : 'div';
          return (
            <Row
              key={topic.key}
              {...(n > 0 ? { type: 'button' as const } : {})}
              className={`mock-topic-row${n > 0 ? ' pressable mock-topic-button' : ''}`}
            >
              <span className="icon-chip icon-chip-sm" aria-hidden="true">
                <Glyph name={topic.key} />
              </span>
              <span className="mock-topic-text">
                <span className="t-row">{topic.name}</span>
                <span className="t-caption c-3">{n === 0 ? 'None yet' : topic.note}</span>
              </span>
              {n > 0 && <span className="t-row c-3 tabular">{n}</span>}
              {n > 0 && <Icon name="chevron" size={14} stroke={3} className="mock-chevron" />}
            </Row>
          );
        })}
      </Group>
      <p className="t-caption c-3 mock-foot tabular">{summary()}</p>
    </HubFrame>
  );
}

const STAGE_CARD: Record<
  string,
  (
    p: StudyPuzzle,
    best: string | null,
    played: string,
  ) => {
    category: MoveCategory | null;
    title: string;
    line: string;
    buttons: { label: string; primary?: boolean }[];
    counter?: string;
  }
> = {
  find: (p, _best, played) => ({
    category: null,
    title: `Find a better move for ${side(p)}`,
    line: `You played ${played} here. ${fromLine(p)}.`,
    buttons: [{ label: 'Show answer' }],
  }),
  wrong: (_p, _best, played) => ({
    category: 'blunder',
    title: `${played} is a blunder`,
    line: 'The same move as in your game. Look again.',
    buttons: [{ label: 'Show answer' }, { label: 'Try again', primary: true }],
  }),
  good: () => ({
    category: 'good',
    title: 'Playable, but there is better',
    line: 'Your move is good. One move here is clearly stronger.',
    buttons: [{ label: 'Show answer' }, { label: 'Try again', primary: true }],
  }),
  playing: (_p, best) => ({
    category: 'best',
    title: `${best ?? 'The move'} is best`,
    line: 'Now keep the advantage against the best replies.',
    buttons: [],
    counter: 'Move 1 of 3',
  }),
  proved: (_p, best) => ({
    category: 'best',
    title: 'Proved',
    line: `You found ${best ?? 'the move'} and kept the advantage for 3 moves.`,
    buttons: [{ label: 'Next puzzle', primary: true }],
  }),
};

function Puzzle() {
  const puzzle =
    puzzles.find((p) => p.category === 'opening' && p.label === 'blunder') ?? puzzles[0]!;
  const board = boardOf(puzzle);
  const review = reviews.get(puzzle.gameId)!.moves[puzzle.ply - 1]!;
  const index = puzzles.filter((p) => p.category === puzzle.category).indexOf(puzzle) + 1;
  const total = count(puzzle.category);
  const card = (STAGE_CARD[stage] ?? STAGE_CARD.find!)(
    puzzle,
    review.best?.san ?? null,
    board.played.san,
  );
  const badge = card.category ? badgeFor(card.category) : null;
  return (
    <div className={`mock-room ${rail.room}`}>
      <main className="mock-puzzle">
        <div className="mock-sidebg" aria-hidden="true" />
        <header className="mock-nav">
          <BackButton />
          <h1 className="t-nav-title">
            {TOPICS.find((t) => t.key === puzzle.category)!.name}
            <span className="c-3 tabular">
              {' '}
              · {index} of {total}
            </span>
          </h1>
        </header>
        <div className="mock-group mock-result">
          <div className="mock-result-head">
            {badge && <ListBadge badge={badge} className="mock-result-badge" />}
            <p className="mock-result-title">{card.title}</p>
            {card.counter && (
              <span className="t-caption c-2 tabular mock-counter">{card.counter}</span>
            )}
          </div>
          <p className="t-body c-2 mock-result-line">{card.line}</p>
        </div>
        <div className="mock-boardwrap">
          <MiniBoard
            fen={board.fen}
            lastMove={board.lastMove}
            palette="wood"
            orientation={puzzle.color}
            className="mock-board"
          />
        </div>
        <div className="mock-actions">
          {card.buttons.map((button) => (
            <button
              key={button.label}
              type="button"
              className={button.primary ? 'btn-primary' : 'btn-secondary'}
            >
              {button.label}
            </button>
          ))}
        </div>
      </main>
      {/* a task screen: no tab bar on a phone, the rail on a big screen (as the review) */}
      <Menu chosen="study" tabBar={false} />
    </div>
  );
}

const screens: Record<string, () => ReactNode> = {
  hub: Hub,
  hubA: HubA,
  hubB: HubB,
  puzzle: Puzzle,
};
const Screen = screens[view] ?? Hub;
const router = createMemoryRouter([{ path: '*', element: <Screen /> }]);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
