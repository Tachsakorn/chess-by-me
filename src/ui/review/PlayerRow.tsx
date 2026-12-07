import type { Color, PlayerInfo } from '@/contract';
import type { SideMaterial, TakenPiece } from '@/ui/board/material';
import { PIECE_IMAGES } from '@/ui/board/pieces';
import { useMessages } from '@/ui/i18n/LanguageContext';
import styles from './ReviewScreen.module.css';

interface PlayerRowProps {
  side: Color;
  player: PlayerInfo;
  /** "8:21"; null when the game has no clocks. */
  clock: string | null;
  /** The pieces this side has taken and its lead, on the board shown. */
  material: SideMaterial;
  /** Mirror play (U5): a 44px strip whose clock is a 24px pill, filled accent while it runs. */
  live?: { clockActive: boolean; clockLabel: string; note: string | null };
}

const LETTER: Record<TakenPiece, 'P' | 'N' | 'B' | 'R' | 'Q'> = {
  p: 'P',
  n: 'N',
  b: 'B',
  r: 'R',
  q: 'Q',
};

/**
 * A side's strip above or below the board (UI v5, 32px): dot, title, name and rating, the
 * opponent's pieces it has taken with "+N" when it is ahead, and its clock at this move.
 */
export function PlayerRow({ side, player, clock, material, live }: PlayerRowProps) {
  const text = useMessages().review;
  // The taken pieces are the opponent's colour.
  const colour = side === 'white' ? 'b' : 'w';
  return (
    <div className={`${styles.player}${live ? ` ${styles.playerLive}` : ''}`} data-strip={side}>
      <span className={`${styles.who} t-body w-600`}>
        <span aria-hidden="true" className={side === 'black' ? styles.dotBlack : styles.dotWhite} />
        <span className="visually-hidden">{side === 'black' ? text.black : text.white}</span>
        <span className={styles.name}>
          {player.title && <span className={styles.title}>{player.title} </span>}
          {player.name}
        </span>
        {player.rating !== null && <span className="w-600 c-3 tabular">{player.rating}</span>}
        {live?.note && <span className="t-caption w-600 c-2">{live.note}</span>}
      </span>
      {(material.taken.length > 0 || material.lead > 0) && (
        <span className={styles.taken}>
          <span aria-hidden="true" className={styles.takenPieces}>
            {material.taken.map((kind, index) => (
              <img
                key={index}
                alt=""
                src={PIECE_IMAGES[`${colour}${LETTER[kind]}`]}
                className={styles.takenPiece}
                data-kind={kind}
                // a new kind starts a little apart from the one before
                data-new={index > 0 && material.taken[index - 1] !== kind ? '' : undefined}
              />
            ))}
          </span>
          {material.lead > 0 && (
            <span className="t-caption w-600 c-2 tabular">
              <span aria-hidden="true">+{material.lead}</span>
              <span className="visually-hidden">{text.ahead(material.lead)}</span>
            </span>
          )}
        </span>
      )}
      {clock && live && (
        <span
          className={`${styles.clock} ${styles.clockPill}${live.clockActive ? ` ${styles.clockActive}` : ''} tabular`}
          aria-label={live.clockLabel}
        >
          {clock}
        </span>
      )}
      {clock && !live && <span className={`${styles.clock} t-body w-600 tabular`}>{clock}</span>}
    </div>
  );
}
