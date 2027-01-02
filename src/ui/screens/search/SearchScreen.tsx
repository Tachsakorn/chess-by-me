import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import type { GameRecord } from '@/contract';
import { importGames, isUnsupportedPgn, previewPgn } from '@/data';
import {
  fetchGameByLink,
  parseGameLink,
  searchPlayers,
  type GameLink,
  type PlayerHit,
} from '@/data/lookup';
import { reviewPath } from '@/ui/app/paths';
import { rememberViewed, saveOpened } from '@/ui/app/viewedGames';
import { BackButton } from '@/ui/components/BackButton';
import { Icon } from '@/ui/components/Icon';
import { Page } from '@/ui/components/Page';
import { SettingsButton } from '@/ui/components/SettingsButton';
import { useApp } from '@/ui/app/appStore';
import { TabBar } from '@/ui/components/TabBar';
import { usePageTitle } from '@/ui/app/pageTitle';
import { useMessages } from '@/ui/i18n/LanguageContext';
import { DEFAULT_PALETTE } from '@/ui/board/board';
import { MiniBoard } from '@/ui/board/MiniBoard';
import { GameCard, GameRow } from '@/ui/screens/games/GamesScreen';
import { RecentGames } from '@/ui/screens/home/HomeScreen';
import type { SearchHandover } from '@/ui/screens/open/OpenGameScreen';
import { LargeTitle } from '@/ui/components/LargeTitle';
import styles from './SearchScreen.module.css';

type View =
  | { kind: 'start' }
  | { kind: 'busy' }
  | { kind: 'message'; text: string }
  | { kind: 'players'; query: string; lichess: PlayerHit[]; chesscom: PlayerHit[] }
  | { kind: 'player'; player: PlayerHit; games: GameRecord[] | null; failed: boolean }
  /** A Chess.com link that needs a player's name to be found (1.2). */
  | { kind: 'chesscom-name'; link: ChessComLink; text: string };

type ChessComLink = Extract<GameLink, { source: 'chesscom' }>;

/** Searches once typing has paused this long (Fable review A4-01: was 400 ms). */
const DELAY = 800;
/** How long typing must pause before a pasted PGN is read for the note (S-02). */
const SETTLE_MS = 250;
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/**
 * Board (Walnut + Forest, 2026-12-01, drawing 8C): Review any game (one field, a link or a PGN),
 * the analysis board, Find a player (the player search, on its own view) and the games last
 * reviewed. Mirror is reached from the tab bar and Home.
 */
export function SearchScreen() {
  const text = useMessages();
  const noAccount = useApp((s) => s.loaded && s.accounts === null);
  const myChessCom = useApp((s) => s.accounts?.chesscom ?? null);
  const [name, setName] = useState('');
  const navigate = useNavigate();
  const location = useLocation();
  const field = useRef<HTMLTextAreaElement>(null);
  const searchField = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<'board' | 'find'>('board');
  usePageTitle(mode === 'find' ? text.search.findPlayer : text.search.title);
  // A Chess.com link handed over by a short address or a share (1.2): shown in the field, and
  // either looked up as if typed, or (`ask`) straight at the name question.
  const handover = location.state as Partial<SearchHandover> | null;
  const handed = typeof handover?.link === 'string' ? parseGameLink(handover.link) : null;
  // A handed link goes in the Review field; the player search starts empty.
  const [pasted, setPasted] = useState(handed ? handover!.link! : '');
  const [query, setQuery] = useState('');
  /** The text the PGN note is about: `pasted` once typing has paused (S-02). */
  const [settled, setSettled] = useState(pasted);
  /** Why the text cannot be reviewed, once Review game was tapped. */
  const [invalid, setInvalid] = useState<'unreadable' | 'unsupported' | 'tooLong' | null>(null);
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(pasted), SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [pasted]);
  const preview = useMemo(
    () => (settled.trim() === '' || parseGameLink(settled) ? null : previewPgn(settled)),
    [settled],
  );
  const [view, setView] = useState<View>(() =>
    handed?.source === 'chesscom' && typeof handover?.ask === 'string'
      ? { kind: 'chesscom-name', link: handed, text: handover.ask }
      : { kind: 'start' },
  );
  // Connect's "Paste a PGN" (state.pgn) lands on the Review field, ready to paste into.
  useEffect(() => {
    if ((location.state as { pgn?: boolean } | null)?.pgn === true) field.current?.focus();
  }, [location.state]);
  // The player search has its field ready as soon as it opens.
  useEffect(() => {
    if (mode === 'find') searchField.current?.focus();
  }, [mode]);
  const run = useRef(0);
  /** The requests of the search on screen; a new search cancels them (Fable review A4-01). */
  const requests = useRef<AbortController | null>(null);
  const fresh = () => {
    requests.current?.abort();
    requests.current = new AbortController();
    return requests.current.signal;
  };
  /** From Board to Find a player or back: what was being fetched is dropped, so its answer does
   *  not land on the other one. */
  const leave = () => {
    run.current++;
    requests.current?.abort();
    setView({ kind: 'start' });
  };
  const failureText = (code: string) =>
    code === 'rate-limited'
      ? text.search.busy
      : code === 'network'
        ? text.search.offline
        : text.search.gameNotLoaded;

  /**
   * A Chess.com link (1.2): read through the player the link names, the user's own Chess.com
   * account, and a name typed here, in that order. With none of them, the name is asked for.
   */
  const openChessCom = async (link: ChessComLink, typed = '') => {
    const names = [link.username, typed.trim(), myChessCom].filter(
      (n): n is string => !!n && n.trim() !== '',
    );
    if (names.length === 0) {
      setView({ kind: 'chesscom-name', link, text: text.search.chesscomWho });
      return;
    }
    const mine = ++run.current;
    setView({ kind: 'busy' });
    const result = await fetchGameByLink({ ...link, username: null }, { signal: fresh() }, names);
    if (mine !== run.current) return;
    if (result.ok && result.games[0]) {
      await saveOpened(result.games[0]);
      void navigate(reviewPath(result.games[0].id), { viewTransition: true });
      return;
    }
    const code = result.ok ? 'invalid-pgn' : result.error.code;
    if (code === 'no-games' || code === 'user-not-found') {
      setName('');
      setView({
        kind: 'chesscom-name',
        link,
        text:
          code === 'no-games'
            ? text.search.chesscomNotFound(
                [...new Set(names.map((n) => n.trim()))].join(` ${text.search.and} `),
              )
            : typed.trim()
              ? text.search.chesscomNoPlayer(typed.trim())
              : text.search.chesscomWho,
      });
      return;
    }
    setView({ kind: 'message', text: failureText(code) });
  };

  const openLink = async (value: string) => {
    const link = parseGameLink(value);
    if (!link) return false;
    if (link.source === 'chesscom') {
      await openChessCom(link);
      return true;
    }
    const mine = ++run.current;
    setView({ kind: 'busy' });
    const result = await fetchGameByLink(link, { signal: fresh() });
    if (mine !== run.current) return true;
    if (!result.ok || !result.games[0]) {
      setView({
        kind: 'message',
        text: failureText(result.ok ? 'invalid-pgn' : result.error.code),
      });
      return true;
    }
    await saveOpened(result.games[0]);
    void navigate(reviewPath(result.games[0].id), { viewTransition: true });
    return true;
  };

  const search = async (value: string) => {
    const term = value.trim();
    // One letter is no name on either site: not searched, and not an error while typing.
    if (term.length < 2) return setView({ kind: 'start' });
    if (await openLink(term)) return;
    const mine = ++run.current;
    setView({ kind: 'busy' });
    const result = await searchPlayers(term, { signal: fresh() });
    if (mine !== run.current) return;
    if (!result.ok) {
      return setView({
        kind: 'message',
        text: result.error.code === 'rate-limited' ? text.search.busy : text.search.offline,
      });
    }
    if (result.lichess.length + result.chesscom.length === 0) {
      return setView({ kind: 'message', text: text.search.noPlayer(term) });
    }
    setView({ kind: 'players', query: term, ...result });
  };

  // Find a player searches once typing pauses (only there: the Review field is never searched).
  useEffect(() => {
    if (mode !== 'find' || view.kind === 'player') return;
    const timer = window.setTimeout(() => void search(query), DELAY);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  const showPlayer = async (player: PlayerHit) => {
    const mine = ++run.current;
    setView({ kind: 'player', player, games: null, failed: false });
    const result = await importGames({ source: player.source, username: player.username }, fresh());
    if (mine !== run.current) return;
    // Kept in memory; a game is saved on the device only when it is opened (A6-02).
    if (result.ok) rememberViewed(result.games);
    setView({
      kind: 'player',
      player,
      games: result.ok ? result.games : [],
      failed: !result.ok && result.error.code !== 'no-games',
    });
  };

  /**
   * Review game (Walnut + Forest, 2026-12-01): one field for a link or a PGN. A game link is
   * fetched from its own site only; anything else is read on the device as a PGN and never sent
   * anywhere, not even as a player search (Fable review A2-01).
   */
  const reviewGame = async () => {
    const value = pasted.trim();
    if (value === '') return;
    if (await openLink(value)) return;
    if (/^https?:\/\//i.test(value)) {
      setView({ kind: 'message', text: text.search.notAGameLink });
      return;
    }
    const now = settled === pasted && preview ? preview : previewPgn(pasted);
    const game = now.first;
    if (!game) {
      if (now.tooLong) setInvalid('tooLong');
      else setInvalid(isUnsupportedPgn(pasted) ? 'unsupported' : 'unreadable');
      return;
    }
    await saveOpened(game);
    void navigate(reviewPath(game.id), { viewTransition: true });
  };

  // A Chess.com link handed over without a question: opened as if Review game was tapped.
  useEffect(() => {
    if (!handed || view.kind !== 'start') return;
    const timer = window.setTimeout(() => void reviewGame(), 0);
    return () => window.clearTimeout(timer);
    // Only when the screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const progress = useApp((s) => s.progress);
  const ownGames = useApp((s) => s.games);
  const otherGames = useApp((s) => s.otherGames);
  // The games last opened in the review, newest first (two, so the screen fits a phone).
  const reviewed = useMemo(() => {
    const byId = new Map([...ownGames, ...otherGames].map((game) => [game.id, game]));
    return Object.entries(progress)
      .sort(([, a], [, b]) => b.at - a.at)
      .flatMap(([id]) => byId.get(id) ?? [])
      .slice(0, 2);
  }, [progress, ownGames, otherGames]);

  const shownError = invalid ?? (preview?.tooLong ? 'tooLong' : null);
  /** A link or a search that failed. Every 'message' is a failure; waiting and the Chess.com name
   *  form are views of their own. */
  const failure = view.kind === 'message' ? view.text : null;
  /** What is wrong with the pasted text, under its field. It stays on Board: Find a player shows
   *  only its own failure. */
  const problem =
    shownError === 'unsupported'
      ? text.search.pgnUnsupported
      : shownError === 'tooLong'
        ? text.search.pgnTooLong
        : shownError === 'unreadable'
          ? text.search.pgnInvalid
          : failure;
  /** The name form asks whose game it is, or says why the last name did not find it. */
  const nameFailed = view.kind === 'chesscom-name' && view.text !== text.search.chesscomWho;
  const many = preview?.first && preview.count > 1 ? preview.count : 0;
  const finding = mode === 'find';

  return (
    <Page mode="fixed" className={finding ? undefined : styles.twoColumn}>
      <header className={`${styles.header}${finding ? ` ${styles.headerFind}` : ''}`}>
        {finding && (
          <div className={styles.back}>
            <BackButton
              onBack={() => {
                if (view.kind === 'player') {
                  void search(query);
                  return;
                }
                leave();
                // The name goes too, and with it a search still waiting for typing to pause.
                setQuery('');
                setMode('board');
              }}
            />
          </div>
        )}
        {noAccount && !finding ? (
          // Without an account Home is not there: Settings is reached from here (B4-03).
          <div className={styles.titleRow}>
            <LargeTitle>{text.search.title}</LargeTitle>
            <SettingsButton label={text.settings.title} />
          </div>
        ) : (
          <LargeTitle key={finding ? 'find' : 'board'}>
            {finding ? text.search.findPlayer : text.search.title}
          </LargeTitle>
        )}
      </header>

      {!finding && (
        <div className={styles.board}>
          {/* Review any game: one field for a link or a PGN, one primary button. */}
          <div className={styles.reviewCard}>
            <form
              aria-labelledby="review-any"
              className={styles.reviewForm}
              onSubmit={(event) => {
                event.preventDefault();
                void reviewGame();
              }}
            >
              <h2 id="review-any" className={styles.cardTitle}>
                {text.search.reviewAny}
              </h2>
              {/* The whole 48px field is the label: a tap beside the one line of text types too. */}
              <label htmlFor="review-field" className={styles.pasteField}>
                <Icon name="link" size={22} stroke={2.4} className={styles.fieldIcon} />
                <textarea
                  ref={field}
                  id="review-field"
                  rows={1}
                  value={pasted}
                  aria-label={text.search.reviewField}
                  placeholder={text.search.reviewPlaceholder}
                  spellCheck={false}
                  autoCapitalize="off"
                  autoCorrect="off"
                  enterKeyHint="go"
                  aria-invalid={problem !== null}
                  aria-describedby={problem ? 'review-error' : many ? 'review-note' : undefined}
                  className={styles.paste}
                  onChange={(event) => {
                    setPasted(event.target.value);
                    setInvalid(null);
                    if (view.kind === 'message') setView({ kind: 'start' });
                  }}
                  onKeyDown={(event) => {
                    // Enter reviews; Shift+Enter starts a new line of a typed PGN.
                    if (
                      event.key === 'Enter' &&
                      !event.shiftKey &&
                      !event.nativeEvent.isComposing
                    ) {
                      event.preventDefault();
                      void reviewGame();
                    }
                  }}
                />
              </label>
              {problem ? (
                <p id="review-error" role="alert" className={`${styles.error} t-caption appear`}>
                  {problem}
                </p>
              ) : (
                many > 0 &&
                preview?.first && (
                  <p id="review-note" role="status" className={`${styles.note} t-caption c-2`}>
                    {text.search.pgnMany(
                      many,
                      text.game.players(preview.first.white.name, preview.first.black.name),
                      preview.more,
                    )}
                  </p>
                )
              )}
              <div aria-live="polite">
                {view.kind === 'busy' && (
                  <p className={`${styles.note} t-caption c-2`}>{text.search.searching}</p>
                )}
              </div>
              <button
                type="submit"
                disabled={pasted.trim() === '' || view.kind === 'busy'}
                aria-busy={view.kind === 'busy'}
                className={`${styles.reviewButton} btn-primary`}
              >
                <Icon name="play" size={22} stroke={2.4} />
                {text.search.reviewGame}
              </button>
            </form>
            {view.kind === 'chesscom-name' && (
              <form
                className={`${styles.nameForm} appear`}
                onSubmit={(event) => {
                  event.preventDefault();
                  if (name.trim()) void openChessCom(view.link, name);
                }}
              >
                <p
                  key={view.text}
                  id="chesscom-who"
                  role={nameFailed ? 'alert' : undefined}
                  className={nameFailed ? `${styles.error} t-caption` : 't-body c-2'}
                >
                  {view.text}
                </p>
                <div className={styles.pasteField}>
                  <label htmlFor="chesscom-name" className="visually-hidden">
                    {text.search.chesscomName}
                  </label>
                  <input
                    id="chesscom-name"
                    value={name}
                    placeholder={text.search.chesscomName}
                    aria-invalid={nameFailed}
                    aria-describedby="chesscom-who"
                    autoComplete="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    enterKeyHint="search"
                    className={styles.input}
                    onChange={(event) => setName(event.target.value)}
                  />
                </div>
                <button
                  type="submit"
                  disabled={name.trim() === ''}
                  className={`${styles.findButton} btn-secondary`}
                >
                  {text.search.chesscomFind}
                </button>
              </form>
            )}
          </div>

          {/* The analysis board (owner, 2026-11-26) and Find a player: one white group of two
              rows split by a hairline (2026-12-05, after Home), each a picture or chip, two lines
              and a chevron. */}
          <div className={`${styles.rows} stagger`}>
            <button
              type="button"
              className={`${styles.rowCard} pressable`}
              onClick={() => void navigate('/analysis', { viewTransition: true })}
            >
              <MiniBoard
                fen={START}
                lastMove={null}
                palette={DEFAULT_PALETTE}
                className={styles.thumb}
              />
              <span className={styles.rowText}>
                <span className={styles.rowTitle}>{text.search.analysisBoard}</span>
                <span className={`${styles.rowSub} c-3`}>{text.search.analysisBoardSub}</span>
              </span>
              <Icon name="chevron" size={18} stroke={2.2} className={styles.chevron} />
            </button>

            {/* Find a player: the player search, on its own view. */}
            <button
              type="button"
              className={`${styles.rowCard} ${styles.findCard} pressable`}
              onClick={() => {
                leave();
                setMode('find');
              }}
            >
              <span aria-hidden="true" className={`${styles.chip} icon-chip`}>
                <Icon name="player" size={24} stroke={2.2} />
              </span>
              <span className={styles.rowText}>
                <span className={styles.rowTitle}>{text.search.findPlayer}</span>
                <span className={`${styles.rowSub} c-3`}>{text.search.findPlayerSub}</span>
              </span>
              <Icon name="chevron" size={18} stroke={2.2} className={styles.chevron} />
            </button>
          </div>

          {reviewed.length > 0 && (
            <div className={styles.recent}>
              <RecentGames games={reviewed} title={text.search.recentlyReviewed} seeAll={false} />
            </div>
          )}
        </div>
      )}

      {finding && (
        <>
          <form
            role="search"
            className={styles.field}
            onSubmit={(event) => {
              event.preventDefault();
              void search(query);
            }}
          >
            <Icon name="search" size={22} stroke={2.4} className={styles.fieldIcon} />
            <label htmlFor="q" className="visually-hidden">
              {text.search.fieldLabel}
            </label>
            <input
              ref={searchField}
              id="q"
              type="search"
              value={query}
              placeholder={text.search.placeholder}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              enterKeyHint="search"
              aria-invalid={failure !== null}
              aria-describedby={failure ? 'find-error' : undefined}
              className={styles.input}
              onChange={(event) => {
                setQuery(event.target.value);
                if (view.kind === 'message') setView({ kind: 'start' });
              }}
            />
          </form>
          {failure && (
            <p
              id="find-error"
              role="alert"
              className={`${styles.error} ${styles.findError} t-caption appear`}
            >
              {failure}
            </p>
          )}
          <div className={styles.body} aria-live="polite">
            {view.kind === 'start' && (
              <p className={`${styles.publicNote} t-caption c-3`}>{text.search.publicNote}</p>
            )}
            {view.kind === 'busy' && (
              <p className={`${styles.message} t-body c-2`}>{text.search.searching}</p>
            )}
            {view.kind === 'players' && (
              <div className={styles.results}>
                {(['lichess', 'chesscom'] as const).map((site) =>
                  view[site].length > 0 ? (
                    <section key={site} className={styles.resultGroup}>
                      <h2 className={styles.groupTitle}>{text.sites[site]}</h2>
                      <div className={`${styles.list} stagger`}>
                        {view[site].map((player) => (
                          <button
                            key={player.username}
                            type="button"
                            className={`${styles.playerRow} pressable`}
                            onClick={() => void showPlayer(player)}
                          >
                            <span className={styles.playerName}>
                              {player.title && (
                                <span className={styles.title}>{player.title} </span>
                              )}
                              {player.username}
                            </span>
                            <Icon name="chevron" size={14} stroke={3} className={styles.chevron} />
                          </button>
                        ))}
                      </div>
                    </section>
                  ) : null,
                )}
              </div>
            )}
            {view.kind === 'player' && (
              <div className={styles.results}>
                <h2 className={styles.groupTitle}>
                  {text.games.accountLine(view.player.source, view.player.username)}
                </h2>
                {view.games === null ? (
                  <p className={`${styles.message} t-body c-2`}>{text.search.searching}</p>
                ) : view.games.length === 0 ? (
                  <p className={`${styles.message} t-body c-2`}>
                    {view.failed ? text.search.offline : text.games.noGames(view.player.source)}
                  </p>
                ) : (
                  <GameCard>
                    {view.games.map((game) => (
                      <GameRow key={game.id} game={game} username={view.player.username} />
                    ))}
                  </GameCard>
                )}
              </div>
            )}
          </div>
        </>
      )}
      <TabBar />
    </Page>
  );
}
