/**
 * Sharing a Mirror game as PGN text (owner, 2026-11-27: answer 2a, text works everywhere): the
 * system share sheet when the browser has one (Web Share API), otherwise the clipboard. Nothing
 * goes to a server of ours; the PGN leaves the device only where the user sends it.
 */
export type ShareOutcome = 'shared' | 'copied' | 'cancelled' | 'failed';

/** The parts of `navigator` used here, so the tests can stand in for it. */
export interface ShareTarget {
  share?(data: ShareData): Promise<void>;
  canShare?(data: ShareData): boolean;
  clipboard?: { writeText(text: string): Promise<void> };
}

export async function sharePgn(
  pgn: string,
  title: string,
  target: ShareTarget = navigator,
): Promise<ShareOutcome> {
  const data: ShareData = { title, text: pgn };
  if (target.share && (!target.canShare || target.canShare(data))) {
    try {
      await target.share(data);
      return 'shared';
    } catch (error) {
      // The user closed the sheet: nothing to say. Any other refusal falls back to copying.
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
    }
  }
  try {
    if (!target.clipboard) return 'failed';
    await target.clipboard.writeText(pgn);
    return 'copied';
  } catch {
    return 'failed';
  }
}
