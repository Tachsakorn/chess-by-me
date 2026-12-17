/**
 * Analyse games, in the Mirror's grey box (owner, 2026-11-28; docs/mirror-analyse-plan.md): three
 * buttons with their estimated time, then the progress of the batch with the time left and Cancel.
 * The batch runs through the app's analysis queue and goes on when the user leaves the page.
 */
import { useEffect, useMemo, useState } from 'react';
import { prefetchAnalysisEngine } from '@/analysis';
import { deviceEngineCount } from '@/analysis/engineCount';
import { analysisOptions } from '@/ui/app/analysisDepth';
import { measuredRate } from '@/ui/app/analysisRate';
import { useApp } from '@/ui/app/appStore';
import { useMessages } from '@/ui/i18n/LanguageContext';
import type { ConnectedAccount } from '@/ui/model/accounts';
import { progressOf, useAnalyseBatch } from './analyseBatch';
import {
  batchButtons,
  defaultRate,
  estimateSeconds,
  friendlyDuration,
  outcomeOf,
  pickGames,
  positionsOf,
  type Outcome,
} from './analysePlan';
import { TIER_MIN } from '@/analysis/mirror/profile';
import { bindWakeLock } from './batchWakeLock';
import { mirrorGames } from './setup';
import { deviceIsPhoneOrTablet } from './device';
import styles from './AnalyseGames.module.css';

/** The profile's tiers in order, for the step after one. */
const TIERS = ['rough', 'overall', 'phase', 'phase-clock'] as const;

// The screen stays on during a batch on a phone or a tablet (owner, 2026-11-28).
bindWakeLock();

export function AnalyseGames({ account }: { account: ConnectedAccount }) {
  const t = useMessages().mirror.analyse;
  const all = useApp((s) => s.games);
  const backfilled = useApp((s) => s.backfilled);
  // Mirror's games: the older ones brought for Study are left out (R4 Task 9).
  const games = useMemo(() => mirrorGames(all, backfilled), [all, backfilled]);
  const summaries = useApp((s) => s.summaries);
  const batch = useAnalyseBatch((s) => s.batch);
  const engines = useMemo(() => deviceEngineCount(), []);
  const phone = useMemo(() => deviceIsPhoneOrTablet(), []);
  const depth = analysisOptions().depth;
  const [measured, setMeasured] = useState<number | null>(null);
  const batchStatus = batch?.status;
  // Read again after a batch, which has measured this device.
  useEffect(() => {
    let live = true;
    void measuredRate(engines, depth).then((rate) => {
      if (live) setMeasured(rate);
    });
    return () => {
      live = false;
    };
  }, [engines, depth, batchStatus]);
  const rate = measured ?? defaultRate(engines, phone, depth);

  const open = useMemo(
    () =>
      pickGames(
        games.filter((game) => game.source === account.source),
        new Set(Object.keys(summaries)),
        Infinity,
      ),
    [games, summaries, account.source],
  );
  // Games left to analyse: the engine file is fetched now, so a batch starts without waiting for
  // it (speed round 1.4.1, A5). No engine is started until a button is pressed.
  const anyOpen = open.length > 0;
  useEffect(() => {
    if (anyOpen) prefetchAnalysisEngine();
  }, [anyOpen]);
  // Analysed games of this account now; grows live while a batch runs (summaries come in).
  const analysedNow = useMemo(
    () => games.filter((game) => game.source === account.source && summaries[game.id]).length,
    [games, summaries, account.source],
  );
  /** The button under the pointer or the keyboard focus; the caption tells its outcome. */
  const [selected, setSelected] = useState<number | null>(null);
  // The analysed games the next step needs, said when even every game left cannot reach it
  // ("Still a rough Mirror with all 3 games analyzed. The next step needs 10.", UX review
  // 2026-12-11).
  const needFor = (outcome: Outcome) => {
    const nextTier = TIERS[TIERS.indexOf(outcome.tier) + 1];
    const all = outcome.resulting === analysedNow + open.length;
    return nextTier && nextTier !== 'rough' && all ? TIER_MIN[nextTier] : null;
  };
  const tell = (outcome: Outcome) =>
    outcome.changes
      ? t.outcome(outcome.resulting, outcome.tier, false)
      : t.stays(
          outcome.resulting,
          outcome.tier === 'rough',
          outcome.next,
          outcome.tier === 'phase-clock',
          needFor(outcome),
        );
  const about = (seconds: number) => {
    const { hours, minutes } = friendlyDuration(seconds);
    return t.about(hours, minutes);
  };

  if (batch?.status === 'running') {
    const progress = progressOf(batch);
    return (
      <div className={styles.analyse}>
        <p className="t-body w-600">{t.title}</p>
        <div className={styles.progress}>
          <p className="t-body c-2" role="status" aria-live="polite">
            {progress.paused
              ? t.paused(progress.settled, progress.total)
              : t.progress(progress.settled, progress.total, about(progress.secondsLeft))}
          </p>
          <button
            type="button"
            className={`${styles.cancel} t-body w-600 pressable`}
            onClick={() => useAnalyseBatch.getState().cancel()}
          >
            {t.cancel}
          </button>
        </div>
        <p className={`${styles.outcome} t-caption c-2`} aria-live="polite">
          {(() => {
            // When this batch is done: the games analysed now plus those still to come.
            const left = progress.total - progress.settled;
            const outcome = outcomeOf(analysedNow, left, left);
            return t.outcome(outcome.resulting, outcome.tier, false);
          })()}
        </p>
      </div>
    );
  }

  const ended = batch ? progressOf(batch) : null;
  const buttons = batchButtons(open.length);
  const outcomes = buttons.map((button) => outcomeOf(analysedNow, button.count, open.length));
  // A selection on a button that is now disabled (the batch took the games) counts as none.
  const pointed = selected !== null && buttons[selected]?.enabled ? selected : null;
  const shown = pointed ?? buttons.findIndex((button) => button.enabled);
  const captionText =
    batch?.status === 'finished' && pointed === null
      ? (() => {
          const now = outcomeOf(analysedNow, 0, 0);
          return t.outcome(now.resulting, now.tier, true);
        })()
      : shown >= 0 && buttons[shown]?.enabled
        ? tell(outcomes[shown]!)
        : null;
  return (
    <div className={styles.analyse}>
      <p className="t-body w-600">{t.title}</p>
      {batch && ended && (batch.status === 'finished' || batch.done.length > 0) && (
        <p className="t-caption c-2 appear" role="status">
          {batch.status === 'finished'
            ? t.finished(batch.done.length)
            : t.stopped(batch.done.length)}
          {ended.failed > 0 && ` · ${t.failed(ended.failed)}`}
        </p>
      )}
      <div className={styles.buttons}>
        {buttons.map((button, index) => {
          const chosen = open.slice(0, button.count);
          const time = about(estimateSeconds(positionsOf(chosen), rate));
          return (
            <button
              key={button.size}
              type="button"
              className={`${styles.batch} pressable`}
              disabled={!button.enabled}
              aria-label={
                button.enabled ? t.buttonLabel(button.count, time, button.left) : undefined
              }
              onClick={() => {
                // The button gives way to the progress line: no pointer-leave will come.
                setSelected(null);
                useAnalyseBatch.getState().start(chosen, rate);
              }}
              onPointerEnter={() => setSelected(index)}
              onPointerLeave={() => setSelected(null)}
              onFocus={() => setSelected(index)}
              onBlur={() => setSelected(null)}
            >
              <span className="t-caption w-600">
                {button.left ? t.left(button.count) : t.games(button.count)}
              </span>
              {button.enabled && <span className={`${styles.time} t-caption`}>{time}</span>}
            </button>
          );
        })}
      </div>
      {captionText && (
        <p className={`${styles.outcome} t-caption c-2 appear`} aria-live="polite">
          {captionText}
        </p>
      )}
      {open.length === 0 && <p className="t-caption c-3">{t.noneLeft}</p>}
      {phone && open.length > 0 && <p className="t-caption c-3">{t.phoneNote}</p>}
    </div>
  );
}
