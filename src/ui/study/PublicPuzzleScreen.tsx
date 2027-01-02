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
import { Navigate, useNavigate, useParams } from 'react-router';
import { STUDY_CATEGORIES } from '@/analysis';
import type { MoveCategory } from '@/contract';
import { local, type StudyResult } from '@/data/local';
import {
  loadPublicPuzzles,
  PUBLIC_PER_TOPIC,
  type PublicPuzzle,
  type PublicTopic,
} from '@/data/publicPuzzles';
import { useApp } from '@/ui/app/appStore';
import { usePageTitle } from '@/ui/app/pageTitle';
import { focusHeading } from '@/ui/app/routeFocus';
import { DEFAULT_PALETTE } from '@/ui/board/board';
import { BackButton } from '@/ui/components/BackButton';
import { Icon } from '@/ui/components/Icon';
import type { IconName } from '@/ui/components/icons';
import { Page } from '@/ui/components/Page';
import { ShortcutsHelp } from '@/ui/components/ShortcutsHelp';
import { useMessages } from '@/ui/i18n/LanguageContext';
import { badgeFor } from '@/ui/review/badge';
import { ReviewBoard } from '@/ui/review/ReviewBoard';
import { ListBadge } from '@/ui/review/ReviewPanels';
import { useWide } from '@/ui/review/useWide';
import { MoveField } from './MoveField';
import {
  initialPublic,
  publicBoard,
  publicLine,
  publicReducer,
  publicResult,
  type PublicAction,
  type PublicState,
} from './publicPuzzleFlow';
import { nextPublicPuzzle, publicLeft, publicLevel, publicResultId } from './publicPuzzles';
import { replyHoldMs } from './puzzleFlow';
import { PuzzleLoading } from './PuzzleLoading';
import { PuzzleToolbar, type Tool } from './PuzzleToolbar';
import { usePuzzleKeys } from './usePuzzleKeys';
import styles from './StudyPuzzleScreen.module.css';
import hub from './StudyScreen.module.css';

type Results = Readonly<Record<string, StudyResult>>;

/** Practice with the public puzzles of one topic (R5), for a reader with few puzzles of their own. */
export function PublicPuzzleScreen() {
  const { topic: name } = useParams();
  const topic = STUDY_CATEGORIES.find((category) => category === name);
  return topic ? <Practice key={topic} topic={topic} /> : <Navigate to="/study" replace />;
}

type Loaded =
  | { status: 'failed' }
  /** `level`: the reader's when the topic was opened, kept for the visit. */
  | { status: 'ready'; puzzles: readonly PublicPuzzle[]; level: number };

/** Gets the topic's puzzles, and chooses one after the other. */
function Practice({ topic }: { topic: PublicTopic }) {
  const text = useMessages().study.practice;
  const navigate = useNavigate();
  const appLoaded = useApp((s) => s.loaded);
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [results, setResults] = useState<Results>({});
  /** The puzzle on the screen (null: every one is solved), and those opened this visit, oldest first. */
  const [current, setCurrent] = useState<PublicPuzzle | null>(null);
  const [visited, setVisited] = useState<readonly string[]>([]);

  useEffect(() => {
    // The reader's rating comes from the app's store.
    if (!appLoaded) return;
    let live = true;
    void (async () => {
      const [set, kept] = await Promise.all([
        loadPublicPuzzles(topic),
        // Results that cannot be read: the puzzles can still be played.
        local.getStudyResults().catch((): Results => ({})),
      ]);
      if (!live) return;
      if (!set.ok) {
        setLoaded({ status: 'failed' });
        return;
      }
      const { accounts, ratings } = useApp.getState();
      const level = publicLevel(accounts, ratings);
      setResults(kept);
      const first = nextPublicPuzzle(set.puzzles, kept, level, []);
      setCurrent(first);
      setVisited(first ? [first.id] : []);
      setLoaded({ status: 'ready', puzzles: set.puzzles, level });
    })();
    return () => {
      live = false;
    };
  }, [appLoaded, topic, attempt]);

  // Next, Skip and Try again stay on this address, so nothing moves focus for them: lost with the
  // button that was pressed, it goes to the heading, as on a change of screen (routeFocus.ts).
  const acted = visited.length > 1 || attempt > 0;
  useLayoutEffect(() => {
    const active = document.activeElement;
    if (!acted || (active && active !== document.body)) return;
    focusHeading(document);
  }, [acted, current, loaded]);

  if (!loaded) return <PuzzleLoading topic={topic} label={text.loading} />;
  if (loaded.status === 'failed') {
    return (
      <Notice
        topic={topic}
        icon="warning"
        title={text.failedTitle}
        body={text.failedBody}
        action={{
          label: text.retry,
          onPress: () => {
            setLoaded(null);
            setAttempt((n) => n + 1);
          },
        }}
      />
    );
  }
  const toStudy = () => void navigate('/study', { replace: true, viewTransition: true });
  if (!current) {
    return (
      <Notice
        topic={topic}
        icon="tabStudy"
        title={text.doneTitle}
        body={text.doneBody(PUBLIC_PER_TOPIC)}
        action={{ label: text.backToStudy, onPress: toStudy }}
      />
    );
  }
  const goNext = () => {
    const next = nextPublicPuzzle(loaded.puzzles, results, loaded.level, visited);
    // None left but the one on the screen, not solved: back to Study, as with the reader's own.
    if (!next && publicLeft(topic, results) > 0) toStudy();
    else {
      setCurrent(next);
      if (next) setVisited([...visited, next.id]);
    }
  };
  return (
    <PublicPuzzleView
      key={visited.length}
      puzzle={current}
      kept={results[publicResultId(topic, current.id)]?.result}
      solved={PUBLIC_PER_TOPIC - publicLeft(topic, results)}
      onResult={(entry) =>
        setResults((all) => ({ ...all, [publicResultId(topic, current.id)]: entry }))
      }
      onNext={goNext}
    />
  );
}

function Header({ topic }: { topic: PublicTopic }) {
  const messages = useMessages();
  const navigate = useNavigate();
  const name = messages.study.topicNames[topic];
  usePageTitle(messages.pageTitles.puzzle(name));
  return (
    <header className={styles.header}>
      <BackButton onBack={() => void navigate('/study', { replace: true, viewTransition: true })} />
      <h1 className="t-nav-title">{name}</h1>
    </header>
  );
}

/** No puzzle to show: they could not be had, or every one is solved. As the hub's messages. */
function Notice({
  topic,
  icon,
  title,
  body,
  action,
}: {
  topic: PublicTopic;
  icon: IconName;
  title: string;
  body: string;
  action: { label: string; onPress(): void };
}) {
  return (
    <Page mode="scroll" floatingBar={false}>
      <Header topic={topic} />
      <section className={hub.section} role={icon === 'warning' ? 'alert' : 'status'}>
        <div className={`${hub.group} ${hub.message}`}>
          <span className={`icon-chip ${hub.messageChip}`} aria-hidden="true">
            <Icon name={icon} size={24} stroke={2.2} />
          </span>
          <p className={hub.messageTitle}>{title}</p>
          <p className="t-caption c-3">{body}</p>
          <button type="button" className={`btn-primary ${hub.wide}`} onClick={action.onPress}>
            {action.label}
          </button>
        </div>
      </section>
    </Page>
  );
}

function PublicPuzzleView({
  puzzle,
  kept,
  solved,
  onResult,
  onNext,
}: {
  puzzle: PublicPuzzle;
  kept: StudyResult['result'] | undefined;
  /** How many of the topic are solved. */
  solved: number;
  onResult(entry: StudyResult): void;
  onNext(): void;
}) {
  const messages = useMessages();
  const text = messages.study.puzzle;
  const practice = messages.study.practice;
  const wide = useWide();
  const [state, dispatch] = useReducer(
    (s: PublicState, a: PublicAction) => publicReducer(s, a, puzzle),
    undefined,
    initialPublic,
  );
  const { stage, at } = state;
  const line = useMemo(() => publicLine(puzzle), [puzzle]);
  const reader = line[0]?.color === 'white' ? 'black' : 'white';

  // The reader's move held on the board with its badge, then the stored reply, as in Study.
  useEffect(() => {
    if (stage !== 'right') return;
    const timer = window.setTimeout(() => dispatch({ type: 'reply' }), replyHoldMs('best'));
    return () => window.clearTimeout(timer);
  }, [stage]);

  // Hint: the piece to move picked up on the board, in the position it was asked for only. The
  // count picks it up again on a new press; once asked for, it is kept with the result.
  const [hint, setHint] = useState({ count: 0, at: 0 });
  const hintPick = useMemo(
    () =>
      hint.count > 0 && hint.at === at
        ? { square: puzzle.moves[at]!.slice(0, 2), at: hint.count }
        : null,
    [hint, at, puzzle],
  );

  const saved = useRef<string | null>(null);
  useEffect(() => {
    const result = publicResult(state, kept);
    const key = `${state.stage}:${state.tries}`;
    if (!result || saved.current === key) return;
    saved.current = key;
    const entry: StudyResult = {
      result,
      at: Date.now(),
      tries: state.tries,
      ...(hint.count > 0 ? { hint: true as const } : {}),
    };
    onResult(entry);
    void local.setStudyResult(publicResultId(puzzle.topic, puzzle.id), entry).catch(() => {});
  }, [state, kept, puzzle, onResult, hint]);

  const tryAgain = () => dispatch({ type: 'try-again' });
  const hintTool: Tool = {
    icon: 'bulb',
    label: text.hint,
    aria: text.hint,
    key: 'hint',
    run: () => {
      // After a wrong move: back to the position first, then the hint there.
      tryAgain();
      setHint(({ count }) => ({ count: count + 1, at }));
    },
  };
  const answerTool: Tool = {
    icon: 'hint',
    label: text.answer,
    aria: text.showAnswer,
    run: () => {
      // A hint asked for is over: Try again after the answer must not pick the piece up again.
      setHint(({ count }) => ({ count, at: 0 }));
      dispatch({ type: 'show' });
    },
  };
  const skipTool: Tool = {
    icon: 'last',
    label: text.skip,
    aria: text.skip,
    key: 'skip',
    run: onNext,
  };
  const tryAgainTool = (primary: boolean): Tool => ({
    icon: 'undo',
    label: text.tryAgain,
    aria: text.tryAgain,
    primary,
    run: tryAgain,
  });
  const nextTool: Tool = {
    icon: 'chevron',
    label: text.nextPuzzle,
    aria: text.nextPuzzle,
    primary: true,
    key: 'nextPuzzle',
    run: onNext,
  };

  // The card over the board: what happened, and what can be done next. A right move is the
  // engine's first (checked before it was shipped), so it is Best; no engine has looked at a wrong
  // one, so that has no quality name and no badge.
  const source = practice.source(puzzle.rating);
  const last = state.own ?? line[at - 1];
  const rightSan = line[stage === 'find' ? at - 2 : at - 1]?.san ?? '';
  let card: { category: MoveCategory | null; title: string; line: ReactNode; tools: Tool[] };
  switch (stage) {
    case 'find':
      card = {
        ...(at === 1
          ? { category: null, title: practice.findBest(reader), line: source }
          : {
              category: 'best' as const,
              title: practice.rightTitle(rightSan),
              line: practice.rightLine,
            }),
        // Before a first try Skip (nothing saved), the answer after.
        tools: [hintTool, state.tries === 0 ? skipTool : answerTool],
      };
      break;
    case 'right':
      card = {
        category: 'best',
        title: practice.rightTitle(rightSan),
        line: practice.rightLine,
        tools: [],
      };
      break;
    case 'wrong':
      card = {
        category: null,
        title: practice.wrongTitle(last?.san ?? ''),
        line: text.lookAgain,
        tools: [hintTool, answerTool, tryAgainTool(true)],
      };
      break;
    case 'solved':
      card = {
        category: 'best',
        title: practice.solvedTitle,
        // Played out after the answer: solved, but not found.
        line: state.answerSeen ? source : practice.solvedLine,
        tools: [nextTool],
      };
      break;
    case 'shown':
      card = {
        category: 'best',
        title: text.shownTitle(last?.san ?? ''),
        line: source,
        tools: [tryAgainTool(false), nextTool],
      };
      break;
  }
  const badge = card.category ? badgeFor(card.category) : null;
  const keys = usePuzzleKeys(card.tools, tryAgain);

  const { fen, lastMove } = publicBoard(puzzle, state);
  const movable = stage === 'find';
  const play = (uci: string, on: string) => dispatch({ type: 'move', uci, on });
  // A badge on the reader's right moves only, never on the replies.
  const boardCategory = stage === 'find' || stage === 'wrong' ? null : ('best' as const);
  const lastName = last
    ? `${last.moveNumber}${last.color === 'white' ? '.' : '...'} ${last.san}`
    : '';
  const topic = messages.study.topicNames[puzzle.topic];

  const header = <Header topic={puzzle.topic} />;
  const progress = (
    <div className={styles.progress} data-progress="">
      <p className={`${styles.progressText} t-caption c-2 tabular`}>
        <span className={styles.progressSource}>
          <span>{practice.progressTopic(topic)}</span>
          {practice.progress}
        </span>
        <span>{text.solved(solved)}</span>
      </p>
      <span className={styles.progressBar} aria-hidden="true">
        <span style={{ '--done': solved / PUBLIC_PER_TOPIC } as CSSProperties} />
      </span>
    </div>
  );
  const resultCard = (
    <section className={styles.card} aria-live="polite" aria-label={topic} data-stage={stage}>
      <div className={styles.cardHead}>
        {badge && <ListBadge badge={badge} className={styles.cardBadge} />}
        <p className={styles.cardTitle}>{card.title}</p>
      </div>
      <p className={`${styles.cardLine} t-body c-2`}>{card.line}</p>
    </section>
  );
  const board = (
    <div className={styles.boardRow}>
      <span className={styles.noBar} />
      <ReviewBoard
        fen={fen}
        lastMove={lastMove}
        orientation={reader}
        palette={DEFAULT_PALETTE}
        label={
          boardCategory
            ? messages.review.boardAfterCategory(lastName, boardCategory)
            : messages.review.boardAfter(lastName)
        }
        ply={last?.ply ?? 0}
        category={boardCategory}
        stepped={boardCategory !== null}
        movable={movable ? reader : null}
        onMove={play}
        checking={false}
        pick={hintPick}
      />
    </div>
  );
  const moveField = (
    <MoveField
      fen={fen}
      active={movable}
      onMove={play}
      help={wide}
      revealed={keys.revealed}
      className={styles.moveField}
    />
  );
  // The stored reply, which only the board shows, for a screen reader.
  const replyNote = (
    <p className="visually-hidden" aria-live="polite">
      {stage === 'find' && at > 1 ? practice.replied(last?.san ?? '') : ''}
    </p>
  );
  const keysSheet = <ShortcutsHelp list="study" open={keys.help} onClose={keys.closeHelp} />;
  const actions = <PuzzleToolbar tools={card.tools} />;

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
