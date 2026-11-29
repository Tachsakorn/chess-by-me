/**
 * Development page: how long the mirror bot's search takes on this device (plan section 3).
 * Served only by the dev server (http://<PC address>:5173/dev/mirror-bench/ with
 * `npm run dev -- --host`); never part of the build.
 *
 * The same 39 positions as the desktop run (every 6th ply from ply 8 of the three fixtures), the
 * lite engine in a Web Worker as in the app, MultiPV 6, Hash 16 MB, `ucinewgame` before each
 * position, 50k / 100k / 200k nodes. Shows median, p90 and slowest, and a button to copy them.
 */
import type { GameRecord } from '@/contract';
import { createWorkerTransport, engineScriptUrl, UciEngine } from '@/analysis/engine';

const games = import.meta.glob<{ default: GameRecord }>('../../fixtures/*/game.json', {
  eager: true,
});
const fens: string[] = [];
for (const name of ['lichess-HKl8S22m', 'lichess-LAGvRNey', 'lichess-f6WkG3uO']) {
  const game = games[`../../fixtures/${name}/game.json`]!.default;
  for (let i = 8; i < game.moves.length; i += 6) fens.push(game.moves[i]!.fenBefore);
}

const out = document.getElementById('out')!;
const button = document.getElementById('run') as HTMLButtonElement;
const copy = document.getElementById('copy') as HTMLButtonElement;
let report = '';

const quantile = (sorted: number[], q: number) =>
  sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]!;

button.onclick = async () => {
  button.disabled = true;
  const lines = [
    `${navigator.userAgent}`,
    `cores ${navigator.hardwareConcurrency ?? '?'} · ${fens.length} positions · MultiPV 6`,
  ];
  out.textContent = lines.join('\n') + '\nStarting the engine…';
  const engine = new UciEngine(createWorkerTransport(engineScriptUrl('lite')));
  const startAt = performance.now();
  await engine.start({ multiPv: 6, hashMb: 16 });
  lines.push(`engine ready in ${Math.round(performance.now() - startAt)} ms`);
  for (const nodes of [50_000, 100_000, 200_000]) {
    const times: number[] = [];
    for (const [i, fen] of fens.entries()) {
      engine.newGame();
      const t0 = performance.now();
      await engine.evaluate(fen, 64, undefined, { nodes, latest: true });
      times.push(performance.now() - t0);
      out.textContent = `${lines.join('\n')}\n${nodes / 1000}k: ${i + 1}/${fens.length}`;
    }
    times.sort((a, b) => a - b);
    lines.push(
      `${nodes / 1000}k nodes: median ${Math.round(quantile(times, 0.5))} ms · p90 ${Math.round(quantile(times, 0.9))} ms · slowest ${Math.round(times.at(-1)!)} ms`,
    );
  }
  engine.close();
  report = lines.join('\n');
  out.textContent = `${report}\n\nDone.`;
  copy.hidden = false;
  button.disabled = false;
};

copy.onclick = async () => {
  await navigator.clipboard.writeText(report);
  copy.textContent = 'Copied';
};
