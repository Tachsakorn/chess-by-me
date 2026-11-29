import { describe, expect, it } from 'vitest';
import type { GameRecord, TimeControl } from '@/contract';
import { parseTimeControl } from '@/data/timeControl';
import { tcBucket, tcBucketOfGame } from './timeBucket';

const tc = (raw: string) => parseTimeControl(raw);

describe('tcBucket (Lichess thresholds on base + 40 x increment)', () => {
  it.each([
    ['15+0', 'ultraBullet'],
    ['0+1', 'bullet'], // 40 s
    ['60+0', 'bullet'],
    ['120+1', 'bullet'], // 160 s
    ['180+0', 'blitz'], // 3+0
    ['300+3', 'blitz'], // 5+3 = 420 s
    ['480+0', 'rapid'], // 8+0: Chess.com calls it blitz, Lichess rapid
    ['600+0', 'rapid'], // 10+0
    ['900+10', 'rapid'], // 15+10 = 1300 s
    ['1500+0', 'classical'], // 25+0: Chess.com calls it rapid
    ['1800+0', 'classical'], // 30+0
  ])('%s is %s', (raw, bucket) => {
    expect(tcBucket(tc(raw))).toBe(bucket);
  });

  it('puts the edges where Lichess does: 29 s ultraBullet, 30 s bullet, 179 bullet, 479 blitz, 1499 rapid', () => {
    expect(tcBucket(tc('29+0'))).toBe('ultraBullet');
    expect(tcBucket(tc('30+0'))).toBe('bullet');
    expect(tcBucket(tc('179+0'))).toBe('bullet');
    expect(tcBucket(tc('479+0'))).toBe('blitz');
    expect(tcBucket(tc('1499+0'))).toBe('rapid');
  });

  it('never trusts the label a site gave', () => {
    const labelledBlitz: TimeControl = {
      raw: '480+0',
      initialSeconds: 480,
      incrementSeconds: 0,
      timeClass: 'blitz',
    };
    expect(tcBucket(labelledBlitz)).toBe('rapid');
  });

  it('reads a daily game (Chess.com "1/86400") as correspondence', () => {
    expect(tcBucket(tc('1/86400'))).toBe('correspondence');
  });

  it('gives null when nothing is known', () => {
    expect(tcBucket(null)).toBeNull();
    expect(tcBucket(tc('abc'))).toBeNull();
  });
});

describe('tcBucketOfGame', () => {
  const game = (source: GameRecord['source'], timeControl: TimeControl | null) =>
    ({ source, timeControl }) as GameRecord;

  it('reads a Lichess game without a time control ("-") as correspondence', () => {
    expect(tcBucketOfGame(game('lichess', null))).toBe('correspondence');
  });

  it('leaves a pasted game without a time control unknown', () => {
    expect(tcBucketOfGame(game('pgn', null))).toBeNull();
  });

  it('uses the time control when there is one', () => {
    expect(tcBucketOfGame(game('chesscom', tc('600+0')))).toBe('rapid');
  });
});
