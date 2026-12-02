import { describe, expect, it } from 'vitest';
import { en } from '@/i18n/messages/en';
import { mirrorHomeLine } from './homeLine';

const t = en.home.mirrorLine;

describe('mirrorHomeLine', () => {
  it('reads as drawn: analysed games, the level of the kind of game, the count', () => {
    expect(
      mirrorHomeLine(t, { analysed: 42, bucket: 'blitz', enabled: true, step: 0, played: 3 }),
    ).toBe('42 games analysed · Blitz level 0 · 3 of 10 played');
  });

  it('signs a step away from the Mirror as built', () => {
    expect(
      mirrorHomeLine(t, { analysed: 1, bucket: 'rapid', enabled: true, step: 2, played: 10 }),
    ).toBe('1 game analysed · Rapid level +2 · 10 of 10 played');
    expect(
      mirrorHomeLine(t, { analysed: 0, bucket: 'bullet', enabled: true, step: -1, played: 0 }),
    ).toBe('0 games analysed · Bullet level −1 · 0 of 10 played');
  });

  it('says Auto-adjust is off instead of a level and a count', () => {
    expect(
      mirrorHomeLine(t, { analysed: 12, bucket: 'blitz', enabled: false, step: 1, played: 4 }),
    ).toBe('12 games analysed · Auto-adjust off');
  });

  it('never counts past the window', () => {
    expect(
      mirrorHomeLine(t, {
        analysed: 5,
        bucket: 'correspondence',
        enabled: true,
        step: 0,
        played: 14,
      }),
    ).toBe('5 games analysed · Daily level 0 · 10 of 10 played');
  });
});
