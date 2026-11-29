// The app is English only (owner, 2026-11-27), and that includes what crawlers and shared links
// read (2026-11-28: a Thai line was still on the shared-link picture). No Thai character in
// anything that ships or is shown: the page, its meta tags, public/ (manifest, service worker),
// the app's source (comments too, so nothing slips into a string), the Worker and the scripts that
// write the site's files. Tests, test helpers and fixtures may hold Thai (players' names).
// Pictures are checked by eye: their text is pixels (scripts/make-og.mjs draws the share picture).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const THAI = /[\u0E00-\u0E7F]/;

/** What users and crawlers get, or what writes it. */
const SHIPPED = [
  'index.html',
  'public',
  'src',
  'deploy',
  'scripts/make-og.mjs',
  'scripts/site-files.mjs',
  'scripts/preview-files.mjs',
  'scripts/production-files.mjs',
];

/** Allowed to hold Thai: tests and what only tests read. */
const ALLOWED = [/\.test\.tsx?$/, /\/testing\.ts$/, /\/testing\//, /fixture/i];

const BINARY = /\.(png|jpe?g|gif|webp|ico|wasm|woff2?)$/i;

function files(path: string): string[] {
  const full = join(ROOT, path);
  if (!statSync(full).isDirectory()) return [path];
  return readdirSync(full).flatMap((name) =>
    name === 'node_modules' || name === '.wrangler' ? [] : files(join(path, name)),
  );
}

describe('English only, for users and crawlers', () => {
  it('ships no Thai character', () => {
    const hits = SHIPPED.flatMap(files)
      .map((file) => relative(ROOT, join(ROOT, file)).split('\\').join('/'))
      .filter((file) => !BINARY.test(file) && !ALLOWED.some((re) => re.test(file)))
      .flatMap((file) =>
        readFileSync(join(ROOT, file), 'utf8')
          .split('\n')
          .flatMap((line, i) => (THAI.test(line) ? [`${file}:${i + 1}`] : [])),
      );
    expect(hits).toEqual([]);
  });

  it('would catch one', () => {
    expect(THAI.test('Chess by me รีวิว')).toBe(true);
    expect(THAI.test('Chess by me: free, unlimited chess game review')).toBe(false);
  });
});
