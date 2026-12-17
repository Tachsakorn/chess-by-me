import type { BackgroundState } from '@/analysis/background/scheduler';
import type { Messages } from '@/i18n';
import type { BackgroundReason } from '@/ui/app/backgroundAnalysis';

/** What the line under "Background analysis" is made from (R4 Task 7). */
export interface BackgroundLineInput {
  /** The switch. */
  on: boolean;
  hasAccount: boolean;
  state: BackgroundState;
  /** Why it waits or stopped, while `state` is 'waiting' or 'blocked'. */
  reason: BackgroundReason | null;
  /** Games done under the current rules, of `total`; 0 of 0 until the first run reads them. */
  done: number;
  total: number;
}

/**
 * The status line under the switch, or null for none (switch off, or not started). Owner,
 * 2026-12-11: answers 2 (a) (three lines while waiting) and 3 (a).
 */
export function backgroundLine(
  input: BackgroundLineInput,
  words: Messages['settings']['backgroundStatus'],
): string | null {
  if (!input.on) return null;
  if (!input.hasAccount) return words.noAccount;
  const count = input.total > 0 ? words.working(input.done, input.total) : words.starting;
  switch (input.state) {
    case 'running':
    case 'resting':
      return count;
    case 'waiting':
      if (input.reason === 'other-tab') return words.otherTab;
      if (input.reason === 'engine-file') return words.needsEngine;
      return count;
    case 'yielded':
      return words.yielded;
    case 'paused':
      return words.paused;
    case 'done':
      return words.done;
    case 'blocked':
      return input.reason === 'save-data' ? words.saveData : words.battery;
    default:
      return null;
  }
}
