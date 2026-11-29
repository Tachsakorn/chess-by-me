/**
 * The Mirror setup choices kept on this device between games (`cbm.mirror`): colour, mode and level.
 * Blocked or full storage only means they are not remembered. The time is not kept: it starts at
 * the one the user plays most (owner, 2026-11-27).
 */
import type { Color } from '@/contract';
import { LEVELS } from '@/analysis/mirror/levels';
import { TIME_CHOICES, type TimeChoice } from './game';

export type ColorChoice = Color | 'random';
export type Mode = 'practice' | 'serious';

export interface Choices {
  color: ColorChoice;
  mode: Mode;
  /** The rating level without a mirror. */
  level: number;
}

/** What the setup screen hands to the play screen (router state). */
export interface PlayState {
  time: TimeChoice;
  color: Color;
  mode: Mode;
  /** Null: the user's mirror; a rating: a level bot. */
  level: number | null;
}

const KEY = 'cbm.mirror';
export const DEFAULT_CHOICES: Choices = { color: 'random', mode: 'practice', level: 1500 };

export function parseChoices(value: unknown): Choices {
  const v = (value ?? {}) as Partial<Choices>;
  return {
    color: v.color === 'white' || v.color === 'black' || v.color === 'random' ? v.color : 'random',
    mode: v.mode === 'serious' ? 'serious' : 'practice',
    level: LEVELS.includes(v.level as (typeof LEVELS)[number]) ? v.level! : DEFAULT_CHOICES.level,
  };
}

export function readChoices(): Choices {
  try {
    const raw = localStorage.getItem(KEY);
    return parseChoices(raw ? JSON.parse(raw) : null);
  } catch {
    return DEFAULT_CHOICES;
  }
}

export function saveChoices(choices: Choices): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(choices));
  } catch {
    // storage blocked: the choice lasts until the page closes
  }
}

/** Router state from anywhere is checked before the play screen trusts it. */
export function parsePlayState(value: unknown): PlayState | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Partial<PlayState>;
  if (!TIME_CHOICES.includes(v.time as TimeChoice)) return null;
  if (v.color !== 'white' && v.color !== 'black') return null;
  if (v.mode !== 'practice' && v.mode !== 'serious') return null;
  const level =
    v.level === null ? null : LEVELS.includes(v.level as (typeof LEVELS)[number]) ? v.level! : null;
  if (v.level !== null && level === null) return null;
  return { time: v.time as TimeChoice, color: v.color, mode: v.mode, level };
}
