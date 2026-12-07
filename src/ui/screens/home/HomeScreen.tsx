import { useEffect, useState, type CSSProperties } from 'react';
import { Link } from 'react-router';
import type { GameAnalysis, GameRecord } from '@/contract';

import { RATED_CLASSES, type AccountSource } from '@/data/ratings';
import { useApp } from '@/ui/app/appStore';
import { MiniBoard } from '@/ui/board/MiniBoard';
import { DEFAULT_PALETTE } from '@/ui/board/board';
import { Icon } from '@/ui/components/Icon';
import { Page } from '@/ui/components/Page';
import { LargeTitle } from '@/ui/components/LargeTitle';
import { TabBar } from '@/ui/components/TabBar';
import { useMessages } from '@/ui/i18n/LanguageContext';
import {
  finalPosition,
  sideAccuracy,
  formatShortDate,
  moveLabel,
  outcomeFor,
  pickContinue,
  positionAt,
  timeClassOf,
  userSide,
  type ContinueCard,
} from '@/ui/model/games';
import { connectedAccounts, usernameFor } from '@/ui/model/accounts';
import { reviewPath } from '@/ui/app/paths';
import { loadCurrentAnalysis, peekCurrentAnalysis } from '@/ui/app/savedAnalysis';
import { openingOf } from '@/ui/model/opening';
import { ResultChip } from '@/ui/components/ResultChip';
import { EmptyState } from '@/ui/components/EmptyState';
import { CountFigure } from '@/ui/components/CountFigure';
import { stateFromAnalysis } from '@/ui/review/analysisState';
import { keyMoments } from '@/ui/review/panel';
import { HomeGraph } from './HomeGraph';
import { chipColors, markShape } from './graphMarks';
import styles from './HomeScreen.module.css';

export function HomeScreen() {
  const text = useMessages();
  const {
    accounts,
    games,
    summaries,
    progress,
    ratings,
    ratingsSite,
    setRatingsSite,
    failed,
    busy,
    loaded,
    refresh,
  } = useApp();
  const list = connectedAccounts(accounts);
  // Whose ratings are shown; with both sites connected a tap switches (owner, 2026-11-15).
  const site = ratingsSite ?? list[0]?.source ?? 'lichess';
  const username = accounts?.[site] ?? '';
  const other = list.find((a) => a.source !== site)?.source ?? null;
  const shownRatings = ratings[site] ?? null;
  // A failed update, or the site asking the app to wait (HTTP 429): the line under the ratings
  // keeps only the account, and the banner under it says what happened, with Retry.
  const problem = busy.includes(site) ? 'busy' : failed.includes(site) ? 'failed' : null;
  const card = pickContinue(games, new Set(Object.keys(summaries)), progress);
  const recent = games.slice(0, 3);
  // No games once the first update is over (as My Games decides it): the same empty group as My
  // Games, under Home's Recent games heading, with the next step.
  const noGames = loaded && games.length === 0 && (refresh === 'done' || refresh === 'failed');
  // The account button of the large-title row (Apple apps): the first letter of the account, or
  // the gear when no account is connected.
  const initial = (list[0] ? (accounts?.[list[0].source] ?? '') : '').slice(0, 1);

  return (
    <Page mode="scrollWhenShort" className={styles.page}>
      {/* Direction C (2026-12-05): the large title and the account button that opens Settings.
          The Mirror card left Home: Mirror is a tab of its own. */}
      <header className={styles.header}>
        <LargeTitle>{text.home.title}</LargeTitle>
        <Link
          viewTransition
          to="/settings"
          aria-label={text.nav.settings}
          className={`${styles.account} pressable tap-area`}
        >
          {initial ? (
            <span aria-hidden="true">{initial}</span>
          ) : (
            <Icon name="settings" size={20} stroke={2.2} />
          )}
        </Link>
      </header>

      {/* One column on phones and portrait iPads; from 1024px wide, Continue on the left and the
          ratings and recent games beside it, so a wide screen is not one narrow strip. */}
      <div className={styles.columns}>
        {card && <ContinueSection key={`${card.game.id}:${card.kind}`} card={card} />}

        <div className={styles.side}>
          {/* The changes say what they compare to: Lichess gives the change over the last twelve
              games, Chess.com none, so the app compares with the previous visit. */}
          <div className={styles.sectionHead}>
            <h2 className={styles.sectionTitleInline}>{text.home.ratings}</h2>
            <span className={`${styles.small} c-3`}>{text.home.ratingsChangeBase(site)}</span>
          </div>

          {/* Both sites connected: the bar and the line under it switch the site; the bar dims
          while either is pressed (owner, 2026-11-15). */}
          <div className={other ? styles.ratingsBlock : undefined}>
            <section
              aria-label={text.home.ratingsLabel(site)}
              className={`${styles.ratings} ${other ? styles.switchable : ''}`}
            >
              {RATED_CLASSES.map((speed) => {
                const entry = shownRatings?.[speed];
                const change = entry?.rating != null ? entry.change : null;
                const tone =
                  change == null || change === 0 ? 'c-3' : change > 0 ? styles.up : styles.down;
                return (
                  <div key={speed} className={styles.rating}>
                    <p className={`${styles.small} c-3`}>{text.timeClass[speed]}</p>
                    {/* The rating counts up from where it stood before its change. */}
                    <p className={`${styles.figure} tabular`}>
                      <CountFigure
                        text={entry?.rating != null ? String(entry.rating) : text.game.noValue}
                        from={entry?.rating != null ? entry.rating - (change ?? 0) : undefined}
                      />
                    </p>
                    <p className={`${styles.small} ${styles.mono} tabular ${tone}`}>
                      {change == null || change === 0 ? (
                        text.game.noValue
                      ) : (
                        <>
                          <span aria-hidden="true">
                            {change > 0 ? '▲' : '▼'} {Math.abs(change)}
                          </span>
                          <span className="visually-hidden">
                            {change > 0
                              ? text.home.ratingUp(change)
                              : text.home.ratingDown(-change)}
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                );
              })}
              {other && (
                // Laid over the whole bar, so the ratings under it are still read out.
                <button
                  type="button"
                  aria-label={text.home.ratingsSwitch(site, other)}
                  className={styles.switch}
                  onClick={() => setRatingsSite(other)}
                />
              )}
            </section>
            {other ? (
              // Tappable too; the button on the bar is the one for the keyboard and screen readers,
              // so this line stays plain text for them.
              <p
                className={`${styles.accountLine} ${styles.lineSwitch} t-caption c-3`}
                onClick={() => setRatingsSite(other)}
              >
                {text.sites[site]}
                <Icon name="swap" size={13} stroke={2} className={styles.swapIcon} />
                {problem
                  ? text.home.accountOnlyAfterSite(username)
                  : text.home.accountLineAfterSite(username, text.home.updates)}
              </p>
            ) : (
              <p className={`${styles.accountLine} t-caption c-3`}>
                {problem
                  ? text.home.accountOnly(site, username)
                  : text.home.accountLine(site, username, text.home.updates)}
              </p>
            )}
            {problem && <SyncBanner site={site} problem={problem} />}
          </div>

          {recent.length > 0 ? (
            <RecentGames games={recent} />
          ) : (
            noGames && (
              <section>
                <div className={styles.recentHead}>
                  <h2 className={styles.sectionTitleInline}>{text.home.recentGames}</h2>
                </div>
                <div className={styles.noGames}>
                  <EmptyState
                    title={text.games.noGames}
                    hint={
                      list.length > 1 ? text.games.noGamesHintBoth : text.games.noGamesHint(site)
                    }
                  />
                </div>
              </section>
            )
          )}
        </div>
      </div>
      <TabBar />
    </Page>
  );
}

/**
 * Recent games (v6): one ledge card of rows split by a 1.5 line, each a W/L/D chip in the result's
 * colours, the players 15/700, the opening the site named and the date, and a chevron. Board's
 * "Recently reviewed" is the same card with its own title and no "See all" (2026-12-01).
 */
export function RecentGames({
  games,
  title,
  seeAll = true,
}: {
  games: readonly GameRecord[];
  title?: string;
  seeAll?: boolean;
}) {
  const text = useMessages();
  const accounts = useApp((s) => s.accounts);
  return (
    <section>
      <div className={styles.recentHead}>
        <h2 className={styles.sectionTitleInline}>{title ?? text.home.recentGames}</h2>
        {seeAll && (
          <Link
            viewTransition
            to="/games"
            aria-label={text.home.seeAllLabel}
            className={`${styles.seeAll} tap-area`}
          >
            {text.home.seeAll}
            <Icon name="chevron" size={16} stroke={2.4} className={styles.seeAllChevron} />
          </Link>
        )}
      </div>
      <ul className={`${styles.recent} stagger`}>
        {games.map((game) => {
          const username = usernameFor(game, accounts);
          const found = username ? outcomeFor(game, username) : null;
          const side = username ? userSide(game, username) : null;
          const opening = openingOf(game.pgn);
          const date = formatShortDate(game.playedAt) || null;
          return (
            <li key={game.id}>
              <Link
                viewTransition
                to={reviewPath(game.id)}
                className={`${styles.recentRow} pressable`}
              >
                {/* The user's own game (2026-12-05, as chess.com and Lichess): the result read
                    first, "vs the opponent" with a square of the user's colour, and the W/L/D
                    chip at the end of the row. Someone else's game keeps both names. */}
                {found && <span className="visually-hidden">{text.game.outcome[found]}, </span>}
                <span className={styles.recentText}>
                  <span className={styles.recentTitleLine}>
                    {side && (
                      <span
                        aria-hidden="true"
                        className={side === 'white' ? styles.swatchWhite : styles.swatchBlack}
                      />
                    )}
                    <span className={`${styles.ellipsis} ${styles.recentTitle}`}>
                      {side
                        ? text.game.versus(side === 'white' ? game.black.name : game.white.name)
                        : text.game.players(game.white.name, game.black.name)}
                      {side && <span className="visually-hidden">, {text.game.asColor(side)}</span>}
                    </span>
                  </span>
                  {/* A long opening name is cut, never the date after it. */}
                  {(opening || date) && (
                    <span className={`${styles.second} t-caption c-3`}>
                      {opening && <span className={styles.ellipsis}>{opening}</span>}
                      {opening && date && <span className={styles.sep}>·</span>}
                      {date && <span className={styles.date}>{date}</span>}
                    </span>
                  )}
                </span>
                <ResultChip outcome={found} spoken={false} />
                <Icon
                  name="chevron"
                  size={18}
                  stroke={2.2}
                  className={`${styles.rowChevron} c-3`}
                />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * The sync banner (2026-12-06): the update failed, or the site asked the app to wait. A quiet
 * amber band under the ratings with a warning sign, what happened (the saved data is still
 * shown), and Retry, which asks the site again (Fable review 1.1 B5-04). While the update runs
 * Retry reads "Updating…" and waits. Read out when it appears.
 */
function SyncBanner({ site, problem }: { site: AccountSource; problem: 'busy' | 'failed' }) {
  const text = useMessages();
  const refresh = useApp((s) => s.refreshFromSite);
  const running = useApp((s) => s.refresh === 'loading');
  return (
    <div role="status" className={`${styles.syncBanner} appear`}>
      <Icon name="warning" size={18} stroke={2} className={styles.syncIcon} />
      <p className={styles.syncText}>
        {problem === 'busy' ? text.home.syncBusy(site) : text.home.syncFailed(site)}
      </p>
      <button
        type="button"
        aria-label={running ? text.home.retrying : text.home.retryLabel(site)}
        disabled={running}
        className={`${styles.syncRetry} pressable`}
        onClick={() => void refresh()}
      >
        {running ? text.home.retrying : text.home.retry}
      </button>
    </div>
  );
}

/**
 * Continue (direction C, 2026-12-05), the first thing on Home as in Apple's Books: one white
 * group with the game's line, a headline that says how it ended, where the user stopped, the
 * evaluation graph with the turning points (the same ones as the review's Summary), their chips,
 * the accuracies and the screen's one prominent button. Before the analysis is there (or for a
 * game not analysed yet) the final position stands where the graph goes.
 */
function ContinueSection({ card }: { card: ContinueCard }) {
  const text = useMessages();
  const summary = useApp((state) => state.summaries[card.game.id]);
  const accounts = useApp((state) => state.accounts);
  const [analysis, setAnalysis] = useState<GameAnalysis | null>(null);
  const { game } = card;
  // Which side the user played, if this is their game: the headline and the accuracies speak to
  // them ("You lost by checkmate", "You 88.5").
  const username = usernameFor(game, accounts);
  const you = username ? userSide(game, username) : null;

  // The graph, the turning points and the mark after the paused move ("d5?!") come from the
  // saved analysis of that one game.
  // (A new game mounts a new section: HomeScreen keys it by the game, so no old graph lingers.)
  useEffect(() => {
    let current = true;
    if (card.kind !== 'notAnalyzed') {
      // Under the current rules. A game left half-read is rebuilt and saved, as before (1.1.1,
      // B2-01); a review read to the end is only rebuilt in memory, so the game is left alone
      // until it is opened (rules-version.spec).
      const load = card.kind === 'paused' ? loadCurrentAnalysis : peekCurrentAnalysis;
      void load(game)
        .then((found) => current && setAnalysis(found))
        .catch(() => {});
    }
    return () => {
      current = false;
    };
  }, [card.kind, game]);

  const lastPly = game.moves.length;
  const state = analysis ? stateFromAnalysis(game, analysis) : null;
  const moments = state ? keyMoments(game, state, 3) : [];
  // "Paused at 8... d5?!": the move itself in notation type, the scoresheet entry.
  const where =
    card.kind === 'paused' ? (
      <>
        {text.home.pausedAt('')}
        <span className={styles.mono}>
          {moveLabel(game, card.ply, analysis?.moves[card.ply - 1]?.category)}
        </span>
      </>
    ) : card.kind === 'latest' ? (
      text.home.latestReview
    ) : (
      text.home.notAnalyzed
    );
  const speed = timeClassOf(game);
  const meta = text.home.continueMeta([
    text.game.players(game.white.name, game.black.name),
    speed ? text.timeClass[speed] : '',
    formatShortDate(game.playedAt),
  ]);
  const position = card.kind === 'paused' ? positionAt(game, card.ply) : finalPosition(game);
  const button =
    card.kind === 'paused'
      ? text.home.continueReview
      : card.kind === 'latest'
        ? text.home.openReview
        : text.games.analyze;

  return (
    <section aria-labelledby="home-continue" className={styles.continueSection}>
      <h2 id="home-continue" className={styles.sectionTitle}>
        {text.home.continue}
      </h2>
      {/* The screen's one entrance: the Continue group fades in and rises as Home opens, in CSS
          (.enter; a fade alone with reduced motion). */}
      <div className={`${styles.group} ${styles.enter}`}>
        <div className={styles.continueText}>
          <p className={`${styles.ellipsis} t-caption c-3`}>{meta}</p>
          <p className={styles.headline}>
            {text.home.resultHeadline(
              game.result,
              game.termination,
              game.white.name,
              game.black.name,
              you,
            )}
          </p>
          <p className={`${styles.ellipsis} ${styles.where} c-3`}>{where}</p>
        </div>

        {state ? (
          <HomeGraph
            positions={state.positions}
            lastPly={lastPly}
            ply={card.kind === 'paused' ? card.ply : null}
            moments={moments}
          />
        ) : (
          <MiniBoard
            fen={position.fen}
            lastMove={position.lastMove}
            palette={DEFAULT_PALETTE}
            className={styles.continueBoard}
          />
        )}

        {moments.length > 0 && (
          <ul aria-label={text.home.momentsLabel} className={styles.moments}>
            {moments.map((moment) => {
              const colors = chipColors(moment.category);
              return (
                <li key={moment.ply}>
                  <Link
                    viewTransition
                    to={reviewPath(game.id)}
                    state={{ ply: moment.ply }}
                    aria-label={text.home.openAt(moment.label)}
                    className={`${styles.moment} pressable`}
                    style={
                      {
                        '--moment-text': colors.text,
                        '--moment-ground': colors.ground,
                        '--moment-mark': colors.mark,
                      } as CSSProperties
                    }
                  >
                    <span
                      aria-hidden="true"
                      className={
                        markShape(moment.category) === 'diamond'
                          ? styles.momentDiamond
                          : styles.momentDot
                      }
                    />
                    {moment.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}

        {/* Each player's accuracy in a cell of their own, named, White first (chess.com's review
            summary): the colour square is never the only way to tell them apart. */}
        {summary && card.kind !== 'notAnalyzed' && (
          <div className={styles.accuracy}>
            <p className={`${styles.small} c-3`}>{text.home.accuracy}</p>
            <dl className={styles.accuracyPair}>
              {(['white', 'black'] as const).map((side) => (
                <div key={side} className={styles.accuracyCell}>
                  <dt className={styles.accuracyName}>
                    <span
                      aria-hidden="true"
                      className={side === 'white' ? styles.swatchWhite : styles.swatchBlack}
                    />
                    <span className={styles.ellipsis}>
                      {side === you ? text.home.you : game[side].name}
                    </span>
                  </dt>
                  <dd className={`${styles.accuracyValue} tabular`}>
                    <CountFigure
                      text={sideAccuracy(summary[side], game, side, text.game.noValue)}
                    />
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        )}

        <Link
          viewTransition
          to={reviewPath(game.id)}
          state={card.kind === 'latest' ? { ply: 0 } : undefined}
          className={`${styles.continueButton} btn-primary`}
        >
          {button}
        </Link>
      </div>
    </section>
  );
}
