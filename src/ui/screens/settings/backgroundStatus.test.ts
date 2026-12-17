import { describe, expect, it } from 'vitest';
import { en } from '@/i18n/messages/en';
import { backgroundLine, type BackgroundLineInput } from './backgroundStatus';

// R4 Task 7: the line under "Background analysis" in Settings (owner, 2026-12-11: answers
// 2 (a) and 3 (a) — three lines while waiting; the battery lines came with Task 8).
const words = en.settings.backgroundStatus;
const base: BackgroundLineInput = {
  on: true,
  hasAccount: true,
  state: 'running',
  reason: null,
  done: 12,
  total: 180,
};
const line = (change: Partial<BackgroundLineInput>) =>
  backgroundLine({ ...base, ...change }, words);

describe('the background status line', () => {
  it('shows nothing when the switch is off', () => {
    expect(line({ on: false, state: 'off' })).toBeNull();
    expect(line({ on: false, hasAccount: false, state: 'off' })).toBeNull();
  });

  it('asks for an account when none is connected', () => {
    expect(line({ hasAccount: false, state: 'off' })).toBe('Connect an account to start');
  });

  it('counts the games while it works or rests between games', () => {
    expect(line({ state: 'running' })).toBe('Analyzing your games · 12 of 180 done');
    expect(line({ state: 'resting' })).toBe('Analyzing your games · 12 of 180 done');
  });

  it('says it starts soon while the count is not known yet', () => {
    expect(line({ state: 'running', done: 0, total: 0 })).toBe('Starting in a moment');
    expect(line({ state: 'waiting', reason: 'start', done: 0, total: 0 })).toBe(
      'Starting in a moment',
    );
  });

  it('keeps the count while it waits for a quiet moment', () => {
    expect(line({ state: 'waiting', reason: 'start' })).toBe(
      'Analyzing your games · 12 of 180 done',
    );
  });

  it('says why it waits: the engine file, or another tab', () => {
    expect(line({ state: 'waiting', reason: 'engine-file' })).toBe(
      'Starts after you review your first game',
    );
    expect(line({ state: 'waiting', reason: 'other-tab' })).toBe('Working in another tab');
  });

  it('says when it is paused', () => {
    expect(line({ state: 'yielded' })).toBe('Paused while you use the engine');
    expect(line({ state: 'paused' })).toBe('Paused while the app is in the background');
  });

  it('says when every game is done', () => {
    expect(line({ state: 'done' })).toBe('All your games are analyzed');
  });

  // R4 Task 8 (owner, 2026-12-11, 1 (a)): the battery and Data Saver each say their own reason.
  it('says when it stopped to save battery, or for Data Saver', () => {
    expect(line({ state: 'blocked', reason: 'battery' })).toBe('Stopped to save battery');
    expect(line({ state: 'blocked', reason: 'save-data' })).toBe('Paused while Data Saver is on');
  });

  it('shows nothing for a state it cannot tell (not started yet)', () => {
    expect(line({ state: 'off' })).toBeNull();
  });
});
