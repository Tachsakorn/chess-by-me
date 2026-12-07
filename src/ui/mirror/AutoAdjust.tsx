/**
 * M6 in the Mirror's box (docs/mirror-m6-plan.md section 10): the Auto-adjust switch, where the
 * Mirror is for the kind of game picked and why, how far the count has got, and Reset.
 */
import { useEffect, useState } from 'react';
import { emptyAdjustment } from '@/analysis/mirror/adjust';
import type { TcBucket } from '@/analysis/mirror/timeBucket';
import { SwitchRow } from '@/ui/components/GroupedList';
import { useMessages } from '@/ui/i18n/LanguageContext';
import { adjustLines } from './adjustLine';
import { resetAdjustment, switchAdjustment, useMirrorAdjust } from './mirrorAdjust';
import { listMirrorGames, type MirrorGameEntry } from './mirrorGames';
import styles from './AutoAdjust.module.css';

export function AutoAdjust({ owner, bucket }: { owner: string; bucket: TcBucket }) {
  const t = useMessages().mirror.adjust;
  const stored = useMirrorAdjust((s) => s.byOwner[owner]);
  const adjust = stored ?? emptyAdjustment(owner);
  const [games, setGames] = useState<MirrorGameEntry[]>([]);

  // Read again whenever the adjustment moves (after a game, Reset, the switch).
  useEffect(() => {
    let live = true;
    void listMirrorGames().then((entries) => {
      if (live) setGames(entries);
    });
    return () => {
      live = false;
    };
  }, [stored]);

  const { line, caption, canReset } = adjustLines(t, adjust, games, bucket);
  return (
    <div className={styles.adjust}>
      <div className={styles.switch}>
        <SwitchRow
          label={t.switchLabel}
          checked={adjust.enabled}
          onChange={(on) => void switchAdjustment(owner, on)}
        />
      </div>
      <div role="status" aria-live="polite">
        {line && <p className="t-body c-2">{line}</p>}
        <p className={`${styles.caption} t-caption c-3`}>{caption}</p>
      </div>
      {canReset && (
        <button
          type="button"
          className={`${styles.reset} t-body w-600 pressable appear`}
          onClick={() => void resetAdjustment(owner, bucket)}
        >
          {t.reset}
        </button>
      )}
    </div>
  );
}
