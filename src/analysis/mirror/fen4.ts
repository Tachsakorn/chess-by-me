/**
 * The key of a position in the mirror book: the first four FEN fields (placement, side to move,
 * castling, en passant), without the move counters, so a position reached at another move number
 * is the same entry.
 */
export function fen4(fen: string): string {
  return fen.trim().split(/\s+/).slice(0, 4).join(' ');
}
