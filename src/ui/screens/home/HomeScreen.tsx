import { useEffect, useState, type CSSProperties } from 'react';
import { Link } from 'react-router';
import type { GameAnalysis, GameRecord } from '@/contract';
import { RATED_CLASSES } from '@/data/ratings';
import { useApp } from '@/ui/app/appStore';
import { MiniBoard } from '@/ui/board/MiniBoard';
import { DEFAULT_PALETTE } from '@/ui/board/board';
import { PIECE_IMAGES } from '@/ui/board/pieces';
import { Icon } from '@/ui/components/Icon';
import { Page } from '@/ui/components/Page';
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
  type ContinueCard,
} from '@/ui/model/games';
import { useGameText } from '@/ui/model/useGameText';
import { connectedAccounts, usernameFor } from '@/ui/model/accounts';
import { reviewPath } from '@/ui/app/paths';
import { loadCurrentAnalysis } from '@/ui/app/savedAnalysis';
import { mirrorHomeLine } from '@/ui/mirror/homeLine';
import { useMirrorHomeFacts } from '@/ui/mirror/useMirrorHomeLine';
import { openingOf } from '@/ui/model/opening';
import { ResultChip } from '@/ui/components/ResultChip';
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
  } = useApp();
  const list = connectedAccounts(accounts);
  // Whose ratings are shown; with both sites connected a tap switches (owner, 2026-11-15).
  const site = ratingsSite ?? list[0]?.source ?? 'lichess';
  const username = accounts?.[site] ?? '';
  const other = list.find((a) => a.source !== site)?.source ?? null;
  const shownRatings = ratings[site] ?? null;
  const busyHere = busy.includes(site);
  const note = busyHere
    ? text.home.updateBusy
    : failed.includes(site)
      ? text.home.updateFailed
      : text.home.updates;
  const card = pickContinue(games, new Set(Object.keys(summaries)), progress);
  const recent = games.slice(0, 3);
  const mirrorFacts = useMirrorHomeFacts();

  return (
    <Page mode="scrollWhenShort">
      {/* v6: the wordmark (its dot in the accent) and the way to Settings, no date, no avatar. */}
      <header className={styles.header}>
        <h1 className={styles.wordmark}>
          {text.home.wordmark.name}
          <span className={styles.dot}>{text.home.wordmark.dot}</span>
          {text.home.wordmark.end}
        </h1>
        <Link to="/settings" aria-label={text.nav.settings} className={`${styles.gear} pressable`}>
          <Icon name="settings" size={24} stroke={2.2} />
        </Link>
      </header>

      {/* Mirror mode (1.4), v6: a ledge card with the block of two knights facing each other (the
          app's own cburnett knight; Walnut + Forest, 2026-12-01: an espresso tile, the left knight
          caramel, its mirror image cream) and the screen's one primary button. The whole card is the link; the line under the button is what is stored. */}
      <div className={styles.mirrorSection}>
        <Link to="/mirror" className={`${styles.mirror} ledge-card`}>
          <span className={styles.mirrorTop}>
            <span
              aria-hidden="true"
              className={styles.knights}
              style={{ '--knight': `url("${PIECE_IMAGES.wN}")` } as CSSProperties}
            >
              <span className={styles.knightBack} />
              <span className={styles.knight} />
            </span>
            <span className={styles.mirrorText}>
              <span className="t-card-title">{text.mirror.entry}</span>
              <span className={`${styles.mirrorSub} c-3`}>{text.mirror.entrySub}</span>
            </span>
          </span>
          <span className={`${styles.mirrorButton} btn-primary`}>
            <Icon name="play" size={22} stroke={2.4} />
            {text.home.playMirror}
          </span>
          {mirrorFacts && (
            <span className={`${styles.mirrorLine} t-caption c-3 tabular`}>
              {mirrorHomeLine(text.home.mirrorLine, mirrorFacts)}
            </span>
          )}
        </Link>
      </div>

      {card && <ContinueSection card={card} />}

      <h2 className={`${styles.overline} t-overline c-3`}>{text.home.ratings}</h2>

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
              <div key={speed} className={`${styles.rating} ledge-card`}>
                <p className={`${styles.small} c-3`}>{text.timeClass[speed]}</p>
                <p className="t-stat">{entry?.rating ?? text.game.noValue}</p>
                <p className={`${styles.small} tabular ${tone}`}>
                  {change == null || change === 0 ? (
                    text.game.noValue
                  ) : (
                    <>
                      <span aria-hidden="true">
                        {change > 0 ? '▲' : '▼'} {Math.abs(change)}
                      </span>
                      <span className="visually-hidden">
                        {change > 0 ? text.home.ratingUp(change) : text.home.ratingDown(-change)}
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
            {busyHere ? (
              <>
                {text.home.accountLineAfterSite(username, '')}
                <RetryNow label={note} />
              </>
            ) : (
              text.home.accountLineAfterSite(username, note)
            )}
          </p>
        ) : (
          <p className={`${styles.accountLine} t-caption c-3`}>
            {busyHere ? (
              <>
                {text.home.accountLine(site, username, '')}
                <RetryNow label={note} />
              </>
            ) : (
              text.home.accountLine(site, username, note)
            )}
          </p>
        )}
      </div>

      {recent.length > 0 && <RecentGames games={recent} />}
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
        <h2 className="t-overline c-3">{title ?? text.home.recentGames}</h2>
        {seeAll && (
          <Link
            to="/games"
            aria-label={text.home.seeAllLabel}
            className={`${styles.seeAll} tap-area`}
          >
            {text.home.seeAll}
          </Link>
        )}
      </div>
      <ul className={`${styles.recent} ledge-card`}>
        {games.map((game) => {
          const username = usernameFor(game, accounts);
          const found = username ? outcomeFor(game, username) : null;
          const opening = openingOf(game.pgn);
          const date = formatShortDate(game.playedAt) || null;
          return (
            <li key={game.id}>
              <Link to={reviewPath(game.id)} className={`${styles.recentRow} pressable`}>
                <ResultChip outcome={found} />
                <span className={styles.recentText}>
                  <span className={`${styles.ellipsis} ${styles.recentTitle}`}>
                    {text.game.players(game.white.name, game.black.name)}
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

/** "Try again in a moment" as a button: the update is asked for again (Fable review 1.1 B5-04). */
function RetryNow({ label }: { label: string }) {
  const refresh = useApp((s) => s.refreshFromSite);
  return (
    <button
      type="button"
      className="inline-action pressable"
      onClick={(event) => {
        // Not also the tap that switches the site shown on the line.
        event.stopPropagation();
        void refresh();
      }}
    >
      {label}
    </button>
  );
}

function ContinueSection({ card }: { card: ContinueCard }) {
  const text = useMessages();
  const gameText = useGameText();
  const summary = useApp((state) => state.summaries[card.game.id]);
  const [analysis, setAnalysis] = useState<GameAnalysis | null>(null);
  const { game } = card;

  // The mark after the paused move ("d5?") comes from the saved analysis of that one game.
  useEffect(() => {
    let current = true;
    if (card.kind === 'paused') {
      // Under the current rules: an older one is rebuilt first (1.1.1, B2-01).
      void loadCurrentAnalysis(game)
        .then((found) => current && setAnalysis(found))
        .catch(() => {});
    }
    return () => {
      current = false;
    };
  }, [card.kind, game]);

  const position = card.kind === 'paused' ? positionAt(game, card.ply) : finalPosition(game);
  const first =
    card.kind === 'paused'
      ? text.home.pausedAt(moveLabel(game, card.ply, analysis?.moves[card.ply - 1]?.category))
      : card.kind === 'latest'
        ? text.home.latestReview
        : text.home.notAnalyzed;

  const total = game.moves.length;
  // v6: a ledge card, a 76px board, the overline, the players 17/800, what happened, and how far
  // through the game the user is (a paused game only).
  return (
    <section className={styles.continueSection}>
      <h2 className="visually-hidden">{text.home.continue}</h2>
      <Link
        to={reviewPath(game.id)}
        state={card.kind === 'latest' ? { ply: 0 } : undefined}
        className={`${styles.hero} ledge-card`}
      >
        <MiniBoard
          fen={position.fen}
          lastMove={position.lastMove}
          palette={DEFAULT_PALETTE}
          className={styles.heroBoard}
        />
        <div className={styles.heroText}>
          <p className="t-overline c-3">{text.home.continueReview}</p>
          <p className={`${styles.ellipsis} t-headline`}>
            {text.game.players(game.white.name, game.black.name)}
          </p>
          <p className={`${styles.ellipsis} t-caption c-3`}>{first}</p>
          {/* The accuracy once analysed, how the game ended before that (one line, v6). */}
          <p className={`${styles.ellipsis} t-caption c-3 tabular`}>
            {summary && card.kind !== 'notAnalyzed'
              ? text.game.accuracyPair(
                  sideAccuracy(summary.white, game, 'white', text.game.noValue),
                  sideAccuracy(summary.black, game, 'black', text.game.noValue),
                )
              : gameText.ending(game)}
          </p>
          {card.kind === 'paused' && total > 0 && (
            <span
              role="img"
              aria-label={text.home.progress(card.ply, total)}
              className={styles.progress}
            >
              <span
                className={styles.progressDone}
                style={{ width: `${Math.round((card.ply / total) * 100)}%` }}
              />
            </span>
          )}
        </div>
        <Icon name="chevron" size={22} stroke={2.6} className={styles.heroChevron} />
      </Link>
    </section>
  );
}
