import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { APP_ANALYSIS_OPTIONS } from './settings';

/** Every source file of the app, tests left out. */
function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) sourceFiles(path, out);
    else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(path);
  }
  return out;
}

// Security audit 2026-11-29, S-04: Lichess cloud eval sends every position of a game to Lichess,
// pasted and Mirror games included, which exist only on the device. The app promises that games
// stay in the browser: turning it on is the owner's decision, with the Privacy page changed too.
describe('Lichess cloud eval stays off in the app', () => {
  it('is off in the app setting', () => {
    expect(APP_ANALYSIS_OPTIONS.useCloudEval).toBe(false);
  });

  it('is not switched on anywhere in the app', () => {
    const src = fileURLToPath(new URL('..', import.meta.url));
    // Every `useCloudEval: <value>` must be `false` (or the contract's type, `boolean`).
    const on: string[] = [];
    for (const file of sourceFiles(src)) {
      for (const [, value] of readFileSync(file, 'utf8').matchAll(
        /useCloudEval\??\s*:\s*([^,;}\s]+)/g,
      )) {
        if (value !== 'false' && value !== 'boolean') {
          on.push(`${file.slice(src.length).replace(/\\/g, '/')}: ${value}`);
        }
      }
    }
    expect(on).toEqual([]);
  });
});
