import { useEffect, useState } from 'react';
import { useMessages } from '@/ui/i18n/LanguageContext';
import { sharePgn } from './sharePgn';

/** How long the short confirmation stays (as "Draw declined" on the play screen). */
export const NOTE_MS = 2500;

/**
 * The Share button of a Mirror game: shares or copies the PGN, then shows a short note for a
 * copy or a failure (a share sheet speaks for itself). Used by the after-game card and the review.
 */
export function useSharePgn(): { share(pgn: string): void; note: string | null } {
  const t = useMessages().mirror;
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    if (!note) return;
    const timer = setTimeout(() => setNote(null), NOTE_MS);
    return () => clearTimeout(timer);
  }, [note]);

  return {
    note,
    share(pgn) {
      void sharePgn(pgn, t.shareTitle).then((outcome) => {
        if (outcome === 'copied') setNote(t.copied);
        else if (outcome === 'failed') setNote(t.shareFailed);
      });
    },
  };
}
