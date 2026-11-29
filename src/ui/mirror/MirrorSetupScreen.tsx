import { useId, useState } from 'react';
import { useNavigate } from 'react-router';
import type { Color } from '@/contract';
import { LEVELS, profileRating, STRONG_RATING } from '@/analysis/mirror/levels';
import { BackButton } from '@/ui/components/BackButton';
import { Group, Row } from '@/ui/components/GroupedList';
import { Page } from '@/ui/components/Page';
import { Segmented } from '@/ui/components/Segmented';
import { ownerKey } from '@/data/local';
import { useApp } from '@/ui/app/appStore';
import { connectedAccounts } from '@/ui/model/accounts';
import type { AccountSource } from '@/data/ratings';
import { useMessages } from '@/ui/i18n/LanguageContext';
import { formatShortDate } from '@/ui/model/games';
import { TIME_CHOICES, type TimeChoice } from './game';
import { readChoices, saveChoices, type ColorChoice, type Mode, type PlayState } from './choices';
import { AnalyseGames } from './AnalyseGames';
import { AutoAdjust } from './AutoAdjust';
import { bucketOfChoice } from './setup';
import { importLine } from './importLine';
import { useMirrorProfile, type MirrorSource } from './useMirrorProfile';
import styles from './MirrorSetupScreen.module.css';

function updated(iso: string, today: string): string {
  return new Date(iso).toDateString() === new Date().toDateString() ? today : formatShortDate(iso);
}

/** How the account's games were imported, or how far the update running now has got. */
function ImportNote({ source, className }: { source: AccountSource; className: string }) {
  const t = useMessages().mirror.imported;
  const used = useApp((s) => s.games.filter((game) => game.source === source).length);
  const summary = useApp((s) => s.imports[source] ?? null);
  const progress = useApp((s) => s.importProgress[source] ?? null);
  const line = importLine(t, { source, used, summary, progress });
  return line === null ? null : <p className={className}>{line}</p>;
}

/** The grey box at the top: how close the mirror is (the brief), or the level without an account. */
function SourceBox({
  source,
  level,
  onLevel,
  time,
}: {
  source: MirrorSource;
  level: number;
  onLevel(level: number): void;
  /** The time picked below: the M6 lines are for its kind of game. */
  time: TimeChoice;
}) {
  const text = useMessages();
  const t = text.mirror;
  const levelNoteId = useId();
  const firstAccount = useApp((s) => connectedAccounts(s.accounts)[0]?.source ?? null);
  if (source.status === 'none' || source.status === 'error') {
    return (
      <Group className={styles.group}>
        {source.status === 'error' && (
          <p className={`${styles.boxLine} t-caption c-3`} role="status">
            {t.buildFailed}
          </p>
        )}
        <Row
          label={t.level}
          value={String(level)}
          note={source.status === 'none' ? t.levelNote : undefined}
          noteId={levelNoteId}
          overlay={
            <select
              aria-label={t.level}
              aria-describedby={source.status === 'none' ? levelNoteId : undefined}
              className={styles.select}
              value={level}
              onChange={(event) => onLevel(Number(event.target.value))}
            >
              {LEVELS.map((rating) => (
                <option key={rating} value={rating}>
                  {rating}
                </option>
              ))}
            </select>
          }
        />
      </Group>
    );
  }
  if (source.status === 'loading') {
    return (
      <div className={`${styles.box} squircle`} aria-busy="true">
        <p className="t-row c-3" role="status">
          {t.building}
        </p>
        {firstAccount && <ImportNote source={firstAccount} className="t-caption c-3" />}
      </div>
    );
  }
  const { profile, account } = source;
  const { confidence } = profile;
  const moves = Math.round(confidence.bookDepthPlies / 2);
  return (
    <div className={`${styles.box} squircle`}>
      <p className="t-row w-600">{t.account(account.username, account.source)}</p>
      {confidence.tier === 'rough' && (
        <p className={`${styles.rough} t-caption w-600`}>
          {t.rough} <span className="c-3">· {t.roughNote}</span>
        </p>
      )}
      {confidence.tier === 'rough' && (profileRating(profile) ?? 0) >= STRONG_RATING && (
        <p className="t-caption c-3">{t.nearEngine}</p>
      )}
      <ul className={styles.facts}>
        <li className="t-body c-2">{moves > 0 ? t.bookDepth(moves) : t.noBook}</li>
        <li className="t-body c-2">{t.learntFrom(confidence.analysedGames)}</li>
        <li className="t-caption c-3">
          {t.builtFrom(confidence.games, updated(profile.builtAt, t.today))}
          <ImportNote source={account.source} className="t-caption c-3" />
        </li>
      </ul>
      <AutoAdjust
        owner={ownerKey(account.source, account.username)}
        bucket={bucketOfChoice(time)}
      />
      <AnalyseGames account={account} />
    </div>
  );
}

/** Mirror setup (1.4, plan M4b; drawing 3 of docs/reports/mirror-screens.pdf). */
export function MirrorSetupScreen() {
  const text = useMessages();
  const t = text.mirror;
  const navigate = useNavigate();
  const source = useMirrorProfile();
  const [choices, setChoices] = useState(readChoices);
  // The time the user plays most, until they pick one here.
  const [picked, setPicked] = useState<TimeChoice | null>(null);
  const time = picked ?? (source.status === 'ready' ? source.defaultTime : '5+0');
  const modeNoteId = useId();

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
      <header className={styles.header}>
        <BackButton />
        <h1 className={`${styles.title} t-large-title`}>{t.title}</h1>
      </header>
      <div aria-live="polite">
        <SourceBox
          source={source}
          level={choices.level}
          onLevel={(level) => update({ level })}
          time={time}
        />
      </div>

      <section className={styles.section}>
        <h2 className={`${styles.label} t-caption w-600 c-3`}>{t.playAs}</h2>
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
      </section>

      <section className={styles.section}>
        <h2 className={`${styles.label} t-caption w-600 c-3`}>{t.time}</h2>
        <Segmented<TimeChoice>
          options={TIME_CHOICES.map((value) => ({ value, label: value }))}
          value={time}
          onChange={setPicked}
          size="large"
          kind="radio"
          label={t.time}
        />
      </section>

      <section className={styles.section}>
        <h2 className={`${styles.label} t-caption w-600 c-3`}>{t.mode}</h2>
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
        <p id={modeNoteId} className={`${styles.note} t-caption c-3`}>
          {t.modeNote}
        </p>
      </section>

      <div className={styles.spacer} />
      <button
        type="button"
        className={`${styles.primary} t-nav-title pressable`}
        disabled={source.status === 'loading'}
        onClick={play}
      >
        {t.play}
      </button>
    </Page>
  );
}
