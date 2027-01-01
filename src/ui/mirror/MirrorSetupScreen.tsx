import { useId, useState } from 'react';
import { useNavigate } from 'react-router';
import type { Color } from '@/contract';
import { LEVELS, profileRating, STRONG_RATING } from '@/analysis/mirror/levels';
import { TIER_MIN } from '@/analysis/mirror/profile';
import { ChoiceList } from '@/ui/components/ChoiceList';
import { ControlRow, Group, Row } from '@/ui/components/GroupedList';
import { Page } from '@/ui/components/Page';
import { Segmented } from '@/ui/components/Segmented';
import { TabBar } from '@/ui/components/TabBar';
import { ownerKey } from '@/data/local';
import { useApp } from '@/ui/app/appStore';
import { connectedAccounts } from '@/ui/model/accounts';
import type { AccountSource } from '@/data/ratings';
import { usePageTitle } from '@/ui/app/pageTitle';
import { useMessages } from '@/ui/i18n/LanguageContext';
import { formatShortDate } from '@/ui/model/games';
import { type TimeChoice } from './game';
import { readChoices, saveChoices, type ColorChoice, type Mode, type PlayState } from './choices';
import { AnalyseGames } from './AnalyseGames';
import { AutoAdjust } from './AutoAdjust';
import { bucketOfChoice } from './setup';
import { importLine } from './importLine';
import { TimeSheet, useTimeValue } from './TimeSheet';
import { useMirrorProfile, type MirrorSource } from './useMirrorProfile';
import { LargeTitle } from '@/ui/components/LargeTitle';
import styles from './MirrorSetupScreen.module.css';

function updated(iso: string, today: string): string {
  return new Date(iso).toDateString() === new Date().toDateString() ? today : formatShortDate(iso);
}

/** How the account's games were imported, or how far the update running now has got. */
function ImportNote({ source, className }: { source: AccountSource; className: string }) {
  const t = useMessages().mirror.imported;
  // Mirror's games: the older ones brought for Study are left out (R4 Task 9).
  const used = useApp(
    (s) => s.games.filter((game) => game.source === source && !s.backfilled.has(game.id)).length,
  );
  const summary = useApp((s) => s.imports[source] ?? null);
  const progress = useApp((s) => s.importProgress[source] ?? null);
  const line = importLine(t, { source, used, summary, progress });
  return line === null ? null : <p className={className}>{line}</p>;
}

const STEPS = ['rough', 'overall', 'phase', 'phase-clock'] as const;

/** How close the Mirror is (U5, as drawn): four steps, the profile's tiers, filled up to its own. */
function StepBar({ tier, games }: { tier: (typeof STEPS)[number]; games: number }) {
  const t = useMessages().mirror;
  const step = STEPS.indexOf(tier) + 1;
  return (
    <div className={styles.steps} role="img" aria-label={t.steps(step, games)}>
      <div className={styles.bar}>
        {STEPS.map((name, index) => (
          <span key={name} data-on={index < step ? '' : undefined} />
        ))}
      </div>
      <div className={`${styles.ticks} t-caption c-2 tabular`} aria-hidden="true">
        <span />
        <span>{TIER_MIN.overall}</span>
        <span>{TIER_MIN.phase}</span>
        <span>{TIER_MIN['phase-clock']}</span>
      </div>
    </div>
  );
}

/**
 * The status card at the top (U5: one ledge card, as drawn): how close the mirror is, or that it
 * is being built. Without a Mirror there is no card: the Level row is in the Game group.
 */
function StatusCard({ source }: { source: MirrorSource }) {
  const t = useMessages().mirror;
  const accounts = useApp((s) => s.accounts);
  const firstAccount = connectedAccounts(accounts)[0]?.source ?? null;
  if (source.status === 'none') return null;
  if (source.status === 'error') {
    return (
      <p className={`${styles.failed} t-body c-2 appear`} role="status">
        {t.buildFailed}
      </p>
    );
  }
  if (source.status === 'loading') {
    return (
      <div className={styles.card} aria-busy="true">
        <p className={styles.cardTitle} role="status">
          {t.building}
        </p>
        {firstAccount && <ImportNote source={firstAccount} className="t-caption c-2" />}
      </div>
    );
  }
  const { profile, account } = source;
  const { confidence } = profile;
  const moves = Math.round(confidence.bookDepthPlies / 2);
  const analyzed = t.analyzedGames(confidence.analysedGames);
  // Four lines (UX review 2026-12-11, with the owner's #5): the account and when it was updated;
  // the label of the bar on the bar; the bar; the book and the games it was built from. The
  // import line only when games were left out.
  return (
    // a new element (key), so the profile eases in where "Building…" was
    <div key="ready" className={`${styles.card} appear`}>
      <div className={styles.cardHead}>
        <p className={`${styles.cardTitle} ${styles.ellipsis}`}>
          {t.account(account.username, account.source)}
        </p>
        <p className={`${styles.updated} t-caption c-2`}>
          {t.updated(updated(profile.builtAt, t.today))}
        </p>
      </div>
      <p className={`${styles.rough} t-caption w-600`}>
        {confidence.tier === 'rough' ? (
          <>
            {t.rough} <span className="w-400 c-2">· {analyzed}</span>
          </>
        ) : (
          <span className="w-400 c-2">{analyzed}</span>
        )}
      </p>
      {confidence.tier === 'rough' && (profileRating(profile) ?? 0) >= STRONG_RATING && (
        <p className="t-caption c-2">{t.nearEngine}</p>
      )}
      <StepBar tier={confidence.tier} games={confidence.analysedGames} />
      <div className={styles.built}>
        <p className="t-caption c-2">
          {moves > 0 ? t.bookDepth(moves) : t.noBook} · {t.builtFrom(confidence.games)}
        </p>
        <ImportNote source={account.source} className="t-caption c-2" />
      </div>
    </div>
  );
}

/** Mirror setup (1.4, plan M4b; drawing 3 of docs/reports/mirror-screens.pdf). */
export function MirrorSetupScreen() {
  const text = useMessages();
  const t = text.mirror;
  usePageTitle(t.title);
  const navigate = useNavigate();
  const source = useMirrorProfile();
  const [choices, setChoices] = useState(readChoices);
  // The time the user plays most, until they pick one here.
  const [picked, setPicked] = useState<TimeChoice | null>(null);
  const time = picked ?? (source.status === 'ready' ? source.defaultTime : '5+0');
  const levelNoteId = useId();
  const timeValue = useTimeValue();
  const [sheet, setSheet] = useState(false);

  const update = (next: Partial<typeof choices>) => {
    const all = { ...choices, ...next };
    setChoices(all);
    saveChoices(all);
  };

  const play = () => {
    const color: Color =
      choices.color === 'random' ? (Math.random() < 0.5 ? 'white' : 'black') : choices.color;
    const state: PlayState = {
      time,
      color,
      mode: choices.mode,
      level: source.status === 'ready' ? null : choices.level,
    };
    void navigate('/mirror/play', { state });
  };

  return (
    <Page mode="scroll" className={styles.page}>
      {/* U4: Mirror is a tab of the menu, a hub screen: no Back, the menu at the foot. */}
      <header className={styles.header}>
        <LargeTitle>{t.title}</LargeTitle>
      </header>
      {/* A wide screen (1024 and up) sets the status and Play on the left, the groups on the right;
          a phone keeps one column: the status, the Game group, Play, then the tuning group (UX
          review 2026-12-11, owner: no bar stuck above the menu). */}
      <div aria-live="polite" className={styles.lead}>
        <StatusCard source={source} />
      </div>

      <div className={styles.side}>
        <Group
          title={t.gameGroup}
          className={`${styles.group} ${styles.gameGroup}`}
          note={t.modeNote}
        >
          {(source.status === 'none' || source.status === 'error') && (
            <Row
              label={t.level}
              value={String(choices.level)}
              note={source.status === 'none' ? t.levelNote : undefined}
              noteId={levelNoteId}
              overlay={
                <ChoiceList
                  label={t.level}
                  describedBy={source.status === 'none' ? levelNoteId : undefined}
                  value={choices.level}
                  choices={LEVELS.map((rating) => ({ value: rating, label: String(rating) }))}
                  onChange={(level) => update({ level })}
                />
              }
            />
          )}
          <ControlRow label={t.playAs}>
            <Segmented<ColorChoice>
              options={(['white', 'random', 'black'] as const).map((value) => ({
                value,
                label: t.colors[value],
              }))}
              value={choices.color}
              onChange={(color) => update({ color })}
              size="large"
              kind="radio"
              label={t.playAs}
            />
          </ControlRow>
          <Row label={t.timeControl} value={timeValue(time)} onClick={() => setSheet(true)} />
          <ControlRow label={t.mode}>
            <Segmented<Mode>
              options={(['practice', 'serious'] as const).map((value) => ({
                value,
                label: t.modes[value],
              }))}
              value={choices.mode}
              onChange={(mode) => update({ mode })}
              size="large"
              kind="radio"
              label={t.mode}
            />
          </ControlRow>
        </Group>

        <div className={styles.playBar}>
          <button
            type="button"
            className={`${styles.primary} btn-primary`}
            disabled={source.status === 'loading'}
            aria-busy={source.status === 'loading'}
            onClick={play}
          >
            {source.status === 'ready' ? t.playMirror : t.play}
          </button>
        </div>

        {source.status === 'ready' && (
          // No heading (owner, 2026-12-01): Auto-adjust and Analyse games name themselves.
          <Group className={`${styles.group} ${styles.tuning} appear`}>
            <div className={styles.mirror}>
              <AutoAdjust
                owner={ownerKey(source.account.source, source.account.username)}
                bucket={bucketOfChoice(time)}
              />
              <AnalyseGames account={source.account} />
            </div>
          </Group>
        )}
      </div>

      <TimeSheet
        open={sheet}
        value={time}
        onPick={(next) => {
          setPicked(next);
          setSheet(false);
        }}
        onClose={() => setSheet(false)}
      />
      <TabBar />
    </Page>
  );
}
