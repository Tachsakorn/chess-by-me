/**
 * The mirror of the primary connected account (owner, 2026-11-27: only accounts connected in the
 * app). Reads the saved one and builds it again off the main thread when the account has games or
 * analyses the saved one does not count yet (`needsRebuild`).
 *
 * While the account's first games are on their way it stays `loading` ("Building your Mirror"),
 * and whenever the stored games change it is read again, so a Mirror opened right after connecting
 * is not built from 0 games for good (STATUS round 73). A Mirror already shown stays on screen
 * while the next one is built.
 */
import { useEffect, useState } from 'react';
import { local, ownerKey } from '@/data/local';
import { buildProfileInWorker } from '@/analysis/mirror/browser';
import { PROFILE_VERSION, type MirrorProfile } from '@/analysis/mirror/profile';
import { useApp } from '@/ui/app/appStore';
import { connectedAccounts, type ConnectedAccount } from '@/ui/model/accounts';
import type { TimeChoice } from './game';
import { rebuildStep, useAnalyseBatch } from './analyseBatch';
import { loadAdjustment } from './mirrorAdjust';
import { defaultTimeChoice, mirrorGames, needsRebuild, waitsForFirstGames } from './setup';

export type MirrorSource =
  | { status: 'loading' }
  /** No connected account: the bot plays a chosen rating level. */
  | { status: 'none' }
  | { status: 'ready'; account: ConnectedAccount; profile: MirrorProfile; defaultTime: TimeChoice }
  | { status: 'error'; account: ConnectedAccount };

function saved(value: unknown): MirrorProfile | null {
  return value && typeof value === 'object' && (value as MirrorProfile).version === PROFILE_VERSION
    ? (value as MirrorProfile)
    : null;
}

export async function loadMirror(account: ConnectedAccount): Promise<{
  profile: MirrorProfile;
  defaultTime: TimeChoice;
}> {
  const owner = ownerKey(account.source, account.username);
  const [stored, all, backfill] = await Promise.all([
    local.getMirrorProfile(owner),
    local.listGames(owner),
    local.getBackfill(owner),
  ]);
  // Not the older games read for Study (R4 Task 9): Mirror plays like the reader's recent games.
  const games = mirrorGames(all, backfill.added);
  const analyses = await local.getAnalyses(games.map((game) => game.id));
  const previous = saved(stored);
  const defaultTime = defaultTimeChoice(games);
  // M6: the adjustment is read with the Mirror (and its count restarted when the Mirror is now
  // another bot). It is kept apart: a rebuild below never touches it.
  const withAdjust = async (profile: MirrorProfile) => {
    await loadAdjustment(owner, profile).catch(() => {});
    return { profile, defaultTime };
  };
  if (
    previous &&
    !needsRebuild(
      previous,
      games.map((game) => game.id),
      analyses.length,
    )
  ) {
    return withAdjust(previous);
  }
  const profile = await buildProfileInWorker({
    owner,
    username: account.username,
    games,
    analyses: new Map(analyses.map((analysis) => [analysis.gameId, analysis])),
    previous,
    nowMs: Date.now(),
  });
  // Not kept is not fatal: the mirror is built again next time.
  await local.setMirrorProfile(owner, profile).catch(() => {});
  return withAdjust(profile);
}

export function useMirrorProfile(): MirrorSource {
  const accounts = useApp((s) => s.accounts);
  const loaded = useApp((s) => s.loaded);
  const account = connectedAccounts(accounts)[0] ?? null;
  const key = account ? ownerKey(account.source, account.username) : null;
  const refresh = useApp((s) => s.refresh);
  // The account's games in the app: its site's games (one account per site).
  const stored = useApp((s) =>
    account ? s.games.filter((game) => game.source === account.source).length : 0,
  );
  const waiting = waitsForFirstGames(refresh, stored);
  // Analyse games: built again after every 10 games of a batch and when it ends.
  const step = useAnalyseBatch((s) => rebuildStep(s.batch));
  const [state, setState] = useState<{ key: string | null; source: MirrorSource }>({
    key: null,
    source: { status: 'loading' },
  });

  useEffect(() => {
    if (!loaded || !account || !key || waiting) return;
    let live = true;
    loadMirror(account).then(
      ({ profile, defaultTime }) => {
        if (live) setState({ key, source: { status: 'ready', account, profile, defaultTime } });
      },
      () => {
        if (live) setState({ key, source: { status: 'error', account } });
      },
    );
    return () => {
      live = false;
    };
    // `account` is the same as long as `key` is. `stored` changes when games arrive, `step` as a
    // batch of Analyse games goes on: read again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, key, waiting, stored, step]);

  if (!loaded) return { status: 'loading' };
  if (!account) return { status: 'none' };
  if (waiting) return { status: 'loading' };
  return state.key === key ? state.source : { status: 'loading' };
}
