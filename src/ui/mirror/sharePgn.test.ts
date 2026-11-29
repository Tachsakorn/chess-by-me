import { describe, expect, it, vi } from 'vitest';
import { sharePgn } from './sharePgn';

const PGN = '[Event "Mirror · Practice"]\n\n1. e4 e5 1-0\n';

describe('sharing a Mirror game (owner, 2026-11-27: Web Share, else the clipboard)', () => {
  it('opens the system share sheet with the PGN as text when there is one', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    const writeText = vi.fn();
    expect(await sharePgn(PGN, 'Mirror game', { share, clipboard: { writeText } })).toBe('shared');
    expect(share).toHaveBeenCalledWith({ title: 'Mirror game', text: PGN });
    expect(writeText).not.toHaveBeenCalled();
  });

  it('says nothing when the user closes the share sheet', async () => {
    const share = vi.fn().mockRejectedValue(new DOMException('closed', 'AbortError'));
    const writeText = vi.fn();
    expect(await sharePgn(PGN, 'Mirror game', { share, clipboard: { writeText } })).toBe(
      'cancelled',
    );
    expect(writeText).not.toHaveBeenCalled();
  });

  it('copies to the clipboard without a share sheet, or when sharing is refused', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    expect(await sharePgn(PGN, 'Mirror game', { clipboard: { writeText } })).toBe('copied');
    expect(writeText).toHaveBeenCalledWith(PGN);

    const share = vi.fn().mockRejectedValue(new DOMException('no', 'NotAllowedError'));
    expect(await sharePgn(PGN, 'Mirror game', { share, clipboard: { writeText } })).toBe('copied');

    const canShare = vi.fn().mockReturnValue(false);
    const unused = vi.fn();
    expect(
      await sharePgn(PGN, 'Mirror game', { share: unused, canShare, clipboard: { writeText } }),
    ).toBe('copied');
    expect(unused).not.toHaveBeenCalled();
  });

  it('fails when neither works', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('denied'));
    expect(await sharePgn(PGN, 'Mirror game', { clipboard: { writeText } })).toBe('failed');
    expect(await sharePgn(PGN, 'Mirror game', {})).toBe('failed');
  });
});
