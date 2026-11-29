/**
 * Which saved Mirror games belong to an account (security audit 2026-11-29, S-01). A finished
 * Mirror game is saved as an Others game, and the `kv` list `mirrorGames` remembers it with the
 * `ownerKey` of the mirrored account (null for a level bot). The game's PGN names the account, so
 * disconnecting the account deletes those games too. Entries are read as they are stored
 * (`unknown`): this module does not depend on the Mirror screens.
 */

/**
 * `gameIds`: the games of `owner`'s mirror, each once. `kept`: the list without every entry of
 * `owner`, an unreadable one included (it still carries the account's name); other entries stay
 * as they were.
 */
export function mirrorEntriesOf(
  entries: readonly unknown[],
  owner: string,
): { gameIds: string[]; kept: unknown[] } {
  const gameIds = new Set<string>();
  const kept: unknown[] = [];
  for (const entry of entries) {
    const fields =
      typeof entry === 'object' && entry !== null ? (entry as Record<string, unknown>) : null;
    if (fields?.owner !== owner) {
      kept.push(entry);
      continue;
    }
    if (typeof fields.gameId === 'string') gameIds.add(fields.gameId);
  }
  return { gameIds: [...gameIds], kept };
}
