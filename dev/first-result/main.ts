/**
 * Development page (R1 Task 1, 2026-12-07): the time from a tap on a game in My Games to the
 * first result, on a device without developer tools (the owner's iPad). Served only by the dev
 * server (http://<PC address>:5173/dev/first-result/ with `npx vite --host`); never part of the
 * build.
 *
 * The app runs in the frame below the buttons. "Prepare games" stores the three fixtures and the
 * 30 games of fixtures/bench-30 as the account "ni5hu", none analysed. Each tap on a game the
 * frame has not analysed adds a line: milliseconds from the tap to each `cbm:*` mark the app sets
 * (src/analysis/perfMark.ts). "New visit" reloads the app as if it were opened again;
 * "Clear kept searches" empties what the device keeps, as on a device that never analysed.
 * Over plain http on the home network the page cannot copy to the clipboard: take a screenshot.
 */
import type { GameRecord } from '@/contract';
import { local, ownerKey } from '@/data/local';

const fixtures = import.meta.glob<{ default: GameRecord }>('../../fixtures/*/game.json', {
  eager: true,
});
const bench = import.meta.glob<{ default: GameRecord[] }>('../../fixtures/bench-30/games.json', {
  eager: true,
});

const MARKS = [
  'cbm:enqueue',
  'cbm:book',
  'cbm:engine-file',
  'cbm:engine-started',
  'cbm:search',
  'cbm:first-position',
  'cbm:first-move',
] as const;
const SHORT: Record<(typeof MARKS)[number], string> = {
  'cbm:enqueue': 'queue',
  'cbm:book': 'book',
  'cbm:engine-file': 'file',
  'cbm:engine-started': 'engine',
  'cbm:search': 'search',
  'cbm:first-position': 'pos',
  'cbm:first-move': 'MOVE',
};

const frame = document.getElementById('app') as HTMLIFrameElement;
const out = document.getElementById('out')!;
const lines: string[] = [];
let visit = 0;

function show(): void {
  out.textContent = lines.length > 0 ? lines.join('\n') : 'Tap a game in My Games below.';
}

/** Watches the app's marks; a line is written once the first move label is in. */
function watch(): void {
  const app = frame.contentWindow as (Window & typeof globalThis) | null;
  if (!app) return;
  let tapAt: number | null = null;
  let seen: Record<string, number> = {};
  app.addEventListener(
    'pointerdown',
    () => {
      tapAt = app.performance.now();
      seen = {};
    },
    { capture: true },
  );
  new app.PerformanceObserver((list) => {
    if (tapAt === null) return;
    for (const entry of list.getEntries()) {
      if (entry.startTime >= tapAt && !(entry.name in seen)) seen[entry.name] = entry.startTime;
    }
    if ('cbm:first-move' in seen) {
      const parts = MARKS.map((name) => {
        const at = seen[name];
        return `${SHORT[name]} ${at === undefined ? '-' : Math.round(at - tapAt!)}`;
      });
      lines.push(`visit ${visit} · ${parts.join(' · ')}`);
      tapAt = null;
      show();
    }
  }).observe({ type: 'mark' });
}

function open(): void {
  visit += 1;
  frame.src = `/games?visit=${visit}`;
}
frame.addEventListener('load', watch);

document.getElementById('prepare')!.onclick = async () => {
  out.textContent = 'Preparing…';
  frame.src = 'about:blank';
  await new Promise<void>((resolve) => {
    const request = indexedDB.deleteDatabase('chessbyme');
    request.onsuccess = request.onerror = request.onblocked = () => resolve();
  });
  await clearKeptSearches();
  const owner = ownerKey('lichess', 'ni5hu');
  await local.setAccounts({ lichess: 'ni5hu', chesscom: null, primary: 'lichess' });
  const games = [
    ...Object.values(fixtures).map((module) => module.default),
    ...Object.values(bench).flatMap((module) => module.default),
  ];
  await local.putGames(games, owner);
  lines.length = 0;
  lines.push(`${games.length} games ready, none analysed. Times in ms after the tap.`);
  open();
  show();
};

document.getElementById('fresh')!.onclick = () => open();

async function clearKeptSearches(): Promise<void> {
  await new Promise<void>((resolve) => {
    const request = indexedDB.deleteDatabase('chessbyme-searches');
    request.onsuccess = request.onerror = request.onblocked = () => resolve();
  });
}

document.getElementById('clear')!.onclick = async () => {
  frame.src = 'about:blank';
  await clearKeptSearches();
  lines.push('kept searches cleared');
  open();
  show();
};

show();
