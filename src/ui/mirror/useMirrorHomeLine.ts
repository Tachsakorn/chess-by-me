/**
 * The facts for the line under Play Mirror on Home, read from what is stored: the saved Mirror of
 * the primary connected account (no rebuild here; Mirror setup does that), its Auto-adjust and the
 * games played against it. Null without an account or before a Mirror was ever built.
 */
import { useEffect, useMemo, useState } from 'react';
import { parseAdjustment, windowOf } from '@/analysis/mirror/adjust';
import { PROFILE_VERSION, type MirrorProfile } from '@/analysis/mirror/profile';
import { local, ownerKey } from '@/data/local';
import { useApp } from '@/ui/app/appStore';
import { connectedAccounts } from '@/ui/model/accounts';
import type { MirrorHomeFacts } from './homeLine';
import { listMirrorGames } from './mirrorGames';
import { useMirrorAdjust } from './mirrorAdjust';
import { bucketOfChoice, defaultTimeChoice, mirrorGames } from './setup';

export function useMirrorHomeFacts(): MirrorHomeFacts | null {
  const accounts = useApp((s) => s.accounts);
  const account = connectedAccounts(accounts)[0] ?? null;
  const all = useApp((s) => s.games);
  const backfilled = useApp((s) => s.backfilled);
  // Mirror's games: the older ones brought for Study are left out (R4 Task 9).
  const games = useMemo(() => mirrorGames(all, backfilled), [all, backfilled]);
  const owner = account ? ownerKey(account.source, account.username) : null;
  const source = account?.source ?? null;
  // Read again when an adjustment moves in this tab (after a Serious game).
  const moved = useMirrorAdjust((s) => (owner ? s.byOwner[owner] : undefined));
  const [facts, setFacts] = useState<{ owner: string; facts: MirrorHomeFacts | null } | null>(null);

  useEffect(() => {
    if (!owner) return;
    let live = true;
    const own = games.filter((game) => game.source === source);
    const bucket = bucketOfChoice(defaultTimeChoice(own));
    void Promise.all([
      local.getMirrorProfile(owner).catch(() => undefined),
      local.getMirrorAdjust(owner).catch(() => undefined),
      listMirrorGames(),
    ]).then(([stored, storedAdjust, played]) => {
      if (!live) return;
      const profile = stored as MirrorProfile | undefined;
      if (!profile || profile.version !== PROFILE_VERSION) {
        setFacts({ owner, facts: null });
        return;
      }
      const adjust = moved ?? parseAdjustment(storedAdjust, owner);
      setFacts({
        owner,
        facts: {
          analysed: profile.confidence.analysedGames,
          bucket,
          enabled: adjust.enabled,
          step: adjust.byBucket[bucket]?.step ?? 0,
          played: windowOf(adjust, played, bucket).length,
        },
      });
    });
    return () => {
      live = false;
    };
  }, [owner, source, games, moved]);

  return owner && facts?.owner === owner ? facts.facts : null;
}
