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
import { hubState, leftIn, nextPuzzle, puzzlePath } from './studyText';
import { useStudyPuzzles } from './useStudyPuzzles';
import styles from './StudyScreen.module.css';

const TOPIC_ICON: Record<StudyCategory, IconName> = {
  opening: 'studyOpening',
  middlegame: 'studyMiddlegame',
  endgame: 'studyEndgame',
  tactics: 'studyTactics',
};

/**
 * Study (R2, the hub the owner chose on 2026-12-07): the Next puzzle card on top, then the topic
 * list as Settings rows (a topic with none yet is not tappable). Wide screens: card | list.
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
        />
      )}

      {/* Only analyses of an older version: opening a game in Game Review updates it. */}
      {state === 'outdated' && <Message title={text.outdatedTitle} hint={text.outdatedHint} />}

      {state === 'ready' && (
        <>
          <div className={styles.columns}>
            <NextCard puzzle={nextPuzzle(study.puzzles, study.results)} games={study.games} />
            <Group title={text.topics} className={styles.section}>
              {STUDY_CATEGORIES.map((category) => {
                const total = study.puzzles.filter((p) => p.category === category).length;
                const left = leftIn(study.puzzles, study.results, category);
                const next = nextPuzzle(study.puzzles, study.results, category);
                const name = text.topicNames[category];
                return (
                  <Row
                    key={category}
                    icon={TOPIC_ICON[category]}
                    label={
                      next ? (
                        <>
                          {name}
                          <span className="visually-hidden">{text.left(left)}</span>
                        </>
                      ) : (
                        name
                      )
                    }
                    // One line per topic (UX review 2026-12-11): the count, or "None yet" /
                    // "All solved" in its place.
                    value={
                      next ? (
                        <span aria-hidden="true">{left}</span>
                      ) : (
                        <span className="c-3">{total === 0 ? text.noneYet : text.allSolved}</span>
                      )
                    }
                    to={next ? puzzlePath(next.id, category) : undefined}
                  />
                );
              })}
            </Group>
          </div>
          <p className={`${styles.foot} t-caption c-3 tabular`}>
            {text.summary(study.puzzles.length, study.analysed)}
            {study.outdated > 0 && (
              <>
                <br />
                {text.outdatedCount(study.outdated)}
              </>
            )}
          </p>
        </>
      )}
      <TabBar />
    </Page>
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
