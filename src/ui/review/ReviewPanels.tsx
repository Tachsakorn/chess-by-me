import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Color, GameRecord, MoveCategory } from '@/contract';
import type { EngineLoad, Failure } from '@/ui/app/analysisQueue';
import { reloadApp, useAppUpdate } from '@/ui/app/appUpdate';
import { useMessages } from '@/ui/i18n/LanguageContext';
import { sideAccuracy } from '@/ui/model/games';
import type { AnalysisState } from './analysisState';
import { badgeFor, bookRange, listBadge, type Badge } from './badge';
import { BadgeMark } from './BoardBadge';
import {
  moveRows,
  moveText,
  qualityTone,
  rowScrollTop,
  type KeyMoment,
  type SecondLine,
} from './panel';
import type { TryText } from './tryPanel';
import styles from './ReviewScreen.module.css';

/**
 * The phone card's title, "d5 is inaccurate": the move is never cut, so on a narrow card only the
 * words after it shorten ("d5 is inacc…").
 */
function TitleOfMove({ san, category }: { san: string; category: MoveCategory }) {
  const text = useMessages().review;
  return (
    <span className={styles.cardTitle}>
      <span className={styles.cardTitleMove}>{san}</span>
      <span className={`${styles.cardTitleRest} ${styles.ellipsis}`}>
        {text.afterMove(category)}
      </span>
    </span>
  );
}

/**
 * The category pill of the Move panel (v6, owner 2026-11-30): the badge's mark in a 20px circle of
 * the category's icon colour, then the name in its -text shade, on a pale tint of that colour.
 */
function CategoryPill({
  category,
  label,
}: {
  category: Parameters<typeof qualityTone>[0] | null;
  label: string;
}) {
  const tone = category ? qualityTone(category) : null;
  const badge = category ? badgeFor(category) : null;
  return (
    <span className={`${styles.badge} ${tone ? (styles[`pill-${tone}`] ?? '') : ''} t-label w-700`}>
      <span
        aria-hidden="true"
        className={`${styles.qmark} ${
          category ? toneClass(category, 'fill') : styles['fill-checking']
        }`}
      >
        {/* A written mark ("?!") is a drawing, so it stays out of the panel's text: the move
            label already ends with it. */}
        {badge && <BadgeMark mark={badge.mark} iconClassName={styles.qmarkIcon} />}
      </span>
      {label}
    </span>
  );
}

export const toneClass = (category: Parameters<typeof qualityTone>[0], prefix: 'fill' | 'text') => {
  const tone = qualityTone(category);
  // Book has a dot colour but no text colour (owner, 2026-11-15): no `text-book` class.
  return tone
    ? (styles[`${prefix}-${tone}`] ?? '')
    : prefix === 'fill'
      ? styles['fill-neutral']
      : '';
};

/**
 * On a narrow board the evaluation at the end of the Move panel's first line gives way rather
 * than spill out of the panel. `key` names what the line shows; the ref goes on the line.
 */
function useEvalFit(key: string) {
  const head = useRef<HTMLDivElement>(null);
  const [evalFit, setEvalFit] = useState({ key, hide: false });
  const hide = evalFit.key === key && evalFit.hide;
  useLayoutEffect(() => {
    const element = head.current;
    if (element && !hide && element.scrollWidth > element.clientWidth + 1) {
      setEvalFit({ key, hide: true });
    }
  }, [key, hide]);
  return [head, hide] as const;
}

/**
 * "Analysis didn't finish. Tap to try again.", with the reason's code under it (Fable review 1.1
 * B8-01). When a newer build is on the server (B1-02) a retry would fail the same way: the line
 * says "A new version is ready. Tap to reload" instead.
 */
function RetryLine({ onRetry, failure }: { onRetry(): void; failure?: Failure | null }) {
  const text = useMessages();
  const ready = useAppUpdate((s) => s.ready);
  if (ready) {
    return (
      <button type="button" className={`${styles.retry} t-body pressable`} onClick={reloadApp}>
        {text.update.ready}
      </button>
    );
  }
  return (
    <>
      <button type="button" className={`${styles.retry} t-body pressable`} onClick={onRetry}>
        {text.review.stopped}
      </button>
      {failure && (
        <p className={`${styles.details} t-caption c-2`}>{text.review.details(failure.code)}</p>
      )}
    </>
  );
}

interface MovePanelProps {
  game: GameRecord;
  state: AnalysisState;
  ply: number;
  /** 0..100 while this game is being analysed. */
  percent: number;
  /** The engine being made ready for this game (A8-01, 1.1.1); null otherwise. */
  download: EngineLoad;
  stopped: boolean;
  /** Why the last run failed, when it did. */
  failure?: Failure | null;
  onRetry(): void;
  /**
   * The quality card of a phone (Walnut + Forest, 2026-12-01, drawing FINAL 3): a large badge,
   * "Re1 is excellent", the evaluation after the move, and one line: the win chance and the move
   * the engine preferred.
   */
  card?: boolean;
}

/** The move on the board: its category, the evaluation, and what was better (BRIEF-UI 6.2). */
export function MovePanel({
  game,
  state,
  ply,
  percent,
  download,
  stopped,
  failure = null,
  onRetry,
  card = false,
}: MovePanelProps) {
  const text = useMessages();
  const progress =
    download === 'device'
      ? text.review.loadingEngine
      : download !== null
        ? text.review.downloading(download)
        : text.review.analyzing(percent);
  const shown = moveText(game, state, ply);
  const [head, hideEval] = useEvalFit(
    shown.kind === 'move' ? `${shown.label}|${shown.evalText}` : '',
  );

  if (shown.kind === 'start') {
    // The start position says how the analysis is doing too, so a stopped one is seen at once
    // (Fable review A6-03).
    const unfinished = state.phase !== 'done';
    return (
      <>
        <p className="t-body">{text.review.start}</p>
        {unfinished && stopped ? (
          <RetryLine onRetry={onRetry} failure={failure} />
        ) : unfinished ? (
          <p className={`${styles.line2} t-body tabular`}>{progress}</p>
        ) : (
          <>
            <p className={`${styles.line3} t-body c-2`}>
              {card ? text.review.startHint : text.review.startHintWide}
            </p>
            {/* Analysed: the pieces can be moved (owner, 2026-11-16). */}
            <p className={`${styles.line3} t-body c-2`}>{text.review.tryLine.startHint}</p>
          </>
        )}
      </>
    );
  }
  if (shown.kind === 'analyzing') {
    const move = game.moves[ply - 1]!;
    const label = `${move.moveNumber}${move.color === 'white' ? '.' : '...'} ${move.san}`;
    return (
      <>
        <div className={styles.moveHead}>
          <span className="t-move-title">{label}</span>
        </div>
        {stopped ? (
          <RetryLine onRetry={onRetry} failure={failure} />
        ) : (
          <p className={`${styles.line2} t-body tabular`}>{progress}</p>
        )}
      </>
    );
  }

  const { line2, line3 } = shown;
  const opening = state.opening?.name ?? null;
  if (card) {
    const move = game.moves[ply - 1]!;
    // Before and after, as the Move panel always showed (1.1.1, Fable review 1.1 B6-02).
    const after = shown.evalText;
    const badge = badgeFor(shown.category);
    return (
      <>
        <div className={styles.cardHead}>
          <span
            aria-hidden="true"
            className={`${styles.cardBadge} ${toneClass(shown.category, 'fill')}`}
          >
            {badge && <BadgeMark mark={badge.mark} iconClassName={styles.cardBadgeIcon} />}
          </span>
          <TitleOfMove san={move.san} category={shown.category} />
          {after && <span className={`${styles.cardEval} tabular`}>{after}</span>}
        </div>
        {/* The better move first, so a one-line card on a short phone still names it (UX review
            2026-12-11): "Better was 8... Nh6. Win chance dropped 6%." */}
        <p className={`${styles.cardText} t-body`}>
          {line3 && (
            <>
              {line3.kind === 'better' ? text.review.betterWas : text.review.bestWas}{' '}
              <b className={styles.best}>{line3.best}</b>.{' '}
            </>
          )}
          {line2.kind === 'book' && opening
            ? opening
            : sentence(secondLine(text.review, line2, opening))}
        </p>
      </>
    );
  }
  return (
    <>
      <div ref={head} className={styles.moveHead}>
        <span className="t-move-title">{shown.label}</span>
        <CategoryPill category={shown.category} label={text.category[shown.category]} />
        {shown.evalText && !hideEval && (
          <span className={`${styles.eval} t-body w-700 c-3 tabular`}>{shown.evalText}</span>
        )}
      </div>
      {/* No room beside the move (a short screen, where the panel is as narrow as the board):
          the figures take a line of their own, where "Win chance dropped" is left out (1.1.1,
          Fable review 1.1 B6-02). */}
      {shown.evalText && hideEval && (
        <p className={`${styles.evalLine} t-body w-700 c-3 tabular`}>{shown.evalText}</p>
      )}
      <p className={`${styles.line2} ${styles.chance} t-body`}>
        {secondLine(text.review, line2, opening)}
      </p>
      {line3 && (
        <p className={`${styles.line3} ${styles.ellipsis} t-body c-2`}>
          {line3.kind === 'better' ? text.review.betterWas : text.review.bestWas}{' '}
          <b className={styles.best}>{line3.best}</b>
          {line3.rest && ` ${line3.rest}`}
        </p>
      )}
    </>
  );
}

/** A line that ends a sentence: a full stop added when it has none. */
const sentence = (line: string) => (/[.!?]$/.test(line) ? line : `${line}.`);

/** What the Move panel says of a move of the reader's own line, in words. */
export function tryWords(
  text: ReturnType<typeof useMessages>,
  shown: TryText,
): { second: string | null; third: string | null } {
  const words = text.review.tryLine;
  if (shown.kind === 'failed') return { second: null, third: null };
  if (shown.kind === 'checking') {
    return {
      second: words.checkingMove,
      third: shown.gameMove ? words.gameMoveWas(shown.gameMove) : null,
    };
  }
  const { compare } = shown;
  return {
    second: !compare
      ? null
      : compare.kind === 'same'
        ? words.same
        : compare.kind === 'better'
          ? words.better(compare.gameMove)
          : words.worse(compare.gameMove),
    third: shown.reply ? `${words.bestReply} ${shown.reply}` : null,
  };
}

/**
 * The Move panel for a move of the reader's own line (owner, 2026-11-16): the move with
 * "Checking" while the engine thinks, then its category, the evaluation before and after, how it
 * did against the game move (the first move of the line only) and the engine's best reply.
 */
export function TryPanel({
  shown,
  onRetry,
  card = false,
}: {
  shown: TryText;
  onRetry(): void;
  /** The phone's card (2026-12-01): as the Move card, "Nh6 is best", the figures, the words. */
  card?: boolean;
}) {
  const text = useMessages();
  const { second, third } = tryWords(text, shown);
  const [head, hideEval] = useEvalFit(
    shown.kind === 'result' ? `${shown.label}|${shown.category}|${shown.evalText}` : shown.kind,
  );
  if (card && shown.kind === 'result') {
    const badge = badgeFor(shown.category);
    const words = [second, third].filter(Boolean).map((line) => sentence(line!));
    return (
      <>
        <div className={styles.cardHead}>
          <span
            aria-hidden="true"
            className={`${styles.cardBadge} ${toneClass(shown.category, 'fill')}`}
          >
            {badge && <BadgeMark mark={badge.mark} iconClassName={styles.cardBadgeIcon} />}
          </span>
          <TitleOfMove san={shown.san} category={shown.category} />
          {shown.evalText && <span className={`${styles.cardEval} tabular`}>{shown.evalText}</span>}
        </div>
        {words.length > 0 && <p className={`${styles.cardText} t-body`}>{words.join(' ')}</p>}
      </>
    );
  }
  return (
    <>
      <div ref={head} className={styles.moveHead}>
        <span className="t-move-title">{shown.label}</span>
        {shown.kind !== 'failed' && (
          <CategoryPill
            category={shown.kind === 'result' ? shown.category : null}
            label={
              shown.kind === 'result' ? text.category[shown.category] : text.review.tryLine.checking
            }
          />
        )}
        {shown.kind === 'result' && shown.evalText && !hideEval && (
          <span className={`${styles.eval} t-body w-700 c-3 tabular`}>{shown.evalText}</span>
        )}
      </div>
      {shown.kind === 'failed' && <RetryLine onRetry={onRetry} />}
      {second && <p className={`${styles.line2} ${styles.ellipsis} t-body`}>{second}</p>}
      {third && (
        <p
          className={`${second ? styles.line3 : styles.line2} ${styles.tryExtra} ${styles.ellipsis} t-body c-2`}
        >
          {third}
        </p>
      )}
    </>
  );
}

/** The second line of the Move panel, in words. */
export function secondLine(
  text: ReturnType<typeof useMessages>['review'],
  line: SecondLine,
  /** The game's opening, said for a book move in place of "Book move" (UX review 2026-12-11). */
  opening: string | null = null,
): string {
  switch (line.kind) {
    case 'dropped':
      return text.winDropped(line.percent);
    case 'held':
      return text.winHeld;
    case 'best':
      return text.bestMove;
    case 'checkmate':
      return text.checkmate;
    case 'book':
      return opening ?? text.bookMove;
    case 'lost':
      return text.alreadyLost;
    case 'winning':
      return text.stillWinning;
    case 'missedMate':
      return text.missedMate(line.moves);
  }
}

interface SummaryPanelProps {
  game: GameRecord;
  state: AnalysisState;
  moments: readonly KeyMoment[];
  onPick(ply: number): void;
  /** The evaluation graph, under the accuracies (UI v5). */
  graph: ReactNode;
}

/**
 * Both accuracies, the evaluation graph under them (UI v5), then up to three turning points
 * (BRIEF-UI 6.2, Summary). The graph takes the height the panel has to spare.
 */
export function SummaryPanel({ game, state, moments, onPick, graph }: SummaryPanelProps) {
  const text = useMessages();
  const row = useRef<HTMLDivElement>(null);
  const key = moments.map((m) => m.ply).join(',');
  // Fewer chips rather than a second line when they do not fit; counted again for new chips.
  const [fit, setFit] = useState({ key, count: moments.length });
  const count = fit.key === key ? fit.count : moments.length;
  useLayoutEffect(() => {
    const element = row.current;
    if (element && count > 0 && element.scrollWidth > element.clientWidth + 1) {
      setFit({ key, count: count - 1 });
    }
  }, [count, key]);

  const accuracy = (value: number | undefined, side: Color) =>
    sideAccuracy(value, game, side, text.game.noValue);

  return (
    <>
      {/* One scoresheet line (UX review 2026-12-11, owner): "Accuracy  EricRosen 94.1  ni5hu
          88.5", so the graph of the game gets the height. */}
      <p className={styles.accuracies}>
        <span className="t-caption w-600 c-3">{text.review.accuracy}</span>
        {(['white', 'black'] as const).map((side) => (
          <span key={side} className={styles.accuracyCell}>
            <span className={`${styles.ellipsis} t-caption w-600 c-2`}>{game[side].name}</span>{' '}
            <span className={styles.accuracyFigure}>
              {accuracy(state[side]?.accuracy, side)}
            </span>
          </span>
        ))}
      </p>
      {graph}
      <div ref={row} className={styles.chips}>
        {moments.slice(0, count).map((moment) => (
          <button
            key={moment.ply}
            type="button"
            className={`${styles.chip} t-caption w-600 pressable tap-area`}
            onClick={() => onPick(moment.ply)}
          >
            {moment.label}
          </button>
        ))}
      </div>
    </>
  );
}

/** A badge in a move list: the circle with its mark, hidden from screen readers. */
export function ListBadge({ badge, className = '' }: { badge: Badge; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`${styles.tableBadge} ${styles[`fill-${badge.tone}`] ?? ''} ${className}`}
    >
      <BadgeMark mark={badge.mark} iconClassName={styles.tableIcon} />
    </span>
  );
}

interface MoveTableProps {
  game: GameRecord;
  state: AnalysisState;
  ply: number;
  onGoTo(ply: number): void;
  /** All Moves in the sheet of a phone or an upright iPad: 32px rows, no box (UI v5). */
  compact?: boolean;
}

/**
 * Every move as a table, one full move per row: number, White, Black (owner, 2026-11-15). On an
 * iPad in landscape it sits under the Move / Summary panel, always shown; elsewhere it is the All
 * Moves tab (`compact`, UI v5). The move on the board stands out and stays in view; the compact
 * table scrolls to whole rows, never half a row at its top (owner, 2026-11-30).
 */
export function MoveTable({ game, state, ply, onGoTo, compact = false }: MoveTableProps) {
  const text = useMessages();
  const list = useRef<HTMLOListElement>(null);
  const rows = useMemo(() => moveRows(game), [game]);
  const book = bookRange(state.reviews.map((review) => review?.category));

  useEffect(() => {
    const element = list.current;
    if (!element) return;
    const current = element.querySelector('[aria-current="true"]');
    // At the start position no move is on the board: back to the first row.
    if (!current) {
      if (compact && ply <= 0) element.scrollTop = 0;
      return;
    }
    const row = current.closest('li');
    if (!compact || !row) {
      current.scrollIntoView({ block: 'nearest' });
      return;
    }
    const rowHeight = row.getBoundingClientRect().height;
    const index = [...element.children].indexOf(row);
    if (rowHeight <= 0 || index < 0) return;
    element.scrollTop = rowScrollTop({
      top: element.scrollTop,
      view: element.clientHeight,
      index,
      rowHeight,
    });
  }, [ply, compact]);

  const cell = (at: number | null) => {
    if (at === null) return <span />;
    const move = game.moves[at - 1]!;
    const category = state.reviews[at - 1]?.category;
    const badge = category ? listBadge(category, at, book) : null;
    const on = at === ply;
    return (
      <button
        type="button"
        aria-current={on ? 'true' : undefined}
        className={`${styles.tableMove} ${on ? styles.tableOn : ''} tap-area`}
        onClick={() => onGoTo(at)}
      >
        <span className={styles.tableBadgeSlot} aria-hidden="true">
          {badge && <ListBadge badge={badge} />}
        </span>
        {move.san}
        {category && <span className="visually-hidden">, {text.category[category]}</span>}
      </button>
    );
  };

  return (
    <ol
      ref={list}
      aria-label={text.review.tabs.moves}
      className={`${styles.moveTable}${compact ? ` ${styles.compactTable}` : ''} ${compact ? 't-body' : 't-body-lg'} tabular`}
    >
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
