/**
 * The phase of a Study puzzle (R2, docs/sources/study.md). Mirror's rule (`../mirror/phase.ts`,
 * docs/sources/mirror.md), with one addition of this project (est.): a move still in the opening
 * book is the opening, however late it comes.
 */
import { ENDGAME_MATERIAL, OPENING_PLIES, nonPawnMaterial } from '../mirror/phase';

export type StudyPhase = 'opening' | 'middlegame' | 'endgame';

/**
 * The phase of the move made from `fenBefore`, the `ply`-th of the game (1-based, as
 * `MoveReview.ply`); `lastBookPly` is the analysis's last book ply (0 when none).
 */
export function studyPhase(fenBefore: string, ply: number, lastBookPly: number): StudyPhase {
  if (nonPawnMaterial(fenBefore) <= ENDGAME_MATERIAL) return 'endgame';
  if (ply <= lastBookPly || ply < OPENING_PLIES) return 'opening';
  return 'middlegame';
}
