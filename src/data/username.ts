/**
 * Whether `name` can be a Lichess or Chess.com username (security audit 2026-11-29, S-05). Both
 * sites allow letters, digits, "_" and "-" (Lichess 2–30 characters, Chess.com 3–25). The check is
 * a little wider than both (1–40), so no real name is ever refused; what matters is that nothing
 * else can reach an address: `encodeURIComponent` leaves "." alone, and the address parser reads
 * `/pub/player/../games/archives` as `/pub/games/archives`. Spaces around the name are allowed:
 * every caller trims it.
 */
export function validUsername(name: string): boolean {
  return /^[A-Za-z0-9_-]{1,40}$/.test(name.trim());
}
