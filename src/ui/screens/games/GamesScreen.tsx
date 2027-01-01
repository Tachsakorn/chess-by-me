import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { Link } from 'react-router';
import type { Color, GameRecord, TimeClass } from '@/contract';
import { useAnalysisQueue } from '@/ui/app/analysisQueue';
import { primaryAccount, useApp } from '@/ui/app/appStore';
import { reviewPath } from '@/ui/app/paths';
import { DEFAULT_PALETTE } from '@/ui/board/board';
import { MiniBoard } from '@/ui/board/MiniBoard';
import { Icon } from '@/ui/components/Icon';
import { Page } from '@/ui/components/Page';
import { LargeTitle } from '@/ui/components/LargeTitle';
import { TabBar } from '@/ui/components/TabBar';
import { Tabs } from '@/ui/components/Tabs';
import { useSwapMotion } from '@/ui/components/useSwapMotion';
import { usePageTitle } from '@/ui/app/pageTitle';
import { useMessages } from '@/ui/i18n/LanguageContext';
import {
  formatMonth,
  groupByTime,
  outcomeFor,
  sideAccuracy,
  timeClassOf,
  userSide,
} from '@/ui/model/games';
import { openingOf } from '@/ui/model/opening';
import { useGameText } from '@/ui/model/useGameText';
import { connectedAccounts, usernameFor } from '@/ui/model/accounts';
import { EmptyState } from '@/ui/components/EmptyState';
import styles from './GamesScreen.module.css';

/**
 * `others`: games opened from Search, a game link or pasted PGN (Fable review A6-06, owner
 * 2026-11-15). Walnut + Forest (owner, 2026-12-01): the time classes of the drawing, and Others.
 */
type Filter = 'all' | 'blitz' | 'rapid' | 'bullet' | 'others';
// Fastest first, as on Home (UX review 2026-12-11).
const SPEEDS: readonly Extract<Filter, TimeClass>[] = ['bullet', 'blitz', 'rapid'];
const PAGE = 20;
/** The summary card counts the user's newest games, as many as this. */
const LAST = 20;

/** Won, drawn and lost among the user's newest games, from the games already on the device. */
function lastResults(
  games: readonly GameRecord[],
  nameFor: (game: GameRecord) => string | null,
): { win: number; draw: number; loss: number } {
  const counts = { win: 0, draw: 0, loss: 0 };
  for (const game of games.slice(0, LAST)) {
    const name = nameFor(game);
    const outcome = name ? outcomeFor(game, name) : null;
    if (outcome) counts[outcome]++;
  }
  return counts;
}

export function GamesScreen() {
  const text = useMessages();
  usePageTitle(text.games.title);
  const { loaded, accounts, games, otherGames, refresh, failed, busy, refreshFromSite } = useApp();
  // Every site that failed asked the app to wait: say "try again in a moment" (HTTP 429).
  const onlyBusy = failed.length > 0 && failed.every((site) => busy.includes(site));
  const account = primaryAccount(accounts);
  const username = account?.username ?? '';
  const site = account?.source ?? 'lichess';
  // Both sites connected (owner, 2026-11-15): one list, each row says its site.
  const connected = connectedAccounts(accounts).map((a) => ({
    site: a.source,
    username: a.username,
  }));
  const both = connected.length > 1;
  // No account (a user who only pastes PGN, Fable review 1.1 B4-03): only the games opened.
  const noAccount = loaded && accounts === null;
  const [chosen, setFilter] = useState<Filter>('all');
  const filter: Filter = noAccount ? 'others' : chosen;
  const [shown, setShown] = useState(PAGE);
  const list = useRef<HTMLDivElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLElement>(null);
  const filterBar = useRef<HTMLDivElement>(null);
  useSwapMotion(filter, list);

  const others = filter === 'others';
  const filtered = others
    ? otherGames
    : filter === 'all'
      ? games
      : games.filter((game) => timeClassOf(game) === filter);
  const results = lastResults(games, (game) => usernameFor(game, accounts));
  const counted = results.win + results.draw + results.loss;
  const visible = filtered.slice(0, shown);
  const groups = groupByTime(visible, new Date());
  // Other games are on the device only: nothing to wait for once storage is read.
  const firstLoad =
    !loaded || (!others && games.length === 0 && refresh !== 'done' && refresh !== 'failed');

  // More rows when the end of the list comes into view (20 at a time).
  useEffect(() => {
    const target = end.current;
    if (!target || shown >= filtered.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setShown((n) => n + PAGE);
      },
      { rootMargin: '200px' },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [shown, filtered.length]);

  // The whole page scrolls (owner, 2026-12-11): the title and the filter stay pinned at the top.
  // How tall they are is measured, for where the filter pins and for how far the page keeps a
  // focused row clear of them.
  useLayoutEffect(() => {
    const header = head.current;
    const main = header?.parentElement;
    if (!header || !main) return;
    const root = document.documentElement;
    const measure = () => {
      const top = header.offsetHeight;
      main.style.setProperty('--games-head', `${top}px`);
      root.style.scrollPaddingTop = `${top + (filterBar.current?.offsetHeight ?? 0)}px`;
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(header);
    if (filterBar.current) observer.observe(filterBar.current);
    return () => {
      observer.disconnect();
      root.style.scrollPaddingTop = '';
    };
  }, [noAccount]);

  const choose = (next: Filter) => {
    setFilter(next);
    setShown(PAGE);
    // Another filter's list starts right under the pinned filter, as it starts at the top.
    const bar = filterBar.current;
    const box = list.current;
    if (!bar || !box) return;
    const start =
      box.getBoundingClientRect().top + window.scrollY - bar.getBoundingClientRect().bottom;
    if (window.scrollY > start) window.scrollTo({ top: Math.max(0, start) });
  };

  return (
    <Page mode="scroll" className={styles.page}>
      <header ref={head} className={styles.header}>
        <LargeTitle>{text.games.title}</LargeTitle>
        <p className={`${styles.sub} t-caption c-3`}>
          {noAccount ? (
            <Link viewTransition to="/connect" className="inline-action pressable">
              {text.games.connectLink}
            </Link>
          ) : onlyBusy ? (
            <>
              {`${both ? text.games.accountsLine(connected) : text.games.accountLine(site, username)} · `}
              {/* A real button (Fable review 1.1 B5-04): the update is asked for again. */}
              <button
                type="button"
                className="inline-action pressable"
                onClick={() => void refreshFromSite()}
              >
                {text.games.tryLater}
              </button>
            </>
          ) : both ? (
            failed.length > 0 ? (
              text.games.accountsLineFailed(connected, failed)
            ) : (
              text.games.accountsLine(connected)
            )
          ) : refresh === 'failed' ? (
            text.games.accountLineFailed(site, username)
          ) : (
            text.games.accountLine(site, username)
          )}
        </p>
      </header>
      {/* Under the title: on a wide screen two columns, Last 20 games | the filter and the list. */}
      <div className={styles.body}>
        {/* Last 20 games (Walnut + Forest, 2026-12-01): won, drawn and lost among the user's newest
          games on the device; not there without them. */}
        {!noAccount && !firstLoad && counted > 0 && (
          <section aria-labelledby="last-games" className={styles.summary}>
            <div className={styles.summaryHead}>
              <h2 id="last-games" className={styles.summaryTitle}>
                {text.games.lastGames(Math.min(games.length, LAST))}
              </h2>
            </div>
            <div aria-hidden="true" className={styles.summaryBar}>
              {results.win > 0 && <span className={styles.barWin} style={{ flex: results.win }} />}
              {results.draw > 0 && (
                <span className={styles.barDraw} style={{ flex: results.draw }} />
              )}
              {results.loss > 0 && (
                <span className={styles.barLoss} style={{ flex: results.loss }} />
              )}
            </div>
            <p className={`${styles.summaryCounts} tabular`}>
              <span className={styles.countWin}>{text.games.won(results.win)}</span>
              <span aria-hidden="true" className="c-3">
                ·
              </span>
              <span className="c-3">{text.games.drawn(results.draw)}</span>
              <span aria-hidden="true" className="c-3">
                ·
              </span>
              <span className={styles.countLoss}>{text.games.lost(results.loss)}</span>
            </p>
          </section>
        )}
        <div className={styles.column}>
          {/* Pills (as drawn): All, the three time classes, and Opened (owner, 2026-12-01; renamed
          from Others in the UX review, 2026-12-11). Pinned under the title. */}
          {!noAccount && (
            <div ref={filterBar} className={styles.filterBar}>
              <Tabs
                variant="pills"
                label={text.games.filterLabel}
                value={filter}
                onChange={choose}
                className={styles.filter}
                options={[
                  { value: 'all', label: text.games.filter.all, controls: 'games-list' },
                  ...SPEEDS.map((speed) => ({
                    value: speed,
                    label: text.timeClass[speed],
                    controls: 'games-list',
                  })),
                  { value: 'others', label: text.games.filter.others, controls: 'games-list' },
                ]}
              />
            </div>
          )}
          <div
            id="games-list"
            role={noAccount ? undefined : 'tabpanel'}
            ref={list}
            className={styles.list}
          >
            {firstLoad ? (
              <Skeleton />
            ) : others ? (
              filtered.length === 0 ? (
                <EmptyState title={text.games.noOthers} hint={text.games.noOthersHint} />
              ) : (
                <section>
                  <h2 className={styles.groupTitle}>{text.games.recentlyOpened}</h2>
                  <GameCard>
                    {visible.map((game) => (
                      <GameRow key={game.id} game={game} username={null} other />
                    ))}
                  </GameCard>
                </section>
              )
            ) : filtered.length === 0 ? (
              <EmptyState
                title={
                  games.length > 0
                    ? text.games.nothingHere(text.timeClass[filter as TimeClass])
                    : both
                      ? text.games.noGamesBoth
                      : text.games.noGames(site)
                }
                hint={games.length === 0 ? text.games.noGamesHint : undefined}
              />
            ) : (
              groups.map((group, index) => (
                <section key={group.id} className={index > 0 ? styles.laterGroup : undefined}>
                  <h2 className={styles.groupTitle}>
                    {group.key.kind === 'thisWeek'
                      ? text.games.thisWeek
                      : group.key.kind === 'lastWeek'
                        ? text.games.lastWeek
                        : formatMonth(group.key.date)}
                  </h2>
                  <GameCard>
                    {group.games.map((game) => (
                      <GameRow
                        key={game.id}
                        game={game}
                        username={usernameFor(game, accounts)}
                        showSite={both}
                      />
                    ))}
                  </GameCard>
                </section>
              ))
            )}
            <div ref={end} />
          </div>
        </div>
      </div>
      <TabBar />
    </Page>
  );
}

/** The games of a group (2026-12-05, after Home): one white inset group, rows split by hairlines. */
export function GameCard({ children }: { children: ReactNode }) {
  return <div className={`${styles.cards} stagger`}>{children}</div>;
}

/**
 * One game: the final position (the result from the user's side at its corner), the players, the
 * opening the site named, then a quiet line with the time class, the date and, once reviewed, the
 * accuracy; a chevron, or Analyze while there is no review yet. A row of its group (2026-12-05,
 * after Home), no longer a card of its own.
 */
export function GameRow({
  game,
  username,
  showSite = false,
  other = false,
}: {
  game: GameRecord;
  username: string | null;
  /** Name the game's site after the players, in small grey letters (both sites connected). */
  showSite?: boolean;
  /**
   * A game of other players (My Games › Others): the neutral chip, where it came from in the line
   * below, and both accuracies, since neither side is the user.
   */
  other?: boolean;
}) {
  const text = useMessages();
  const gameText = useGameText();
  const summary = useApp((state) => state.summaries[game.id]);
  const running = useAnalysisQueue((state) => state.running === game.id);
  const waiting = useAnalysisQueue((state) => state.waiting.includes(game.id));
  const percent = useAnalysisQueue((state) => (state.running === game.id ? state.percent : 0));
  const enqueue = useAnalysisQueue((state) => state.enqueue);
  const side = username ? userSide(game, username) : null;
  const outcome = username ? outcomeFor(game, username) : null;
  const shown = (value: number, of: Color) => sideAccuracy(value, game, of, text.game.noValue);
  const href = reviewPath(game.id);
  const timeClass = timeClassOf(game);
  const players = text.game.players(game.white.name, game.black.name);
  const date = gameText.date(game);
  const site =
    showSite && (game.source === 'lichess' || game.source === 'chesscom') ? game.source : null;
  // The line under the players. Only the opening's name is cut ("…"), never the time class or
  // the date; an other game says where it came from instead of the opening.
  // The line under the players: the opening and the date; an other game says where it came from.
  const parts: { text: string; cut: boolean }[] = (
    other
      ? [
          { text: text.games.from[game.source], cut: false },
          { text: date, cut: false },
        ]
      : [{ text: openingOf(game.pgn) ?? '', cut: true }]
  ).filter((part) => part.text !== '');
  const last = game.moves.at(-1);
  const final = last?.fenAfter ?? game.initialFen;
  const accuracy = summary
    ? other
      ? text.games.accuracyBoth(shown(summary.white, 'white'), shown(summary.black, 'black'))
      : text.games.accuracyChip(
          side === 'black' ? shown(summary.black, 'black') : shown(summary.white, 'white'),
        )
    : null;
  const meta = [
    timeClass ? { key: 'speed', text: text.timeClass[timeClass], mono: false } : null,
    !other && date ? { key: 'date', text: date, mono: true } : null,
    accuracy ? { key: 'accuracy', text: accuracy, mono: true } : null,
  ].filter((part) => part !== null);

  return (
    <div className={styles.row}>
      <Link viewTransition to={href} className={`${styles.rowLink} pressable`}>
        <span className={styles.thumbWrap}>
          <MiniBoard
            fen={final}
            lastMove={last?.uci ?? null}
            palette={DEFAULT_PALETTE}
            orientation={side ?? 'white'}
            className={styles.thumb}
          />
          <span aria-hidden="true" className={`${styles.corner} ${styles[outcome ?? 'none']}`}>
            {outcome ? text.game.outcomeLetter[outcome] : text.game.noValue}
          </span>
        </span>
        <span className={styles.rowText}>
          {outcome && <span className="visually-hidden">{text.game.outcome[outcome]}, </span>}
          {/* The user's own game (2026-12-05): "vs the opponent" with a square of the user's
              colour; someone else's game keeps both names. */}
          <span className={styles.titleLine}>
            {side && !other && (
              <span
                aria-hidden="true"
                className={side === 'white' ? styles.swatchWhite : styles.swatchBlack}
              />
            )}
            <span className={`${styles.ellipsis} ${styles.players}`}>
              {side && !other
                ? text.game.versus(side === 'white' ? game.black.name : game.white.name)
                : players}
              {side && !other && (
                <span className="visually-hidden">, {text.game.asColor(side)}</span>
              )}
            </span>
            {site && <span className={`${styles.site} t-caption c-3`}>{text.sites[site]}</span>}
          </span>
          {parts.length > 0 && (
            <span className={`${styles.second} t-caption c-3`}>
              {parts.map((part, i) => (
                <Fragment key={i}>
                  {i > 0 && <span className={styles.sep}>·</span>}
                  <span className={part.cut ? styles.ellipsis : styles.keep}>{part.text}</span>
                </Fragment>
              ))}
            </span>
          )}
          {/* Quiet meta, not pills (2026-12-05): the time class, then the date and the accuracy
              in the notation face. An other game has its date in the line above already. */}
          {meta.length > 0 && (
            <span className={`${styles.meta} t-caption c-3`}>
              {meta.map((part, i) => (
                <Fragment key={part.key}>
                  {i > 0 && <span className={styles.sep}>·</span>}
                  <span className={part.mono ? `${styles.mono} tabular` : undefined}>
                    {part.text}
                  </span>
                </Fragment>
              ))}
            </span>
          )}
        </span>
      </Link>
      {summary ? (
        <Icon name="chevron" size={18} stroke={2.2} className={`${styles.chevron} c-3`} />
      ) : (
        <button
          type="button"
          className={`${styles.analyze} t-label tabular pressable`}
          disabled={running || waiting}
          // While it runs the button fills as the analysis goes (GamesScreen.module.css).
          data-running={running ? '' : undefined}
          style={running ? ({ '--analyse-done': `${percent}%` } as CSSProperties) : undefined}
          aria-label={
            running || waiting
              ? undefined
              : text.games.analyzeGame(
                  other ? players : text.games.meta(gameText.opponent(game, username), date),
                )
          }
          onClick={() => enqueue(game)}
        >
          {running
            ? text.games.analyzing(percent)
            : waiting
              ? text.games.waiting
              : text.games.analyze}
        </button>
      )}
    </div>
  );
}

function Skeleton() {
  return (
    <div aria-hidden="true" className={styles.cards}>
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className={styles.row}>
          <span className={styles.skelThumb} />
          <span className={styles.skelText}>
            <span className={styles.skelLine} />
            <span className={`${styles.skelLine} ${styles.skelShort}`} />
          </span>
        </div>
      ))}
    </div>
  );
}
