import { APP_ANALYSIS_OPTIONS, ENGINE_VERSION } from '@/analysis';
import {
  DEFAULT_DEPTH,
  DEPTH_CHOICES,
  readDepth,
  saveDepth,
  type DepthChoice,
} from '@/ui/app/analysisDepth';
import { useApp } from '@/ui/app/appStore';
import { useBackground } from '@/ui/app/backgroundAnalysis';
import { onBackgroundSetting, readBackground, saveBackground } from '@/ui/app/backgroundSetting';
import { THEME_CHOICES, parseTheme, readTheme, saveTheme } from '@/ui/app/theme';
import { offerHomeScreen, thisDevice } from '@/ui/app/homeScreen';
import { isSlowDepth } from '@/ui/review/depthChoice';
import { useEffect, useId, useState } from 'react';
import { BUY_ME_A_COFFEE_URL } from '@/ui/app/config';
import { contactMailto } from '@/ui/app/contact';
import { lastAnalysisFailure } from '@/ui/app/analysisQueue';
import { BackButton } from '@/ui/components/BackButton';
import { ChoiceList } from '@/ui/components/ChoiceList';
import { Group, Row, SwitchRow } from '@/ui/components/GroupedList';
import { Page } from '@/ui/components/Page';
import { usePageTitle } from '@/ui/app/pageTitle';
import { useMessages } from '@/ui/i18n/LanguageContext';
import { setSoundEnabled, soundEnabled } from '@/ui/sound/player';
import { backgroundLine } from './backgroundStatus';
import styles from './SettingsScreen.module.css';

/** Settings (BRIEF-UI 6.6). The whole page scrolls at every screen height (owner, 1.1 round 2:
 *  the Depth row made it taller than a 390x844 screen). Rows that only inform have no chevron.
 *  Appearance (BRIEF-UI 9, item 1) came with the dark mode (2026-12-05), above the Sound switch
 *  (owner, 2026-11-16). */
export function SettingsScreen() {
  const text = useMessages();
  usePageTitle(text.settings.title);
  const accounts = useApp((s) => s.accounts);
  const [sound, setSound] = useState(soundEnabled);
  const [depth, setDepth] = useState(readDepth);
  const [theme, setTheme] = useState(readTheme);
  const [homeScreen] = useState(() => offerHomeScreen(thisDevice()));
  const depthNoteId = useId();
  const [background, setBackground] = useState(readBackground);
  useEffect(() => onBackgroundSetting(setBackground), []);
  const work = useBackground();
  const backgroundNoteId = useId();
  const t = text.settings;
  const backgroundNote = backgroundLine(
    { on: background, hasAccount: accounts !== null, ...work },
    t.backgroundStatus,
  );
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
    <Page mode="scroll" className={`${styles.page} ${styles.twoColumn}`}>
      <header className={styles.header}>
        <BackButton />
        <h1 className={`${styles.title} t-large-title`}>{t.title}</h1>
      </header>
      {/* Two columns on a wide screen (1024 and up): accounts and general on the left, analysis
          and about on the right. One column below that, in the same order. */}
      <div className={styles.columns}>
        <div className={styles.column}>
          <Group title={t.groups.accounts} note={t.accountsNote} className={styles.group}>
            {account('lichess')}
            {account('chesscom')}
          </Group>
          <Group title={t.groups.general} className={styles.group}>
            {/* Light by default; Dark, or the device's own setting (src/ui/app/theme.ts). */}
            <Row
              label={t.appearance}
              icon="theme"
              value={t.themeChoice[theme]}
              overlay={
                <ChoiceList
                  label={t.appearance}
                  value={theme}
                  choices={THEME_CHOICES.map((choice) => ({
                    value: choice,
                    label: t.themeChoice[choice],
                  }))}
                  onChange={(choice) => {
                    const picked = parseTheme(choice);
                    saveTheme(picked);
                    setTheme(picked);
                  }}
                />
              }
            />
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
        </div>
        <div className={styles.column}>
          <Group
            title={t.groups.analysis}
            note={`${t.analysisNote} ${t.backgroundNote}`}
            className={styles.group}
          >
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
                <ChoiceList
                  label={t.depth}
                  describedBy={isSlowDepth(depth) ? depthNoteId : undefined}
                  value={depth}
                  choices={DEPTH_CHOICES.map((choice) => ({
                    value: choice,
                    label: depthName(choice),
                  }))}
                  onChange={(choice) => {
                    saveDepth(choice);
                    setDepth(choice);
                  }}
                />
              }
            />
            {/* R4 Task 7: on by default; live on every device (owner, 2026-12-15). Takes effect
                at once: off closes its engine, nothing saved is deleted. */}
            <SwitchRow
              label={t.background}
              icon="analysis"
              checked={background}
              onChange={saveBackground}
              note={backgroundNote ?? undefined}
              noteId={backgroundNoteId}
            />
          </Group>
          <Group title={t.groups.about} className={styles.group}>
            {homeScreen && <Row label={t.homeScreen} icon="home" to="/settings/home-screen" />}
            {BUY_ME_A_COFFEE_URL && (
              <Row label={t.buyCoffee} icon="link" href={BUY_ME_A_COFFEE_URL} />
            )}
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
        </div>
      </div>
    </Page>
  );
}
