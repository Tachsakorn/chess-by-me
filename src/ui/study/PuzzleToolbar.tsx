import { useEffect, useLayoutEffect, useRef } from 'react';
import type { StudyShortcut } from '@/ui/app/shortcuts';
import { ActionBar } from '@/ui/components/ActionBar';
import type { IconName } from '@/ui/components/icons';
import { useMessages } from '@/ui/i18n/LanguageContext';
import { useWide } from '@/ui/review/useWide';

/** A button of the bottom bar: its icon and short label (the main one: only the label, on blue),
 *  and its spoken name. */
export interface Tool {
  icon: IconName;
  label: string;
  aria: string;
  primary?: boolean;
  /** Its key on the keyboard (R3): it works only while the button is on the screen. */
  key?: StudyShortcut;
  run(): void;
}

/** The bottom bar of a puzzle screen: the buttons of the moment, at most three. */
export function PuzzleToolbar({ tools }: { tools: readonly Tool[] }) {
  const text = useMessages().study.puzzle;
  const wide = useWide();
  // Keyboard focus (owner, 2026-12-07): a button pressed in the actions goes with the card it
  // belonged to. When focus was in the actions, it moves to the new set's main button (the first,
  // when none is main), also when the set comes a moment later (after the engine); never when the
  // reader has since moved on to something else (the board, Back, the game move).
  const actionsRef = useRef<HTMLElement>(null);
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
  const actionLabels = tools.map((tool) => tool.aria).join('\n');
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
  const mainTool = tools.find((tool) => tool.primary);
  return (
    <ActionBar
      ref={actionsRef}
      label={text.toolbar}
      docked={wide}
      tools={tools
        .filter((tool) => !tool.primary)
        .map(({ icon, label, aria, run }) => ({ icon, label, spoken: aria, onPress: run }))}
      main={mainTool && { label: mainTool.label, spoken: mainTool.aria, onPress: mainTool.run }}
    />
  );
}
