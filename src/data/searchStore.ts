/**
 * Engine search results kept on this device between visits (speed round 1.4.1, A1): a position
 * searched once is not searched again after the page is closed, in this game or another. Its own
 * database, apart from the games (`local.ts`), so it can be cleared or lost on its own.
 *
 * Only positions and the engine's answer: no username, no game, nothing personal. Kept when an
 * account is disconnected; deleted by Settings › Privacy › Clear saved data. At most
 * MAX_KEPT_SEARCHES entries (about 50 MB); past that, the least recently used are deleted.
 *
 * Every failure (storage blocked, full, a private window) acts as "nothing kept": the analysis
 * then searches as before.
 */
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';

const NAME = 'chessbyme-searches';

/**
 * About 0.56 KB a result (measured on the fixtures, docs/analysis-speed-plan.md): 90,000 of them
 * are about 50 MB.
 */
export const MAX_KEPT_SEARCHES = 90_000;
/** How many results are written between two checks of the size. */
const CHECK_EVERY = 500;

interface Schema extends DBSchema {
  searches: { key: string; value: { value: unknown; used: number }; indexes: { used: number } };
}

let opened: Promise<IDBPDatabase<Schema>> | null = null;
function db(): Promise<IDBPDatabase<Schema>> {
  opened ??= openDB<Schema>(NAME, 1, {
    upgrade(database) {
      database.createObjectStore('searches').createIndex('used', 'used');
    },
    // Clear saved data (another tab) deletes the database: let it go.
    blocking() {
      void opened?.then((database) => database.close());
      opened = null;
    },
    terminated() {
      opened = null;
    },
  }).catch((error: unknown) => {
    opened = null;
    throw error;
  });
  return opened;
}

/** How many of the oldest entries to delete so `count` falls a tenth under `max`; 0 if under. */
export function entriesToDrop(count: number, max: number): number {
  return count > max ? count - Math.floor(max * 0.9) : 0;
}

let writes = 0;

async function trim(): Promise<void> {
  const database = await db();
  const drop = entriesToDrop(await database.count('searches'), MAX_KEPT_SEARCHES);
  if (drop === 0) return;
  const tx = database.transaction('searches', 'readwrite');
  let cursor = await tx.store.index('used').openCursor();
  for (let left = drop; cursor && left > 0; left -= 1) {
    await cursor.delete();
    cursor = await cursor.continue();
  }
  await tx.done;
}

export const searchStore = {
  /** The result kept under `key`, or undefined (also when the storage cannot be read). */
  async get(key: string): Promise<unknown> {
    try {
      const database = await db();
      const found = await database.get('searches', key);
      if (found === undefined) return undefined;
      // Marked as used now, for the least-recently-used rule; not waited for.
      void database.put('searches', { value: found.value, used: Date.now() }, key).catch(() => {});
      return found.value;
    } catch {
      return undefined;
    }
  },

  /** Keeps `value` under `key`; a failure is ignored. */
  async put(key: string, value: unknown): Promise<void> {
    try {
      await (await db()).put('searches', { value, used: Date.now() }, key);
      writes += 1;
      if (writes % CHECK_EVERY === 0) await trim();
    } catch {
      // Nothing kept: the position is searched again next time.
    }
  },

  /** Deletes every kept result (Clear saved data). Throws when it could not. */
  async clear(): Promise<void> {
    const database = await opened?.catch(() => null);
    database?.close();
    opened = null;
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.deleteDatabase(NAME);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error ?? new Error('could not delete'));
      // Another tab still holds it open: it closes it on `blocking`, then the delete goes on.
      request.onblocked = () => {};
    });
  },
};
