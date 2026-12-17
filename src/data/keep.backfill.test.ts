import { describe, expect, it } from 'vitest';
import { gamesToDrop } from './keep';

const game = (id: string, playedAt: string) => ({ id, playedAt });

// R4 Task 9: older games the back-fill brought wait for the background inside the same 200
// places as every other game not analysed yet, ahead of the rest; never on top of them.
describe('gamesToDrop with back-filled games waiting', () => {
  const rows = [
    game('new', '2026-11-03T00:00:00Z'),
    game('mid', '2026-11-02T00:00:00Z'),
    game('back', '2025-06-01T00:00:00Z'),
  ];

  it('keeps a waiting back-filled game before newer ones', () => {
    expect(gamesToDrop(rows, new Set(), 2, undefined, new Set(['back']))).toEqual(['mid']);
  });

  it('never keeps more than the limit, back-filled games included', () => {
    const drop = gamesToDrop(rows, new Set(), 1, undefined, new Set(['back', 'mid']));
    expect(drop.sort()).toEqual(['back', 'new']);
  });

  it('a back-filled game already analysed is not one of them', () => {
    expect(gamesToDrop(rows, new Set(['back']), 1, undefined, new Set(['back']))).toEqual(['mid']);
  });
});
