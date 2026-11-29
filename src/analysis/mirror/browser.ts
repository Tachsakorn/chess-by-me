/**
 * BROWSER ONLY: mirror-mode work that needs the browser. `buildProfileInWorker` runs the profile
 * builder in a module Web Worker and ends the worker when done.
 */
import type { MirrorProfile } from './profile';
import type { WorkerInput, WorkerOutput } from './profile.worker';

export function buildProfileInWorker(input: WorkerInput): Promise<MirrorProfile> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./profile.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (event: MessageEvent<WorkerOutput>) => {
      worker.terminate();
      if (event.data.ok) resolve(event.data.profile);
      else reject(new Error(event.data.error));
    };
    worker.onerror = (event) => {
      worker.terminate();
      reject(new Error(event.message || 'mirror profile worker failed'));
    };
    worker.postMessage(input);
  });
}
