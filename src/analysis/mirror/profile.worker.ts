/**
 * BROWSER ONLY: builds a MirrorProfile off the main thread (brief M2: a Web Worker, run once and on
 * sync). Receives the input without the prior, which this file imports itself, and answers with
 * the profile or an error message.
 */
import type { PriorFile } from './prior';
import prior from './prior.json';
import { buildProfile, type ProfileInput } from './profile';

export type WorkerInput = Omit<ProfileInput, 'prior'>;
export type WorkerOutput =
  { ok: true; profile: ReturnType<typeof buildProfile> } | { ok: false; error: string };

const scope = globalThis as unknown as {
  onmessage: ((event: MessageEvent<WorkerInput>) => void) | null;
  postMessage(message: WorkerOutput): void;
};

scope.onmessage = (event) => {
  try {
    scope.postMessage({
      ok: true,
      profile: buildProfile({ ...event.data, prior: prior as PriorFile }),
    });
  } catch (error) {
    scope.postMessage({ ok: false, error: error instanceof Error ? error.message : String(error) });
  }
};
