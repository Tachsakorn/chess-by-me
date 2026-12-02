import { APP_ANALYSIS_OPTIONS, ENGINE_VERSION } from '@/analysis';
import {
  DEFAULT_DEPTH,
  DEPTH_CHOICES,
  parseDepth,
  readDepth,
  saveDepth,
  type DepthChoice,
} from '@/ui/app/analysisDepth';
import { useApp } from '@/ui/app/appStore';
import { offerHomeScreen, thisDevice } from '@/ui/app/homeScreen';
import { isSlowDepth } from '@/ui/review/depthChoice';
import { useId, useState } from 'react';
import { BUY_ME_A_COFFEE_URL } from '@/ui/app/config';
import { contactMailto } from '@/ui/app/contact';
import { lastAnalysisFailure } from '@/ui/app/analysisQueue';
import { BackButton } from '@/ui/components/BackButton';
import { Group, Row, SwitchRow } from '@/ui/components/GroupedList';
import { Page } from '@/ui/components/Page';
import { useMessages } from '@/ui/i18n/LanguageContext';
import { setSoundEnabled, soundEnabled } from '@/ui/sound/player';
import styles from './SettingsScreen.module.css';

/** Settings (BRIEF-UI 6.6). The whole page scrolls at every screen height (owner, 1.1 round 2:
 *  the Depth row made it taller than a 390x844 screen). Rows that only inform have no chevron. Appearance is hidden until
 *  there is a dark mode (BRIEF-UI 9, item 1); the Sound switch takes its place (owner,
 *  2026-11-16). */
export function SettingsScreen() {
  const text = useMessages();
  const accounts = useApp((s) => s.accounts);
  const [sound, setSound] = useState(soundEnabled);
  const [depth, setDepth] = useState(readDepth);
  const [homeScreen] = useState(() => offerHomeScreen(thisDevice()));
  const depthNoteId = useId();
  const t = text.settings;
  const depthName = (choice: DepthChoice) =>
    choice === DEFAULT_DEPTH ? t.depthDefault(choice) : String(choice);

  const account = (site: 'lichess' | 'chesscom') => {
    const name = accounts?.[site] ?? null;
    return (
      <Row
        label={text.sites[site]}
        icon="player"
        value={name ?? t.connect}
        dot={name !== null}
        dotLabel={name !== null ? t.connected : undefined}
        to={`/connect?site=${site}`}
        state={{ from: 'settings' }}
      />
    );
  };

  return (
    <Page mode="scroll" className={styles.page}>
      <header className={styles.header}>
        <BackButton />
        <h1 className={`${styles.title} t-large-title`}>{t.title}</h1>
      </header>
      <Group card title={t.groups.accounts} note={t.accountsNote} className={styles.group}>
        {account('lichess')}
        {account('chesscom')}
      </Group>
      <Group card title={t.groups.general} className={styles.group}>
        <SwitchRow
          label={t.sound}
          icon="play"
          checked={sound}
          onChange={(on) => {
            setSoundEnabled(on);
            setSound(on);
          }}
        />
      </Group>
      <Group card title={t.groups.analysis} note={t.analysisNote} className={styles.group}>
        <Row
          label={t.engine}
          icon="games"
          value={t.engineValue(ENGINE_VERSION, APP_ANALYSIS_OPTIONS.engine)}
        />
        {/* Read when each game's analysis starts (src/ui/app/analysisDepth.ts). */}
        <Row
          label={t.depth}
          icon="sliders"
          value={depthName(depth)}
          // 20 and 22 take much longer: said under the row (1.2).
          note={isSlowDepth(depth) ? t.depthSlow(depth) : undefined}
          noteId={depthNoteId}
          overlay={
            <select
              aria-label={t.depth}
              aria-describedby={isSlowDepth(depth) ? depthNoteId : undefined}
              className={styles.select}
              value={depth}
              onChange={(event) => {
                const picked = parseDepth(event.target.value);
                saveDepth(picked);
                setDepth(picked);
              }}
            >
              {DEPTH_CHOICES.map((choice) => (
                <option key={choice} value={choice}>
                  {depthName(choice)}
                </option>
              ))}
            </select>
          }
        />
      </Group>
      <Group card title={t.groups.about} className={styles.group}>
        {homeScreen && <Row label={t.homeScreen} icon="home" to="/settings/home-screen" />}
        {BUY_ME_A_COFFEE_URL && <Row label={t.buyCoffee} icon="link" href={BUY_ME_A_COFFEE_URL} />}
        <Row label={t.version} icon="flag" value={__APP_VERSION__} />
        <Row
          label={t.contact}
          icon="link"
          // Built at the tap, so the window size is the one of that moment.
          onClick={() => {
            window.location.href = contactMailto(text, {
              version: __APP_VERSION__,
              screen: { width: window.innerWidth, height: window.innerHeight },
              lastError: lastAnalysisFailure(),
            });
          }}
        />
        <Row label={t.privacy} icon="book" to="/settings/privacy" />
        <Row label={t.licenses} icon="pgn" to="/settings/licenses" />
      </Group>
    </Page>
  );
}
