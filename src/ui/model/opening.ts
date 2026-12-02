/**
 * The opening a game's site named, for a Home row (UI v6): Lichess's `Opening` tag, or the name in
 * Chess.com's `ECOUrl` up to its first move ("Indian-Game-2.Bf4-g6" → "Indian Game"). Read from
 * the PGN as received, so a game not analysed yet has one too. Null when neither says anything.
 */
function tag(pgn: string, name: string): string | null {
  const found = new RegExp(String.raw`^\[${name} "([^"]*)"\]`, 'm').exec(pgn)?.[1]?.trim();
  return found && found !== '?' ? found : null;
}

export function openingOf(pgn: string): string | null {
  const named = tag(pgn, 'Opening');
  if (named) return named;
  const slug = tag(pgn, 'ECOUrl')?.split('/openings/')[1];
  if (!slug) return null;
  const words: string[] = [];
  for (const word of slug.split('-')) {
    if (/^\d/.test(word)) break;
    if (word) words.push(word);
  }
  return words.length > 0 ? words.join(' ') : null;
}
