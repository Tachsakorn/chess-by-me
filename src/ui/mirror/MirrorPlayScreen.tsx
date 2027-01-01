import { useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useBlocker, useLocation, useNavigate } from 'react-router';
import type { Color } from '@/contract';
import { emptyAdjustment, stepFor, type BaseSnapshot } from '@/analysis/mirror/adjust';
import type { Behaviour } from '@/analysis/mirror/behaviour';
import { modelForLevel, modelFromProfile } from '@/analysis/mirror/levels';
import type { BotModel } from '@/analysis/mirror/picker';
import type { PriorFile } from '@/analysis/mirror/prior';
import prior from '@/analysis/mirror/prior.json';
import { useAnalysisQueue } from '@/ui/app/analysisQueue';
import { focusHeading } from '@/ui/app/routeFocus';
import { usePageTitle } from '@/ui/app/pageTitle';
import { ActionBar, type BarTool } from '@/ui/components/ActionBar';
import { BackButton } from '@/ui/components/BackButton';
import { ConfirmSheet } from '@/ui/components/ConfirmSheet';
import { Page } from '@/ui/components/Page';
import { material } from '@/ui/board/material';
import { PlayerRow } from '@/ui/review/PlayerRow';
import { BookMark } from './BookMark';
import { useWide } from '@/ui/review/useWide';
import { MoveField } from '@/ui/study/MoveField';
import { useMoveFieldShown } from '@/ui/study/useMoveFieldShown';
import { useMessages } from '@/ui/i18n/LanguageContext';
import { ReviewBoard } from '@/ui/review/ReviewBoard';
import { moveSoundKind } from '@/ui/sound/moveSound';
import { playMoveSound } from '@/ui/sound/player';
import { ownerKey } from '@/data/local';
import { reviewPath } from '@/ui/app/paths';
import { afterGameNotes } from './afterGame';
import { acceptsDraw } from './botHabits';
import { afterSeriousGame, baseFor, useMirrorAdjust } from './mirrorAdjust';
import { saveMirrorGame } from './mirrorGames';
import { mirrorRecord } from './record';
import { parsePlayState, type PlayState } from './choices';
import {
  agreeDraw,
  checkFlag,
  fenOf,
  newGame,
  parseTimeChoice,
  playMove,
  remaining,
  resign,
  takeBack,
  turnOf,
  type MirrorGame,
  type PlayedMove,
} from './game';
import { bucketOfChoice } from './setup';
import { useMirrorBot } from './useMirrorBot';
import { useSharePgn } from './useSharePgn';
import { useMirrorProfile, type MirrorSource } from './useMirrorProfile';
import styles from './MirrorPlayScreen.module.css';
import { DEFAULT_PALETTE } from '@/ui/board/board';

/** "2:41", and tenths under ten seconds ("0:07.4"). */
export function formatClock(ms: number): string {
  const total = Math.max(0, ms);
  if (total < 10_000) return `0:0${(Math.floor(total / 100) / 10).toFixed(1)}`;
  const seconds = Math.ceil(total / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** Keys are being used now, not a finger or a mouse (src/ui/app/inputMode.ts). */
const byKeyboard = () => document.documentElement.dataset.input === 'keyboard';

const NO_HABITS: Pick<Behaviour, 'moveTime' | 'resignBelow'> = {
  moveTime: null,
  resignBelow: null,
};

function MoveList({ moves }: { moves: readonly PlayedMove[] }) {
  const t = useMessages().mirror;
  const end = useRef<HTMLLIElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest', inline: 'end' });
  }, [moves.length]);
  return (
    <ol className={styles.moves} aria-label={t.movesLabel}>
      {moves.map((move, i) => (
        <li
          key={i}
          ref={i === moves.length - 1 ? end : undefined}
          className={`t-label tabular ${i === moves.length - 1 ? 'w-700' : 'c-2'}`}
        >
          {move.color === 'white' && <span>{i / 2 + 1}.</span>}
          <span>{move.san}</span>
          {move.fromBook && <BookMark />}
        </li>
      ))}
    </ol>
  );
}

/**
 * Two columns: the moves as a table, one full move per row (number, White, Black), as the
 * analysis board's, filling the column above the actions. The newest move stands out and stays
 * in view. Not shown before the first move.
 */
function MoveColumn({ moves, ended }: { moves: readonly PlayedMove[]; ended: boolean }) {
  const t = useMessages().mirror;
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    list.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' });
    // again when the game ends: the end of the game below makes the table shorter
  }, [moves.length, ended]);
  const rows: { number: number; white: number | null; black: number | null }[] = [];
  moves.forEach((move, i) => {
    if (move.color === 'white' || rows.length === 0) {
      rows.push({
        number: rows.length + 1,
        white: move.color === 'white' ? i : null,
        black: move.color === 'black' ? i : null,
      });
    } else rows[rows.length - 1]!.black = i;
  });
  const cell = (at: number | null) => {
    if (at === null) return <span />;
    const move = moves[at]!;
    const on = at === moves.length - 1;
    return (
      <span
        aria-current={on ? 'true' : undefined}
        className={`${styles.tableMove} ${on ? styles.tableOn : ''}`}
      >
        {move.san}
        {move.fromBook && <BookMark />}
      </span>
    );
  };
  return (
    <ol ref={list} className={`${styles.moveTable} t-body-lg tabular`} aria-label={t.movesLabel}>
      {rows.map((row) => (
        <li key={row.number} className={styles.tableRow}>
          <span className="c-3">{row.number}.</span>
          {cell(row.white)}
          {cell(row.black)}
        </li>
      ))}
    </ol>
  );
}

function PlayBoard({
  state,
  modelAt,
  currentStep,
  base,
  behaviour,
  botName,
  user,
}: {
  state: PlayState;
  /** The bot at an M6 step (a level ignores it). */
  modelAt(step: number): BotModel;
  /** The step a new game starts at: 0 for a level or with Auto-adjust off. */
  currentStep: number;
  /** The user's Mirror as built, for M6; null for a level. */
  base: BaseSnapshot | null;
  behaviour: Pick<Behaviour, 'moveTime' | 'resignBelow'>;
  botName: string;
  /** The name written in the saved game, and the mirrored account (null for a level). */
  user: { name: string; owner: string | null };
}) {
  const text = useMessages();
  const t = text.mirror;
  const navigate = useNavigate();
  const bucket = bucketOfChoice(state.time);
  const [game, setGame] = useState(() =>
    newGame(parseTimeChoice(state.time), state.color, Date.now()),
  );
  const [now, setNow] = useState(() => Date.now());
  const [confirm, setConfirm] = useState<'resign' | 'leave' | null>(null);
  const [declined, setDeclined] = useState(false);
  // A link of the side rail (U7, a big screen) leaves a game that goes on: it asks first, as Back
  // does, and leaving resigns. The browser's own back stays as it was (a POP is let through).
  const playing = !game.result && game.moves.length > 0;
  const blocker = useBlocker(
    ({ currentLocation, nextLocation, historyAction }) =>
      playing && historyAction !== 'POP' && currentLocation.pathname !== nextLocation.pathname,
  );
  /** What the sheet asks: a stopped rail link asks to leave. */
  const asking = blocker.state === 'blocked' ? 'leave' : confirm;
  // The step is the one this game started at: a step moved by the game just saved applies from
  // the next one (Play again).
  const [step, setStep] = useState(currentStep);
  const model = useMemo(() => modelAt(step), [modelAt, step]);
  const bot = useMirrorBot({ game, setGame, model, behaviour, bucket });
  /** The finished game as saved in My Games › Others (plan M5); null while it goes on. */
  const record = useMemo(
    () => (game.result ? mirrorRecord(game, { user: user.name, bot: botName }, state.mode) : null),
    // Only the game changes what is saved; the names and the mode are fixed for this screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [game],
  );
  const savedGame = useRef<MirrorGame | null>(null);
  const sharing = useSharePgn();
  const wide = useWide();
  const field = useMoveFieldShown();
  const fieldInput = useRef<HTMLInputElement>(null);
  const resultTitle = useRef<HTMLHeadingElement>(null);
  /** Play again was pressed: its button goes with the end of the game, so focus is put back. */
  const restarted = useRef(false);
  /** The game as the screen opened: focus is then the heading's (routeFocus.ts). */
  const opened = useRef(game);

  // Saved as soon as it ends, once per game.
  useEffect(() => {
    if (!record || !game.result || savedGame.current === game) return;
    savedGame.current = game;
    const winner = game.result.winner;
    const owner = user.owner;
    void saveMirrorGame(record, {
      gameId: record.id,
      mode: state.mode,
      owner,
      level: state.level,
      userColor: state.color,
      outcome: winner === null ? 'draw' : winner === state.color ? 'win' : 'loss',
      playedAt: new Date(game.startedAt).toISOString(),
      bucket,
      step,
    }).then(() => {
      // M6: Serious games against the user's own Mirror move its step (Practice and levels never).
      if (state.mode === 'serious' && state.level === null && owner && base) {
        return afterSeriousGame(owner, bucket, base);
      }
    });
  }, [record, game, user.owner, state, bucket, step, base]);

  // No game is analysed while this one uses the engine.
  useEffect(() => {
    useAnalysisQueue.getState().hold();
    return () => useAnalysisQueue.getState().release();
  }, []);

  // The clocks: drawn ten times a second, and a flag falls on time.
  useEffect(() => {
    if (game.result) return;
    const timer = setInterval(() => {
      const at = Date.now();
      setNow(at);
      setGame((current) => checkFlag(current, at));
    }, 100);
    return () => clearInterval(timer);
  }, [game.result]);

  // A sound for every move, as on the review screen.
  const played = game.moves.length;
  const lastSounded = useRef(0);
  useEffect(() => {
    if (played > lastSounded.current) {
      const move = game.moves[played - 1]!;
      playMoveSound(moveSoundKind(move, game.result !== null));
    }
    lastSounded.current = played;
  }, [played, game]);

  useEffect(() => {
    if (!declined) return;
    const timer = setTimeout(() => setDeclined(false), 2500);
    return () => clearTimeout(timer);
  }, [declined]);

  // The game is over: focus on the result, not on a button, so a move typed as it ends presses
  // nothing. A sheet that is open (Resign) gives focus back as it closes, so wait for that.
  const over = game.result !== null;
  useEffect(() => {
    if (!over) return;
    const focus = () => resultTitle.current?.focus({ preventScroll: true });
    const sheet = document.querySelector<HTMLDialogElement>('dialog[open]');
    if (!sheet) {
      focus();
      return;
    }
    sheet.addEventListener('close', focus, { once: true });
    return () => sheet.removeEventListener('close', focus);
  }, [over]);

  // Focus that would be lost goes to the move field for a keyboard user: after Play again, and when
  // the button just pressed turns off (Take back with nothing left to take back).
  useEffect(() => {
    if (game.result || game === opened.current) return;
    const again = restarted.current;
    restarted.current = false;
    const active = document.activeElement;
    const lost =
      !active ||
      active === document.body ||
      (active instanceof HTMLButtonElement && active.disabled);
    if (!again && !lost) return;
    if (byKeyboard()) fieldInput.current?.focus({ preventScroll: true });
    else if (again) focusHeading(document);
  }, [game]);

  const fen = fenOf(game);
  const userTurn = !game.result && turnOf(game) === state.color;
  /** The board, and the move field, take a move now. */
  const takesMove = userTurn && bot.engine === 'ready';
  const play = (uci: string, on: string) =>
    setGame((current) =>
      fenOf(current) === on && turnOf(current) === state.color && !current.result
        ? playMove(current, uci, Date.now())
        : current,
    );
  const last = game.moves.at(-1);
  const botColor: Color = state.color === 'white' ? 'black' : 'white';
  const timeClass = text.timeClass[bucket === 'ultraBullet' ? 'bullet' : (bucket as 'bullet')];
  const title = t.navTitle(timeClass, state.time, t.modes[state.mode]);
  const canTakeBack =
    state.mode === 'practice' && !game.result && game.moves.some((m) => m.color === state.color);

  const taken = material(fen);
  /** A side's strip (U5): name, the pieces it has taken, the clock (accent while it runs). */
  const strip = (color: Color, name: string, note: string | null) => {
    const left = formatClock(remaining(game, color, now));
    return (
      <PlayerRow
        side={color}
        player={{ name, rating: null, title: null }}
        clock={left}
        material={taken[color]}
        live={{
          clockActive: !game.result && turnOf(game) === color && game.moves.length >= 2,
          clockLabel: t.clockLabel(name, left),
          note,
        }}
      />
    );
  };

  const offerDraw = () => {
    if (bot.lastWin !== null && acceptsDraw(bot.lastWin)) setGame((g) => agreeDraw(g, Date.now()));
    else setDeclined(true);
  };

  const result = game.result;
  const notes = result ? afterGameNotes(game) : null;
  const savedId = record?.id ?? null;
  const outcome = !result
    ? null
    : result.winner === null
      ? 'drawn'
      : result.winner === state.color
        ? 'won'
        : 'lost';
  const score = !result
    ? ''
    : result.winner === null
      ? '½-½'
      : result.winner === 'white'
        ? '1-0'
        : '0-1';

  const header = (
    <header className={styles.header}>
      <BackButton
        onBack={game.result || game.moves.length === 0 ? undefined : () => setConfirm('leave')}
      />
      {wide ? (
        <>
          <h1 className="t-nav-title">{title}</h1>
          <span />
        </>
      ) : (
        <>
          <h1 className="t-nav-title">{t.playTitle}</h1>
          <span className={`${styles.timeChip} tabular`}>
            <span aria-hidden="true">{t.chip(state.time, t.modes[state.mode])}</span>
            <span className="visually-hidden">{title}</span>
          </span>
        </>
      )}
    </header>
  );
  const boardBlock = (
    <>
      {wide ? (
        strip(botColor, botName, bot.thinking ? t.thinking : null)
      ) : (
        // A phone (owner, 2026-12-01): the moves above the top strip, in the room the review
        // keeps above its board, so the board sits where the review's does.
        <div className="above-board">
          <MoveList moves={game.moves} />
          {strip(botColor, botName, null)}
        </div>
      )}
      <div className={styles.boardRow}>
        {/* the room of the evaluation bar, kept empty: the board sits where the review's does */}
        <span className={styles.noBar} />
        <ReviewBoard
          fen={fen}
          lastMove={last?.uci ?? null}
          orientation={state.color}
          palette={DEFAULT_PALETTE}
          label={
            last
              ? text.review.boardAfter(
                  `${Math.ceil(game.moves.length / 2)}${last.color === 'white' ? '.' : '...'} ${last.san}`,
                )
              : text.review.boardAt
          }
          ply={game.moves.length}
          category={null}
          stepped={false}
          movable={takesMove ? state.color : null}
          onMove={play}
          checking={false}
        />
      </div>
      {strip(state.color, t.you, null)}
    </>
  );
  // The bottom bar (owner, 2026-12-31). During a game: Take back (Practice), Offer draw, Resign,
  // none of them blue. Once it is over (owner, 2026-12-11): Share, Play again, and Review, the one
  // blue button; Play again is the blue one when the game could not be saved.
  const playAgain = {
    label: t.playAgain,
    onPress: () => {
      lastSounded.current = 0;
      restarted.current = true;
      setNow(Date.now());
      setStep(currentStep);
      setGame(newGame(parseTimeChoice(state.time), state.color, Date.now()));
    },
  };
  const tools: BarTool[] = result
    ? [
        ...(record
          ? [
              {
                icon: 'share' as const,
                label: t.share,
                spoken: t.shareLabel,
                onPress: () => sharing.share(record.pgn),
              },
            ]
          : []),
        ...(savedId ? [{ icon: 'play' as const, ...playAgain }] : []),
      ]
    : [
        ...(state.mode === 'practice'
          ? [
              {
                icon: 'undo' as const,
                label: t.takeBack,
                disabled: !canTakeBack,
                onPress: () => setGame((g) => takeBack(g, Date.now())),
              },
            ]
          : []),
        {
          icon: 'draw',
          label: t.offerDraw,
          disabled: !userTurn || game.moves.length < 2,
          onPress: offerDraw,
        },
        {
          icon: 'flag',
          label: t.resign,
          negative: true,
          disabled: game.moves.length === 0,
          onPress: () => setConfirm('resign'),
        },
      ];
  const main = !result
    ? undefined
    : savedId
      ? { label: t.review, onPress: () => void navigate(reviewPath(savedId)) }
      : playAgain;
  // With the move field there is no room for this line over the actions: the banner says it.
  const declinedInBanner = declined && field.shown && !wide;
  const rest = (
    <>
      {/* Two columns: the moves as a table above the bar, which keeps its place at the foot
          (none before the first move). A phone keeps the band, so its sheet never jumps. */}
      {!wide && !result && (
        // "Your move" only once the board takes moves (owner, 2026-12-10): until the engine is
        // ready the banner says so, and a tap before then is not silently lost.
        <p
          className={`${styles.banner}${bot.engine === 'failed' ? ` ${styles.error}` : ''}`}
          data-tone={takesMove && !declinedInBanner ? 'move' : 'wait'}
          role="status"
        >
          <span aria-hidden="true" className={styles.bannerDot} />
          {bot.engine === 'loading'
            ? t.engineLoading
            : bot.engine === 'failed'
              ? t.engineFailed
              : declinedInBanner
                ? t.drawDeclined
                : userTurn
                  ? t.yourMove
                  : state.level === null
                    ? t.mirrorThinking
                    : t.botThinking(botName)}
        </p>
      )}
      {wide &&
        (game.moves.length > 0 ? (
          <MoveColumn moves={game.moves} ended={Boolean(result)} />
        ) : (
          <div className={styles.room} />
        ))}
      {/* The whole game with the keyboard (accessibility round 1): the move field of the Study
          puzzles, shown where there is a mouse or a trackpad or once a key is pressed. */}
      {!result && (
        <MoveField
          fen={fen}
          active={takesMove}
          onMove={play}
          help={false}
          revealed={field.revealed}
          className={styles.moveField}
          inputRef={fieldInput}
        />
      )}
      {/* The bot's move, which only the board shows, in words for a screen reader. */}
      <p className="visually-hidden" aria-live="polite" data-bot-said="">
        {last?.color === botColor ? t.botPlayed(botName, last.san) : ''}
      </p>
      <div className={styles.sheet} data-over={result ? '' : undefined}>
        {result ? (
          <section className={`${styles.end} appear`} aria-live="polite">
            <h2 ref={resultTitle} tabIndex={-1} className="t-section">
              {t[outcome!]}
            </h2>
            <p className="t-body c-3">
              {t.resultLine(score, t.reasons[result.reason], Math.ceil(game.moves.length / 2))}
            </p>
            {notes?.book && (
              <p className={`${styles.note} t-body`}>
                <span className="w-600">{t.bookTitle}: </span>
                {t.bookLine(notes.book.first, notes.book.last)}
                <br />
                <span className="c-3">
                  {t.bookCount(notes.book.san, notes.book.count, notes.book.total)}
                </span>
              </p>
            )}
            {notes?.slip && (
              <p className={`${styles.note} t-body`}>
                <span className="w-600">
                  {state.level === null ? t.slipTitle : t.slipTitleLevel}:{' '}
                </span>
                {notes.slip.move}
                <br />
                <span className="c-3">
                  {t.slipLine(
                    [
                      t.phases[notes.slip.phase],
                      notes.slip.clock === 'unknown' ? null : t.clocks[notes.slip.clock],
                    ]
                      .filter(Boolean)
                      .join(', '),
                    notes.slip.percent,
                    state.level !== null,
                  )}
                </span>
              </p>
            )}
            {/* One line over the buttons (UX review 2026-12-11): where the game was saved, and
                "PGN copied" in its place after Share. It keeps its height, so nothing jumps. */}
            <p className={`${styles.endNote} t-caption c-3`} role="status">
              {sharing.note || (savedId ? t.savedNote : '')}
            </p>
          </section>
        ) : null}
        <div aria-live="polite" className={styles.status}>
          {/* A phone says these in the banner during a game; said once, not twice. */}
          {bot.engine === 'loading' && (wide || result) && (
            <p className="t-caption c-2">{t.engineLoading}</p>
          )}
          {bot.engine === 'failed' && (wide || result) && (
            <p className={`${styles.error} t-caption appear`}>{t.engineFailed}</p>
          )}
          {declined && !declinedInBanner && (
            <p className="t-caption c-2 appear">{t.drawDeclined}</p>
          )}
        </div>
      </div>
      <ActionBar label={t.toolbar} docked={wide} tools={tools} main={main} />
    </>
  );
  const confirmSheet = (
    <ConfirmSheet
      open={asking !== null}
      title={asking === 'leave' ? t.leaveTitle : t.resignTitle}
      body={asking === 'leave' ? t.leaveBody : ''}
      confirmLabel={asking === 'leave' ? t.leaveConfirm : t.resignConfirm}
      cancelLabel={t.cancel}
      onCancel={() => {
        setConfirm(null);
        if (blocker.state === 'blocked') blocker.reset();
      }}
      onConfirm={() => {
        const leaving = asking === 'leave';
        setConfirm(null);
        setGame((g) => resign(g, state.color, Date.now()));
        if (!leaving) return;
        // Where the rail was going, or back where Back goes.
        if (blocker.state === 'blocked') blocker.proceed();
        else void navigate(-1);
      }}
    />
  );

  if (wide) {
    return (
      <Page mode="fixed" className={`${styles.page} ${styles.wide}`}>
        <div className={styles.wideBoard}>{boardBlock}</div>
        <div className={styles.wideSide}>
          {header}
          {rest}
        </div>
        {confirmSheet}
      </Page>
    );
  }
  return (
    <Page mode={result ? 'scroll' : 'fixed'} className={styles.page}>
      {header}
      <div className={styles.column}>{boardBlock}</div>
      {rest}
      {confirmSheet}
    </Page>
  );
}

/** Mirror play (1.4, plan M4c; drawing 4 of docs/reports/mirror-screens.pdf). */
export function MirrorPlayScreen() {
  const location = useLocation();
  const state = parsePlayState(location.state);
  const live = useMirrorProfile();
  // The bot keeps the Mirror it started with: one built again from newly arrived games must not
  // change it in the middle of a game (STATUS round 73).
  const [kept, setKept] = useState<MirrorSource | null>(null);
  if (kept === null && live.status === 'ready') setKept(live);
  const source = kept ?? live;
  const text = useMessages();
  const t = text.mirror;
  usePageTitle(text.pageTitles.mirrorGame);
  const owner =
    source.status === 'ready' ? ownerKey(source.account.source, source.account.username) : null;
  const adjust = useMirrorAdjust((s) => (owner ? s.byOwner[owner] : undefined));

  const ready = useMemo(() => {
    if (!state) return null;
    const file = prior as PriorFile;
    if (state.level !== null) {
      const level = modelForLevel(file, state.level);
      return {
        modelAt: () => level,
        base: null,
        behaviour: NO_HABITS,
        name: t.levelBot(state.level),
        user: { name: t.you, owner: null },
      };
    }
    if (source.status !== 'ready') return null;
    const { profile } = source;
    const bucket = bucketOfChoice(state.time);
    return {
      modelAt: (step: number) => modelFromProfile(profile, file, bucket, step),
      base: baseFor(profile),
      behaviour: profile.behaviour,
      name: t.mirrorOf(source.account.username),
      user: {
        name: source.account.username,
        owner: ownerKey(source.account.source, source.account.username),
      },
    };
  }, [state?.level, state?.time, source, t]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!state || (state.level === null && (source.status === 'none' || source.status === 'error'))) {
    return <Navigate to="/mirror" replace />;
  }
  if (!ready) {
    return (
      <Page mode="fixed" className={styles.page}>
        <p className={`${styles.waiting} t-row c-3`} role="status">
          {t.building}
        </p>
      </Page>
    );
  }
  return (
    <PlayBoard
      state={state}
      modelAt={ready.modelAt}
      currentStep={
        state.level === null && owner
          ? stepFor(adjust ?? emptyAdjustment(owner), bucketOfChoice(state.time))
          : 0
      }
      base={ready.base}
      behaviour={ready.behaviour}
      botName={ready.name}
      user={ready.user}
    />
  );
}
