import { describe, expect, it } from 'vitest';
// @ts-expect-error -- a plain JavaScript build script, no type declarations
import { headersFile } from '../../scripts/site-files.mjs';

const file = (noindex: boolean) =>
  (headersFile as (o: { noindex: boolean }) => string)({ noindex });

describe('_headers (scripts/site-files.mjs)', () => {
  // 1.1.1, Fable review 1.1 B7-01 (owner): six months, this host only, not on the preload list.
  it('sends Strict-Transport-Security for six months, without includeSubDomains or preload', () => {
    for (const noindex of [false, true]) {
      const lines = file(noindex).split('\n');
      const hsts = lines.filter((line) => /strict-transport-security/i.test(line));
      expect(hsts).toEqual(['  Strict-Transport-Security: max-age=15552000']);
      // Under "/*", so every address carries it.
      expect(lines.indexOf(hsts[0]!)).toBeGreaterThan(lines.indexOf('/*'));
      expect(lines.indexOf(hsts[0]!)).toBeLessThan(lines.indexOf('/assets/*'));
    }
  });

  // perf-live 2026-12-09: "no-transform" turns Cloudflare's compression off, so the app's files
  // went out uncompressed (923 KB where about 300 KB would do). The hashed files may be
  // compressed; the page keeps it, so nothing (such as an analytics script) is added to it.
  it('lets Cloudflare compress the hashed app files, and keeps no-transform on the page', () => {
    for (const noindex of [false, true]) {
      const lines = file(noindex).split('\n');
      const cacheUnder = (path: string) =>
        lines.slice(lines.indexOf(path) + 1).find((line) => line.startsWith('  Cache-Control:'));
      expect(cacheUnder('/*')).toBe('  Cache-Control: no-cache, no-transform');
      expect(cacheUnder('/assets/*')).toBe('  Cache-Control: public, max-age=31536000, immutable');
      // The engine keeps it for now: its download percentage reads the file's length, which a
      // compressed answer does not give (perf-live 2026-12-09, item 2, not done in this round).
      expect(cacheUnder('/engines/stockfish-*')).toBe(
        '  Cache-Control: public, max-age=31536000, immutable, no-transform',
      );
    }
  });

  it('keeps noindex for the trial copy only', () => {
    expect(file(true)).toContain('X-Robots-Tag: noindex');
    expect(file(false)).not.toContain('X-Robots-Tag');
  });
});
