import { Link } from 'react-router';
import { STUDY_CATEGORIES, type StudyCategory, type StudyPuzzle } from '@/analysis';
import type { GameRecord } from '@/contract';
import { MiniBoard } from '@/ui/board/MiniBoard';
import { Group, Row } from '@/ui/components/GroupedList';
import { Icon } from '@/ui/components/Icon';
import type { IconName } from '@/ui/components/icons';
import { LargeTitle } from '@/ui/components/LargeTitle';
import { Page } from '@/ui/components/Page';
import { TabBar } from '@/ui/components/TabBar';
import { usePageTitle } from '@/ui/app/pageTitle';
import { useMessages } from '@/ui/i18n/LanguageContext';
import { formatShortDate, opponentOf } from '@/ui/model/games';
import { practicePath, publicLeft, showPublic } from './publicPuzzles';
import { hubState, leftIn, nextPuzzle, openPuzzles, puzzlePath } from './studyText';
import { useStudyPuzzles, type StudyPuzzles } from './useStudyPuzzles';
import styles from './StudyScreen.module.css';

const TOPIC_ICON: Record<StudyCategory, IconName> = {
  opening: 'studyOpening',
  middlegame: 'studyMiddlegame',
  endgame: 'studyEndgame',
  tactics: 'studyTactics',
};

/**
 * Study (R2, the hub the owner chose on 2026-12-07): the Next puzzle card on top, then the topic
 * list as Settings rows (a topic with none yet is not tappable), then, for a reader with few
 * puzzles of their own, the public ones (R5). Wide screens: card | lists.
 */
export function StudyScreen() {
  const text = useMessages().study;
  const study = useStudyPuzzles();
  usePageTitle(text.title);
  const state =
    study.status === 'ready'
      ? hubState({
          analysed: study.analysed,
          puzzles: study.puzzles.length,
          outdated: study.outdated,
        })
      : study.status;
  const others = study.status === 'ready' &&
    showPublic(openPuzzles(study.puzzles, study.results), study.results) && (
      <PublicGroup results={study.results} />
    );

  return (
    <Page mode="scroll" className={styles.twoColumn}>
      <header className={styles.header}>
        <LargeTitle>{text.title}</LargeTitle>
        <p className={`${styles.lede} t-body c-2`}>{text.lede}</p>
      </header>

      {state === 'loading' && <Loading label={text.loading} />}

      {state === 'error' && (
        <section className={styles.section} role="alert">
          <div className={`${styles.group} ${styles.message}`}>
            <span className={`icon-chip ${styles.messageChip}`} aria-hidden="true">
              <Icon name="warning" size={24} stroke={2.2} />
            </span>
            <p className={styles.messageTitle}>{text.failed}</p>
            <p className="t-caption c-3">{text.failedHint}</p>
            <button type="button" className={`btn-primary ${styles.wide}`} onClick={study.retry}>
              {text.retry}
            </button>
          </div>
        </section>
      )}

      {(state === 'no-games' || state === 'no-puzzles') && (
        <div className={styles.columns}>
          <Message
            title={state === 'no-games' ? text.noGamesTitle : text.noPuzzlesTitle}
            hint={
              state === 'no-games'
                ? text.noGamesHint
                : study.outdated > 0
                  ? // Some analyses are of an older version: updating them may give puzzles.
                    `${text.noPuzzlesHint} ${text.outdatedCount(study.outdated)}`
                  : text.noPuzzlesHint
            }
            className={styles.done}
          />
          {others}
        </div>
      )}

      {/* Only analyses of an older version: opening a game in Game Review updates it. */}
      {state === 'outdated' && (
        <div className={styles.columns}>
          <Message title={text.outdatedTitle} hint={text.outdatedHint} className={styles.done} />
          {others}
        </div>
      )}

      {state === 'ready' && (
        <div className={styles.columns}>
          <NextCard puzzle={nextPuzzle(study.puzzles, study.results)} games={study.games} />
          <Group title={text.topics} className={styles.section}>
            {STUDY_CATEGORIES.map((category) => {
              const total = study.puzzles.filter((p) => p.category === category).length;
              const left = leftIn(study.puzzles, study.results, category);
              const next = nextPuzzle(study.puzzles, study.results, category);
              // One line per topic (UX review 2026-12-11): the count, or "None yet" /
              // "All solved" in its place.
              return (
                <TopicRow
                  key={category}
                  topic={category}
                  left={left}
                  none={total === 0 ? text.noneYet : text.allSolved}
                  to={next ? puzzlePath(next.id, category) : undefined}
                />
              );
            })}
          </Group>
          <p className={`${styles.foot} t-caption c-3 tabular`}>
            {text.summary(study.puzzles.length, study.analysed)}
            {study.outdated > 0 && (
              <>
                <br />
                {text.outdatedCount(study.outdated)}
              </>
            )}
          </p>
          {others}
        </div>
      )}
      <TabBar />
    </Page>
  );
}

/** The public puzzles (R5): a topic each, all of them from the start. None is downloaded here. */
function PublicGroup({ results }: { results: StudyPuzzles['results'] }) {
  const text = useMessages().study;
  return (
    <Group title={text.practice.group} note={text.practice.note} className={styles.section}>
      {STUDY_CATEGORIES.map((topic) => {
        const left = publicLeft(topic, results);
        return (
          <TopicRow
            key={topic}
            topic={topic}
            left={left}
            none={text.allSolved}
            to={left > 0 ? practicePath(topic) : undefined}
          />
        );
      })}
    </Group>
  );
}

/** One topic on one line: its name, then how many are left, or `none` in its place. */
function TopicRow({
  topic,
  left,
  none,
  to,
}: {
  topic: StudyCategory;
  left: number;
  none: string;
  /** Nothing left: no address, so the row cannot be tapped. */
  to: string | undefined;
}) {
  const text = useMessages().study;
  const name = text.topicNames[topic];
  return (
    <Row
      icon={TOPIC_ICON[topic]}
      label={
        to ? (
          <>
            {name}
            <span className="visually-hidden">{text.left(left)}</span>
          </>
        ) : (
          name
        )
      }
      value={to ? <span aria-hidden="true">{left}</span> : <span className="c-3">{none}</span>}
      to={to}
    />
  );
}

/** The puzzle to practise next, with its position; or, when all are solved, where to get more. */
function NextCard({
  puzzle,
  games,
}: {
  puzzle: StudyPuzzle | null;
  games: ReadonlyMap<string, GameRecord>;
}) {
  const messages = useMessages();
  const text = messages.study;
  const game = puzzle ? games.get(puzzle.gameId) : undefined;
  const move = puzzle && game ? game.moves[puzzle.ply - 1] : undefined;
  if (!puzzle || !game || !move) {
    // No "Next puzzle" heading over it: there is none left (owner, 2026-12-07).
    return <Message title={text.doneTitle} hint={text.doneHint} className={styles.done} />;
  }
  const side = puzzle.color;
  const mover = puzzle.color === 'white' ? game.white.name : game.black.name;
  const time = puzzle.timeClass ? messages.timeClass[puzzle.timeClass].toLowerCase() : null;
  const from = text.fromGame(time, opponentOf(game, mover));
  const date = formatShortDate(puzzle.playedAt);
  return (
    <section className={styles.section} aria-labelledby="next-puzzle">
      <h2 id="next-puzzle" className={styles.groupTitle}>
        {text.nextPuzzle}
      </h2>
      <div className={`${styles.group} ${styles.next}`}>
        <MiniBoard
          fen={move.fenBefore}
          lastMove={game.moves[puzzle.ply - 2]?.uci ?? null}
          palette="wood"
          orientation={puzzle.color}
          className={styles.nextBoard}
        />
        <div className={styles.nextText}>
          <p className="t-caption c-2">
            {text.topicNames[puzzle.category]}
            {date && ` · ${date}`}
          </p>
          <p className={styles.nextTitle}>{text.findMove(side)}</p>
          <p className="t-caption c-3">{from}</p>
        </div>
        <Link
          to={puzzlePath(puzzle.id)}
          viewTransition
          aria-label={text.startLabel(side, from)}
          className={`btn-primary ${styles.nextButton}`}
        >
          {text.start}
        </Link>
      </div>
    </section>
  );
}

/** Nothing to practise yet: what is missing, the next step, and the way to My Games. */
function Message({ title, hint, className }: { title: string; hint: string; className?: string }) {
  const text = useMessages().study;
  return (
    <section className={className ? `${styles.section} ${className}` : styles.section}>
      <div className={`${styles.group} ${styles.message}`}>
        <span className={`icon-chip ${styles.messageChip}`} aria-hidden="true">
          <Icon name="tabStudy" size={24} stroke={2.2} />
        </span>
        <p className={styles.messageTitle}>{title}</p>
        <p className="t-caption c-3">{hint}</p>
        <Link to="/games" viewTransition className={`btn-primary ${styles.wide}`}>
          {text.goToGames}
        </Link>
      </div>
    </section>
  );
}

/** While the puzzles are read: the card and the list as breathing placeholders. */
function Loading({ label }: { label: string }) {
  return (
    <div className={styles.columns} aria-busy="true">
      <p role="status" className="visually-hidden">
        {label}
      </p>
      <div aria-hidden="true" className={styles.section}>
        <div className={`${styles.group} ${styles.next}`}>
          <span className={`${styles.skel} ${styles.skelBoard}`} />
          <span className={styles.skelLines}>
            <span className={styles.skel} />
            <span className={`${styles.skel} ${styles.skelShort}`} />
          </span>
        </div>
      </div>
      <div aria-hidden="true" className={`${styles.section} ${styles.group} ${styles.skelList}`}>
        {STUDY_CATEGORIES.map((category) => (
          <div key={category} className={styles.skelRow}>
            <span className={`${styles.skel} ${styles.skelChip}`} />
            <span className={styles.skelLines}>
              <span className={styles.skel} />
              <span className={`${styles.skel} ${styles.skelShort}`} />
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
