import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import {
  afterTopMove,
  judgeAttempt,
  PLAY_ON_MOVES,
  playOnEnded,
  playOnTarget,
  playOnVerdict,
  reviewTriedMove,
  type StudyPuzzle,
} from '@/analysis';
import type { GameRecord, MoveCategory, MoveReview } from '@/contract';
import { local, type StudyResult } from '@/data/local';
import { reviewPath } from '@/ui/app/paths';
import { dialogOpen, studyShortcutFor, typingInto, type StudyShortcut } from '@/ui/app/shortcuts';
import { peekCurrentAnalysis } from '@/ui/app/savedAnalysis';
import { DEFAULT_PALETTE } from '@/ui/board/board';
import { BackButton } from '@/ui/components/BackButton';
import { Icon } from '@/ui/components/Icon';
import type { IconName } from '@/ui/components/icons';
import { Page } from '@/ui/components/Page';
import { ShortcutsHelp } from '@/ui/components/ShortcutsHelp';
import { useMessages } from '@/ui/i18n/LanguageContext';
import { stateFromAnalysis, type AnalysisState } from '@/ui/review/analysisState';
import { badgeFor } from '@/ui/review/badge';
import { ReviewBoard } from '@/ui/review/ReviewBoard';
import { ListBadge } from '@/ui/review/ReviewPanels';
import { moveIn } from '@/ui/review/tryLine';
import { useTryLine } from '@/ui/review/useTryLine';
import { useWide } from '@/ui/review/useWide';
import { MessageScreen } from '@/ui/screens/message/MessageScreen';
import { formatShortDate, opponentOf } from '@/ui/model/games';
import {
  answerMove,
  initialPuzzle,
  playOnMoves,
  playOnReply,
  puzzleArrows,
  puzzleBoard,
  puzzleReducer,
  replyHoldMs,
  resultToSave,
  slipAnswer,
  slippedAt,
  type PuzzleState,
} from './puzzleFlow';
import { MoveField, keysPressed, noteKeysPressed } from './MoveField';
import { nextPuzzle, puzzlePath, topicOf } from './studyText';
import { useStudyPuzzles } from './useStudyPuzzles';
import styles from './StudyPuzzleScreen.module.css';

type Loaded = { id: string; state: AnalysisState | null } | null;

/** A Study puzzle (R2): finds the puzzle of the address and its game's saved analysis. */
export function StudyPuzzleScreen() {
  // The router has already decoded the id.
  const { puzzleId: id = '' } = useParams();
  const study = useStudyPuzzles();
  const navigate = useNavigate();
  const text = useMessages().study.puzzle;
  const puzzle = study.puzzles.find((p) => p.id === id) ?? null;
  const game = puzzle ? (study.games.get(puzzle.gameId) ?? null) : null;
  const [loaded, setLoaded] = useState<Loaded>(null);
  // This visit (the screen stays while Next moves from puzzle to puzzle): the results given here,
  // over those read when it opened, and the puzzles opened, oldest first. Next uses both, so a
  // puzzle just failed or shown goes to the back rather than coming straight back.
  const [given, setGiven] = useState<Record<string, StudyResult>>({});
  const [visited, setVisited] = useState<readonly string[]>([]);
  if (puzzle && visited[visited.length - 1] !== id) setVisited([...visited, id]);

  useEffect(() => {
    if (!game) return;
    let current = true;
    void peekCurrentAnalysis(game)
      .then((analysis) => {
        if (current) setLoaded({ id, state: analysis ? stateFromAnalysis(game, analysis) : null });
      })
      .catch(() => {
        if (current) setLoaded({ id, state: null });
      });
    return () => {
      current = false;
    };
  }, [game, id]);

  const missing = (
    <MessageScreen
      title={text.missingTitle}
      body={text.missingBody}
      action={{
        label: text.backToStudy,
        onClick: () => void navigate('/study', { replace: true, viewTransition: true }),
      }}
    />
  );
  if (study.status === 'loading') return <PuzzleLoading puzzle={null} puzzles={[]} />;
  if (study.status === 'error' || !puzzle || !game) return missing;
  if (!loaded || loaded.id !== id) return <PuzzleLoading puzzle={puzzle} puzzles={study.puzzles} />;
  if (!loaded.state) return missing;
  return (
    <PuzzleView
      key={id}
      game={game}
      analysis={loaded.state}
      puzzle={puzzle}
      puzzles={study.puzzles}
      results={{ ...study.results, ...given }}
      visited={visited}
      onResult={(entry) => setGiven((all) => ({ ...all, [id]: entry }))}
    />
  );
}

/**
 * While the puzzle or its game's analysis is read (a reload, a link, and a moment on each Next):
 * the screen's own header, and placeholders where the card and the board will be, the board at
 * the app's one size and place, so nothing moves when the puzzle comes. The placeholders fade in
 * only after a moment (CSS), so a quick read shows no flash; they breathe as the hub's do, still
 * with reduced motion.
 */
function PuzzleLoading({
  puzzle,
  puzzles,
}: {
  puzzle: StudyPuzzle | null;
  puzzles: readonly StudyPuzzle[];
}) {
  const messages = useMessages();
  const navigate = useNavigate();
  const wide = useWide();
  const inTopic = puzzle ? puzzles.filter((p) => p.category === puzzle.category) : [];
  const header = (
    <header className={styles.header}>
      <BackButton onBack={() => void navigate('/study', { replace: true, viewTransition: true })} />
      <h1 className="t-nav-title">
        {puzzle ? (
          <>
            {messages.study.topicNames[puzzle.category]}{' '}
            <span className="c-3 tabular">
              {messages.study.puzzle.of(inTopic.indexOf(puzzle) + 1, inTopic.length)}
            </span>
          </>
        ) : (
          messages.study.title
        )}
      </h1>
    </header>
  );
  const card = (
    <div className={`${styles.card} ${styles.skelCard}`} aria-hidden="true">
      <span className={styles.skel} />
      <span className={`${styles.skel} ${styles.skelShort}`} />
    </div>
  );
  const board = (
    <div className={styles.boardRow} aria-hidden="true">
      <span className={styles.noBar} />
      <span className={`${styles.skel} ${styles.skelBoard}`} data-skeleton-board="" />
    </div>
  );
  const status = (
    <p role="status" className="visually-hidden">
      {messages.study.puzzle.loading}
    </p>
  );
  if (wide) {
    return (
      <Page mode="fixed" className={`${styles.page} ${styles.wide}`}>
        <div className={styles.wideBoard}>
          <span className={styles.row} />
          {board}
          <span className={styles.row} />
        </div>
        <div className={styles.wideSide}>
          {header}
          {status}
          {card}
        </div>
      </Page>
    );
  }
  return (
    <Page mode="fixed" className={styles.page}>
      {header}
      {status}
      <div className="above-board">{card}</div>
      <div className={styles.column}>{board}</div>
    </Page>
  );
}

/**
 * The game move replayed (owner, 2026-12-07): the board's own slide, then the move held with its
 * badge, then the puzzle position again. With reduced motion there is no slide, only the hold.
 */
/** A button of the toolbar: its icon, its short label under it, and its spoken name. */
interface Tool {
  icon: IconName;
  label: string;
  aria: string;
  primary?: boolean;
  /** Its key on the keyboard (R3): it works only while the button is on the screen. */
  key?: StudyShortcut;
  run(): void;
}

const REPLAY_SLIDE_MS = 150;
const REPLAY_HOLD_MS = 1500;

function PuzzleView({
  game,
  analysis,
  puzzle,
  puzzles,
  results,
  visited,
  onResult,
}: {
  game: GameRecord;
  analysis: AnalysisState;
  puzzle: StudyPuzzle;
  puzzles: readonly StudyPuzzle[];
  results: Record<string, StudyResult>;
  /** The puzzles opened this visit, oldest first; this one last. */
  visited: readonly string[];
  onResult(entry: StudyResult): void;
}) {
  const messages = useMessages();
  const text = messages.study.puzzle;
  const navigate = useNavigate();
  const wide = useWide();
  const from = puzzle.ply - 1;
  const [state, dispatch] = useReducer(
    (s: PuzzleState, a: Parameters<typeof puzzleReducer>[1]) => puzzleReducer(s, a, game, from),
    undefined,
    initialPuzzle,
  );
  const tried = useTryLine(game, analysis, state.line);
  const { line } = state;
  const before = analysis.positions[from];
  // The answer (Show answer, Hint): null when the saved analysis has none.
  const bestUci = answerMove(before, analysis.reviews[from]);
  const gameMove = game.moves[from]!;
  // The game move replayed on the board: a count, so a new tap starts it again; 0 when not shown.
  const [replay, setReplay] = useState(0);
  // A hint: the piece the engine moves picked up on the board, its squares marked. A count, so a
  // new press picks it up again; once asked for, kept with the puzzle's result.
  const [hint, setHint] = useState(0);
  const hintSquare = bestUci?.slice(0, 2) ?? null;
  const hintPick = useMemo(
    () => (hint > 0 && hintSquare ? { square: hintSquare, at: hint } : null),
    [hint, hintSquare],
  );
  useEffect(() => {
    if (replay === 0) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = window.setTimeout(
      () => setReplay(0),
      still ? REPLAY_HOLD_MS : REPLAY_SLIDE_MS + REPLAY_HOLD_MS,
    );
    return () => window.clearTimeout(timer);
  }, [replay]);

  // The opening book the try evaluator labels the reader's move with (loaded once, there, and
  // loaded again by its Retry), to label the engine's first move alike.
  const { book } = tried;
  // The engine's first move from the puzzle position, labelled: "is there better?" (judgeAttempt).
  const top = useMemo<MoveReview | null>(() => {
    if (!book || !before || !bestUci) return null;
    const move = moveIn(gameMove.fenBefore, bestUci, from + 1);
    const after = move ? afterTopMove(before, move.fenAfter, from + 1) : null;
    if (!move || !after) return null;
    return reviewTriedMove(
      {
        game,
        positions: analysis.positions.filter((p) => p !== undefined),
        opening: analysis.opening ?? null,
        from,
        moves: [move],
        evals: [after],
      },
      0,
      book,
    );
  }, [book, before, bestUci, gameMove, from, game, analysis]);

  const firstReview = tried.reviews[0] ?? null;
  const first = line?.moves[0];
  const last = line?.moves[line.moves.length - 1];
  const length = line?.moves.length ?? 0;
  const readerLast = length % 2 === 1;
  // The mover's expected points at the puzzle position, to keep while playing on.
  const target = before ? playOnTarget(before.score, puzzle.color) : 0;
  const firstScore = tried.evals[0]?.score;

  // The verdict on the first move, once the engine has labelled it. A move that ends the game by
  // the rules (a draw) ends the puzzle there: there is no reply to play on against.
  useEffect(() => {
    if (state.stage !== 'checking' || !firstReview || !first || (!top && book === null)) return;
    const ended = firstScore
      ? playOnEnded({ mover: puzzle.color, target, after: firstScore })
      : null;
    dispatch({
      type: 'judged',
      verdict: judgeAttempt(firstReview, top),
      mate: first.san.endsWith('#'),
      ...(ended ? { ended } : {}),
    });
  }, [state.stage, firstReview, first, top, book, firstScore, puzzle.color, target]);

  // The reader's move on the board with its badge (no longer checked): held a moment before the
  // engine's reply comes, the same with reduced motion (only the board's slide is left out there).
  const checkingNow =
    state.stage === 'checking' ||
    (state.stage === 'playing' && readerLast && state.judged < length);
  const holdKey =
    line && readerLast && !checkingNow ? line.moves.map((move) => move.uci).join(' ') : null;
  const readerCategory = line && readerLast ? (tried.reviews[length - 1]?.category ?? null) : null;
  const [held, setHeld] = useState<string | null>(null);
  useEffect(() => {
    if (!holdKey || held === holdKey) return;
    const timer = window.setTimeout(() => setHeld(holdKey), replyHoldMs(readerCategory));
    return () => window.clearTimeout(timer);
  }, [holdKey, held, readerCategory]);

  // Playing on: the verdict after each of the reader's moves, then the engine's reply. A reply
  // that ends the game by the rules ends the puzzle on the result.
  useEffect(() => {
    if (!line) return;
    if (!readerLast) {
      const score = tried.evals[length - 1]?.score;
      if (state.stage !== 'playing' || state.judged >= length || !score) return;
      const ended = playOnEnded({ mover: puzzle.color, target, after: score });
      if (ended) dispatch({ type: 'ended', result: ended });
      return;
    }
    if (state.stage === 'playing' && length > 1 && state.judged < length) {
      const plies: number[] = [];
      for (let i = 2; i < length; i += 2) plies.push(i);
      const after = plies.map((i) => tried.evals[i]?.score);
      const labels = plies.map((i) => tried.reviews[i]);
      if (after.some((s) => !s) || labels.some((l) => !l)) return;
      dispatch({
        type: 'play-on',
        result: playOnVerdict({
          mover: puzzle.color,
          target,
          after: after.map((s) => s!),
          labels: labels.map((l) => l!),
          gaveMate: last!.san.endsWith('#'),
        }),
      });
      return;
    }
    if (state.stage === 'playing' && state.judged === length && held === holdKey) {
      const reply = playOnReply(line, tried.evals);
      if (reply) dispatch({ type: 'reply', ...reply });
    }
  }, [
    state.stage,
    state.judged,
    line,
    length,
    readerLast,
    last,
    tried,
    puzzle.color,
    target,
    held,
    holdKey,
  ]);

  // Kept on the device once the puzzle ends (solved, failed, or the answer shown).
  const savedStage = useRef<string | null>(null);
  const saving = useRef<Promise<void>>(Promise.resolve());
  const kept = results[puzzle.id]?.result;
  useEffect(() => {
    const result = resultToSave(state, kept);
    if (!result || savedStage.current === `${state.stage}:${state.tries}`) return;
    savedStage.current = `${state.stage}:${state.tries}`;
    const entry: StudyResult = {
      result,
      at: Date.now(),
      tries: state.tries,
      ...(hint > 0 ? { hint: true as const } : {}),
    };
    onResult(entry);
    saving.current = local.setStudyResult(puzzle.id, entry).catch(() => {});
  }, [state, kept, puzzle.id, onResult, hint]);

  // Opened from a topic row on the hub, Next and Skip keep to that topic (its address says which).
  const topic = topicOf(useLocation().search);
  const next = nextPuzzle(puzzles, results, topic, visited);
  const goNext = () =>
    void navigate(next ? puzzlePath(next.id, topic) : '/study', {
      replace: true,
      viewTransition: true,
    });
  const tryAgain = () => dispatch({ type: 'try-again' });
  // Once the puzzle is over: its game on the review screen at the puzzle's move, the result kept
  // first; Back there comes back here.
  const [toReview, setToReview] = useState(false);
  useEffect(() => {
    if (!toReview) return;
    let live = true;
    void saving.current.then(() => {
      if (live)
        void navigate(reviewPath(game.id), { state: { ply: puzzle.ply }, viewTransition: true });
    });
    return () => {
      live = false;
    };
  }, [toReview, navigate, game.id, puzzle.ply]);
  const openInReview = () => setToReview(true);
  const show = () => bestUci && dispatch({ type: 'show', uci: bestUci });
  // Hint: a replay of the game move ends first (the puzzle position, the board movable again), so
  // the piece really is picked up; only then is the hint counted (kept with the result).
  const showHint = () => {
    setReplay(0);
    setHint((count) => count + 1);
  };
  // After a try (Wrong, Playable): back to the position, then the hint there.
  const hintAfterTry = () => {
    dispatch({ type: 'try-again' });
    showHint();
  };
  // After a slip: the answer for the move that slipped, once the engine's move there is known.
  const slipShow =
    state.stage === 'slipped' && line ? slipAnswer(line, tried.reviews, tried.evals) : null;

  // The keys of the screen (R3, owner 2026-12-08). Escape: back to the position, where Try again
  // is offered (as Escape leaves a line on review); h, s and n press Hint, Skip and Next puzzle
  // while those buttons show; ? lists the keys. None while a move is typed into the field (but
  // Escape from an empty one, and all of them while it takes no move), nor while a sheet is open.
  // Any key also shows the move field on a touch-only device, for the rest of the session.
  const [revealed, setRevealed] = useState(keysPressed);
  const [help, setHelp] = useState(false);
  const toolsNow = useRef<readonly Tool[]>([]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Unidentified' && !event.isComposing) {
        noteKeysPressed();
        setRevealed(true);
      }
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      if (dialogOpen()) return;
      const target = event.target;
      const field =
        target instanceof HTMLInputElement && target.closest('[data-move-field]') !== null;
      if (typingInto(target) && !(field && (target.readOnly || event.key === 'Escape'))) return;
      const action = studyShortcutFor(event.key);
      if (action === 'tryAgain') {
        setReplay(0);
        dispatch({ type: 'try-again' });
      } else if (action === 'help') {
        event.preventDefault();
        setHelp(true);
      } else if (action) {
        const tool = toolsNow.current.find((each) => each.key === action);
        if (!tool) return;
        event.preventDefault();
        tool.run();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // The card over the board: what happened, and what can be done next.
  const side = puzzle.color;
  const time = puzzle.timeClass ? messages.timeClass[puzzle.timeClass].toLowerCase() : null;
  const fromGame = messages.study.fromGame(time, opponentOf(game, game[puzzle.color].name));
  const firstSan = first?.san ?? '';
  const bestSan = state.stage === 'shown' ? firstSan : '';
  const made = playOnMoves(state);
  // The game ended in a draw by the rules (stalemate, a dead position) on the board.
  const ending = line ? tried.evals[line.moves.length - 1]?.score : undefined;
  const drawn = ending?.kind === 'over' && ending.winner === null;
  const waitingVerdict = state.stage === 'playing' && readerLast && state.judged < length;
  const replying = state.stage === 'playing' && readerLast;
  let card: {
    category: MoveCategory | null;
    title: string;
    line: ReactNode;
    counter?: string;
    tools: Tool[];
  };
  // The buttons of the toolbar under the board (owner, 2026-12-07): at most three, the main one
  // of the moment (Try again, Play on, Next puzzle, Retry) filled with the accent.
  const hintTool = (run: () => void): Tool[] =>
    hintSquare ? [{ icon: 'bulb', label: text.hint, aria: text.hint, key: 'hint', run }] : [];
  const answerTool: Tool[] = bestUci
    ? [{ icon: 'hint', label: text.answer, aria: text.showAnswer, run: show }]
    : [];
  const tryAgainTool = (primary: boolean): Tool => ({
    icon: 'undo',
    label: text.tryAgain,
    aria: text.tryAgain,
    primary,
    run: tryAgain,
  });
  const reviewTool: Tool = {
    icon: 'analysis',
    label: text.gameReview,
    aria: text.openInReview,
    run: openInReview,
  };
  const nextTool: Tool = {
    icon: 'chevron',
    label: text.nextPuzzle,
    aria: text.nextPuzzle,
    primary: true,
    key: 'nextPuzzle',
    run: goNext,
  };
  if (tried.failed && (state.stage === 'checking' || replying)) {
    card = {
      category: null,
      title: text.failedTitle,
      line: text.failedLine,
      tools: [
        { icon: 'undo', label: text.retry, aria: text.retry, primary: true, run: tried.retry },
      ],
    };
  } else {
    switch (state.stage) {
      case 'find': {
        // The game move in the line is a button (owner, 2026-12-07): it replays the move on the
        // board, with its badge.
        const around = text.youPlayedAround(fromGame);
        card = {
          category: null,
          title: messages.study.findMove(side),
          line: (
            <>
              {around.before}
              <button
                type="button"
                className={`${styles.moveButton} pressable`}
                aria-label={text.replayMove(gameMove.san)}
                onClick={() => setReplay((count) => count + 1)}
              >
                {gameMove.san}
              </button>
              {around.after}
            </>
          ),
          // Hint; before a first try Skip (on to the next puzzle, nothing saved), the answer after.
          tools: [
            ...hintTool(showHint),
            ...(state.tries === 0
              ? [
                  {
                    icon: 'last' as const,
                    label: text.skip,
                    aria: text.skip,
                    key: 'skip' as const,
                    run: goNext,
                  },
                ]
              : answerTool),
          ],
        };
        break;
      }
      case 'checking':
        card = {
          category: null,
          title: text.checking(firstSan),
          line: text.checkingLine,
          tools: [],
        };
        break;
      case 'wrong':
        card = {
          category: firstReview?.category ?? 'mistake',
          title: messages.review.isCategory(firstSan, firstReview?.category ?? 'mistake'),
          line: first?.uci === gameMove.uci ? text.sameAsGame : text.lookAgain,
          tools: [...hintTool(hintAfterTry), ...answerTool, tryAgainTool(true)],
        };
        break;
      case 'good':
        card = {
          category: 'good',
          title: text.goodTitle,
          line: text.goodLine(firstSan),
          tools: [...hintTool(hintAfterTry), ...answerTool, tryAgainTool(true)],
        };
        break;
      case 'better-exists':
        card = {
          category: firstReview?.category ?? 'excellent',
          title: messages.review.isCategory(firstSan, firstReview?.category ?? 'excellent'),
          line: text.betterLine,
          tools: [
            tryAgainTool(false),
            {
              icon: 'play',
              label: text.playOn,
              aria: text.playOn,
              primary: true,
              run: () => dispatch({ type: 'prove' }),
            },
          ],
        };
        break;
      case 'playing':
        card = {
          category: firstReview?.category ?? 'best',
          title: messages.review.isCategory(firstSan, firstReview?.category ?? 'best'),
          line: replying && !waitingVerdict ? text.replying : text.playingLine,
          counter: text.counter(
            Math.min(Math.max(1, readerLast ? made : made + 1), PLAY_ON_MOVES),
            PLAY_ON_MOVES,
          ),
          tools: [],
        };
        break;
      case 'proved':
        card = {
          category: 'best',
          title: text.provedTitle,
          line: last?.san.endsWith('#')
            ? text.provedMate(firstSan)
            : drawn
              ? text.provedDraw(firstSan)
              : text.provedLine(firstSan, PLAY_ON_MOVES),
          tools: [reviewTool, nextTool],
        };
        break;
      case 'slipped': {
        // Named by the move that slipped, with its own label (the badge it has on the board).
        const at = line ? slippedAt(line, tried.reviews) : null;
        const slip = at !== null ? line?.moves[at] : undefined;
        const slipCategory = (at !== null ? tried.reviews[at]?.category : undefined) ?? null;
        card = {
          category: slipCategory,
          title:
            slip && slipCategory
              ? messages.review.isCategory(slip.san, slipCategory)
              : text.slippedTitle,
          line: text.slippedLine(firstSan),
          tools: [
            ...(slipShow
              ? [
                  {
                    icon: 'hint' as const,
                    label: text.answer,
                    aria: text.showAnswer,
                    run: () => dispatch({ type: 'show-slip', ...slipShow }),
                  },
                ]
              : []),
            // Three at most: Try again gives way to Game review here (Escape still tries again).
            reviewTool,
            nextTool,
          ],
        };
        break;
      }
      case 'slip-shown': {
        // The position before the move that slipped, the engine's move there drawn as an arrow.
        const answerSan = state.answer?.san ?? '';
        const played = line ? (line.moves[line.at]?.san ?? '') : '';
        card = {
          category: 'best',
          title: text.shownTitle(answerSan),
          line: text.slipAnswerLine(answerSan, played),
          tools: [tryAgainTool(false), reviewTool, nextTool],
        };
        break;
      }
      case 'shown':
        card = {
          category: 'best',
          title: text.shownTitle(bestSan),
          line: text.shownLine(bestSan, gameMove.san),
          tools: [tryAgainTool(false), reviewTool, nextTool],
        };
        break;
    }
  }
  const badge = card.category ? badgeFor(card.category) : null;
  // The buttons of the moment, for their keys.
  useEffect(() => {
    toolsNow.current = card.tools;
  });

  // The board: the reader moves in the position, and on their turns while playing on. While the
  // game move is replayed, that move with its badge, and nothing can be moved.
  const replayed = replay > 0 && state.stage === 'find';
  const gameCategory = analysis.reviews[from]?.category ?? null;
  const gameMoveName = `${gameMove.moveNumber}${gameMove.color === 'white' ? '.' : '...'} ${gameMove.san}`;
  const puzzleView = puzzleBoard(game, from, state);
  const { fen, lastMove } = replayed
    ? { fen: gameMove.fenAfter, lastMove: gameMove.uci }
    : puzzleView;
  // A tap on the board ends a replay at once, back to the puzzle position, and does nothing else:
  // caught on the way down, before the board's own press (chessground listens for mousedown and
  // touchstart), and kept from it; on a touch screen no mouse press follows.
  const boardRow = useRef<HTMLDivElement>(null);
  const replayedNow = useRef(false);
  useEffect(() => {
    replayedNow.current = replayed;
  });
  useEffect(() => {
    const row = boardRow.current;
    if (!row) return;
    const end = (event: Event) => {
      if (!replayedNow.current) return;
      event.stopPropagation();
      event.preventDefault();
      replayedNow.current = false;
      setReplay(0);
    };
    const PRESSES = ['mousedown', 'touchstart'] as const;
    for (const name of PRESSES) row.addEventListener(name, end, { capture: true, passive: false });
    return () => {
      for (const name of PRESSES) row.removeEventListener(name, end, { capture: true });
    };
  }, [wide]);
  const movable =
    !replayed &&
    (state.stage === 'find' || (state.stage === 'playing' && line !== null && !readerLast));
  const lineIndex = line ? line.at - 1 : -1;
  const arrows = useMemo(
    () => puzzleArrows(state, tried.evals, tried.reviews),
    [state, tried.evals, tried.reviews],
  );
  // A badge on the reader's own moves only, never on the engine's replies.
  const boardCategory =
    lineIndex >= 0 && lineIndex % 2 === 0 ? (tried.reviews[lineIndex]?.category ?? null) : null;
  const shownMove = line
    ? `${line.moves[lineIndex]!.moveNumber}${line.moves[lineIndex]!.color === 'white' ? '.' : '...'} ${line.moves[lineIndex]!.san}`
    : null;
  const category = messages.study.topicNames[puzzle.category];
  const inTopic = puzzles.filter((p) => p.category === puzzle.category);
  const date = formatShortDate(puzzle.playedAt);

  const header = (
    <header className={styles.header}>
      <BackButton onBack={() => void navigate('/study', { replace: true, viewTransition: true })} />
      <h1 className="t-nav-title">
        {category}{' '}
        <span className="c-3 tabular">{text.of(inTopic.indexOf(puzzle) + 1, inTopic.length)}</span>
      </h1>
    </header>
  );
  // The progress row under the board (owner, 2026-12-07): the set the puzzles come from (the topic
  // it was opened from, or all), where this one is in it, and how many of it are solved.
  const set = topic ? puzzles.filter((p) => p.category === topic) : puzzles;
  const solvedCount = set.filter((p) => results[p.id]?.result === 'solved').length;
  const progress = (
    <div className={styles.progress} data-progress="">
      <p className={`${styles.progressText} t-caption c-2 tabular`}>
        <span>
          {text.progress(
            topic ? messages.study.topicNames[topic] : text.allTopics,
            Math.max(1, set.indexOf(puzzle) + 1),
            set.length,
          )}
        </span>
        <span>{text.solved(solvedCount)}</span>
      </p>
      <span className={styles.progressBar} aria-hidden="true">
        <span style={{ '--done': set.length ? solvedCount / set.length : 0 } as CSSProperties} />
      </span>
    </div>
  );
  const resultCard = (
    <section
      className={styles.card}
      aria-live="polite"
      aria-label={date ? `${category} · ${date}` : category}
      data-stage={state.stage}
    >
      <div className={styles.cardHead}>
        {badge && <ListBadge badge={badge} className={styles.cardBadge} />}
        <p className={styles.cardTitle}>{card.title}</p>
        {card.counter && <span className="t-caption c-2 tabular">{card.counter}</span>}
      </div>
      <p className={`${styles.cardLine} t-body c-2`}>{card.line}</p>
    </section>
  );
  const board = (
    <div ref={boardRow} className={styles.boardRow}>
      <span className={styles.noBar} />
      <ReviewBoard
        fen={fen}
        lastMove={lastMove}
        orientation={puzzle.color}
        palette={DEFAULT_PALETTE}
        label={
          replayed
            ? gameCategory
              ? messages.review.boardAfterCategory(gameMoveName, gameCategory)
              : messages.review.boardAfter(gameMoveName)
            : shownMove
              ? boardCategory
                ? messages.review.boardAfterCategory(shownMove, boardCategory)
                : messages.review.boardAfter(shownMove)
              : messages.review.boardAfter(
                  `${Math.ceil(from / 2)}${from % 2 === 1 ? '.' : '...'} ${game.moves[from - 1]?.san ?? ''}`,
                )
        }
        ply={replayed ? gameMove.ply : line ? line.moves[lineIndex]!.ply : from}
        category={replayed ? gameCategory : boardCategory}
        stepped={replayed || line !== null}
        movable={movable ? puzzle.color : null}
        onMove={(uci, on) => dispatch({ type: 'move', uci, on })}
        checking={!replayed && (state.stage === 'checking' || waitingVerdict)}
        arrows={arrows}
        pick={hintPick}
      />
    </div>
  );
  // Keyboard focus (owner, 2026-12-07): a button pressed in the actions goes with the card it
  // belonged to. When focus was in the actions, it moves to the new set's main button (the first,
  // when none is main), also when the set comes a moment later (after the engine); never when the
  // reader has since moved on to something else (the board, Back, the game move).
  const actionsRef = useRef<HTMLDivElement>(null);
  const focusInActions = useRef(false);
  useEffect(() => {
    const note = (event: Event) => {
      focusInActions.current =
        event.target instanceof Node && (actionsRef.current?.contains(event.target) ?? false);
    };
    document.addEventListener('focusin', note);
    document.addEventListener('pointerdown', note, true);
    return () => {
      document.removeEventListener('focusin', note);
      document.removeEventListener('pointerdown', note, true);
    };
  }, []);
  const actionLabels = card.tools.map((tool) => tool.aria).join('\n');
  useLayoutEffect(() => {
    const area = actionsRef.current;
    if (!focusInActions.current || !area) return;
    const active = document.activeElement;
    // Still on a button of the set, or somewhere else on purpose.
    if (active && active !== document.body && active.isConnected) return;
    const next =
      area.querySelector<HTMLButtonElement>('[data-primary]') ?? area.querySelector('button');
    next?.focus();
  }, [actionLabels]);
  // The move field (R3), and the engine's reply spoken while playing on: only the board shows it.
  const moveField = (
    <MoveField
      fen={fen}
      active={movable}
      onMove={(uci, on) => dispatch({ type: 'move', uci, on })}
      help={wide}
      revealed={revealed}
      className={styles.moveField}
    />
  );
  const replyNote = (
    <p className="visually-hidden" aria-live="polite">
      {state.stage === 'playing' && last && length >= 2 && !readerLast
        ? text.engineReplied(last.san)
        : ''}
    </p>
  );
  const keysSheet = <ShortcutsHelp list="study" open={help} onClose={() => setHelp(false)} />;
  const actions = (
    <nav
      ref={actionsRef}
      aria-label={text.toolbar}
      className={styles.toolbar}
      data-count={card.tools.length}
    >
      {card.tools.map((tool) => (
        <button
          key={tool.aria}
          type="button"
          aria-label={tool.aria}
          data-primary={tool.primary ? '' : undefined}
          className={`${styles.tool} pressable`}
          onClick={tool.run}
        >
          <span className={`${styles.toolCircle} ${tool.primary ? styles.toolMain : ''}`}>
            <Icon name={tool.icon} size={20} stroke={2.3} />
          </span>
          <span className={`${styles.toolLabel} t-tab c-2`}>{tool.label}</span>
        </button>
      ))}
    </nav>
  );

  if (wide) {
    return (
      <Page mode="fixed" className={`${styles.page} ${styles.wide}`}>
        <div className={styles.wideBoard}>
          <span className={styles.row} />
          {board}
          {progress}
        </div>
        <div className={styles.wideSide}>
          {header}
          {resultCard}
          {moveField}
          {replyNote}
          {actions}
        </div>
        {keysSheet}
      </Page>
    );
  }
  return (
    <Page mode="fixed" className={styles.page}>
      {header}
      <div className="above-board">{resultCard}</div>
      <div className={styles.column}>
        {board}
        {progress}
        {moveField}
        {replyNote}
      </div>
      {actions}
      {keysSheet}
    </Page>
  );
}
