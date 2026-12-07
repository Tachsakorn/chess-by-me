import { describe, expect, it } from 'vitest';
import { DEFAULT_THEME, isDark, parseTheme } from './theme';

describe('theme choice', () => {
  it('is Light unless a known choice is stored', () => {
    expect(DEFAULT_THEME).toBe('light');
    expect(parseTheme(null)).toBe('light');
    expect(parseTheme('')).toBe('light');
    expect(parseTheme('Dark')).toBe('light');
    expect(parseTheme('dark')).toBe('dark');
    expect(parseTheme('device')).toBe('device');
  });

  it('draws dark for Dark, and for Match device only while the device is dark', () => {
    expect(isDark('light', true)).toBe(false);
    expect(isDark('dark', false)).toBe(true);
    expect(isDark('device', true)).toBe(true);
    expect(isDark('device', false)).toBe(false);
  });
});
