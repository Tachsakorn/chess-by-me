import { describe, expect, it } from 'vitest';
import { getMessages } from './index';

describe('message catalogue', () => {
  it('has no empty text', () => {
    const empty: string[] = [];
    const walk = (node: unknown, path: string) => {
      if (typeof node === 'string') {
        if (node.trim() === '') empty.push(path);
      } else if (node && typeof node === 'object') {
        for (const [key, value] of Object.entries(node)) walk(value, `${path}.${key}`);
      }
    };
    walk(getMessages(), 'en');
    expect(empty).toEqual([]);
  });
});

describe('connect placeholder', () => {
  it('says what to type, without a real account name', () => {
    const en = getMessages().connect;
    expect(en.placeholder('lichess')).toBe('Your Lichess username');
    expect(en.placeholder('chesscom')).toBe('Your Chess.com username');
  });
});

describe('board label with the quality badge', () => {
  it('names the category of the move on the board', () => {
    const en = getMessages().review;
    expect(en.boardAfterCategory('8... d5', 'mistake')).toBe('Board after 8... d5, a mistake');
    expect(en.boardAfterCategory('3. Nf3', 'inaccuracy')).toBe('Board after 3. Nf3, an inaccuracy');
    expect(en.boardAfterCategory('1. e4', 'book')).toBe('Board after 1. e4, a book move');
    expect(en.boardAfterCategory('20. Qh5', 'brilliant')).toBe(
      'Board after 20. Qh5, a brilliant move',
    );
  });
});

describe('Home continue card (direction C)', () => {
  it('names the winner and how the game ended', () => {
    const en = getMessages().home;
    expect(en.resultHeadline('1-0', 'checkmate', 'EricRosen', 'ni5hu')).toBe(
      'EricRosen won by checkmate',
    );
    expect(en.resultHeadline('0-1', 'timeout', 'a', 'b')).toBe('b won on time');
    expect(en.resultHeadline('0-1', 'abandonment', 'a', 'b')).toBe('b won, abandoned');
    expect(en.resultHeadline('1-0', 'unknown', 'a', 'b')).toBe('a won');
    expect(en.resultHeadline('1/2-1/2', 'repetition', 'a', 'b')).toBe('Draw by repetition');
    expect(en.resultHeadline('1/2-1/2', 'stalemate', 'a', 'b')).toBe('Draw, stalemate');
    expect(en.resultHeadline('*', 'unknown', 'a', 'b')).toBe('Game not finished');
  });

  it('says what the rating changes compare to, per site', () => {
    const en = getMessages().home;
    expect(en.ratingsChangeBase('lichess')).toBe('Change over 12 games');
    expect(en.ratingsChangeBase('chesscom')).toBe('Change since last visit');
  });

  it('speaks to the user when they played the game', () => {
    const en = getMessages().home;
    expect(en.resultHeadline('1-0', 'checkmate', 'EricRosen', 'ni5hu', 'black')).toBe(
      'You lost by checkmate',
    );
    expect(en.resultHeadline('1-0', 'resignation', 'a', 'b', 'white')).toBe(
      'You won by resignation',
    );
    expect(en.resultHeadline('0-1', 'timeout', 'a', 'b', 'white')).toBe('You lost on time');
    expect(en.resultHeadline('0-1', 'unknown', 'a', 'b', 'black')).toBe('You won');
    expect(en.resultHeadline('1/2-1/2', 'repetition', 'a', 'b', 'white')).toBe(
      'Draw by repetition',
    );
  });

  it('joins the parts of the line over the headline, leaving out empty ones', () => {
    const en = getMessages().home;
    expect(en.continueMeta(['EricRosen – ni5hu', 'Rapid', 'Nov 4'])).toBe(
      'EricRosen – ni5hu, Rapid, Nov 4',
    );
    expect(en.continueMeta(['a – b', '', 'Nov 4'])).toBe('a – b, Nov 4');
  });
});

describe('quality card title', () => {
  it('reads as an English sentence, with an article where the word needs one', () => {
    const en = getMessages().review;
    expect(en.isCategory('d5', 'inaccuracy')).toBe('d5 is inaccurate');
    expect(en.isCategory('Nxe5', 'mistake')).toBe('Nxe5 is a mistake');
    expect(en.isCategory('Qh4', 'miss')).toBe('Qh4 is a miss');
    expect(en.isCategory('Kf1', 'blunder')).toBe('Kf1 is a blunder');
    expect(en.isCategory('e4', 'book')).toBe('e4 is book');
    expect(en.isCategory('Nh6', 'best')).toBe('Nh6 is best');
    expect(en.isCategory('Re1', 'excellent')).toBe('Re1 is excellent');
    expect(en.isCategory('Bc4', 'good')).toBe('Bc4 is good');
    expect(en.isCategory('Qxf7+', 'great')).toBe('Qxf7+ is great');
    expect(en.isCategory('Rxh7', 'brilliant')).toBe('Rxh7 is brilliant');
  });

  it('is the move and then the words after it, so the card can shorten the words only', () => {
    const en = getMessages().review;
    const categories = [
      'brilliant',
      'great',
      'best',
      'excellent',
      'good',
      'book',
      'inaccuracy',
      'mistake',
      'miss',
      'blunder',
    ] as const;
    for (const category of categories) {
      expect('d5' + en.afterMove(category)).toBe(en.isCategory('d5', category));
    }
  });
});

describe('two connected sites (owner, 2026-11-15)', () => {
  const both = [
    { site: 'lichess' as const, username: 'liUser' },
    { site: 'chesscom' as const, username: 'CcUser' },
  ];

  it('names every account in the My Games header', () => {
    const en = getMessages().games;
    expect(en.accountsLine(both)).toBe('Lichess · liUser · Chess.com · CcUser');
    expect(en.accountsLine([both[0]!])).toBe('Lichess · liUser');
  });

  it('says which site could not be updated', () => {
    const en = getMessages().games;
    expect(en.accountsLineFailed(both, ['chesscom'])).toBe(
      "Lichess · liUser · Chess.com · CcUser · Couldn't update Chess.com",
    );
    expect(en.accountsLineFailed(both, ['lichess', 'chesscom'])).toBe(
      "Lichess · liUser · Chess.com · CcUser · Couldn't update",
    );
    expect(en.accountsLineFailed([both[0]!], ['lichess'])).toBe(
      "Lichess · liUser · Couldn't update",
    );
  });

  // The line under the ratings bar: the site, then the switch icon, then the rest (owner,
  // 2026-11-15, second round).
  it('writes what follows the site name under the ratings', () => {
    expect(getMessages().home.accountLineAfterSite('CcUser', 'Updates when you open the app')).toBe(
      ' · CcUser · Updates when you open the app',
    );
  });

  it('tells a screen reader that the ratings switch site', () => {
    expect(getMessages().home.ratingsSwitch('lichess', 'chesscom')).toBe(
      'Your Lichess ratings. Tap to show Chess.com.',
    );
  });
});

describe('evaluation bar label (owner, 2026-11-15)', () => {
  it('says the figure and who is better', () => {
    const en = getMessages().review;
    expect(en.evalLabel('+2.5', 'white')).toBe('Evaluation +2.5, White is better');
    expect(en.evalLabel('−#3', 'black')).toBe('Evaluation −#3, Black is better');
    expect(en.evalLabel('0.0', 'equal')).toBe('Evaluation 0.0, equal');
    expect(en.evalPending).toBe('Evaluation not ready yet');
  });
});

describe('try your own move (owner, 2026-11-16)', () => {
  it('has the agreed words', () => {
    const en = getMessages().review.tryLine;
    expect(en.title(8)).toBe('Your line · from move 8');
    expect(en.back).toBe('Back to game');
    expect(en.checking).toBe('Checking');
    expect(en.checkingMove).toBe('Checking this move');
    expect(en.gameMoveWas('8... d5?')).toBe('Game move was 8... d5?');
    expect(en.better('8... d5?')).toBe('Better than the game move 8... d5?');
    expect(en.same).toBe('As good as the game move');
    expect(en.worse('8... d5?')).toBe('Worse than the game move 8... d5?');
    expect(en.bestReply).toBe('Best reply');
  });
});

describe('Move panel under 1% (owner, 2026-11-15)', () => {
  it('has the agreed words', () => {
    const en = getMessages().review;
    expect(en.alreadyLost).toBe("Already lost. This move doesn't change the result.");
    expect(en.stillWinning).toBe('Still winning.');
    expect(en.missedMate(1)).toBe('Missed mate in 1.');
  });
});

// Security audit 2026-11-29, S-02: the paste sheet reads at most 20 games of a long PGN.
describe('pasted PGN with many games', () => {
  it('says "N+" when the text goes on beyond the games read', () => {
    const search = getMessages().search;
    expect(search.pgnMany(2, 'a – b')).toBe(
      'This PGN has 2 games. The first one will open (a – b).',
    );
    expect(search.pgnMany(20, 'a – b', true)).toBe(
      'This PGN has 20+ games. The first one will open (a – b).',
    );
  });
});

// Security audit 2026-11-29, S-03 and S-08: the Privacy page says what is kept (Mirror included)
// and that a game's address on chessby.me reaches Cloudflare, instead of "never sent to us".
describe('Privacy page', () => {
  const text = getMessages()
    .privacy.sections.map((section) => `${section.title} ${section.body}`)
    .join(' ');

  it('lists what Mirror keeps on the device', () => {
    expect(text).toMatch(/Mirror/);
  });

  it('says that a game address on chessby.me reaches Cloudflare', () => {
    expect(text).toMatch(/address/i);
    expect(text).toMatch(/Cloudflare/);
    expect(text).not.toMatch(/never sent to us/);
  });
});

describe('Study: the side to find a move for', () => {
  it('names the side from its colour, here and not in the screens', () => {
    const en = getMessages().study;
    expect(en.findMove('white')).toBe('Find a better move for White');
    expect(en.findMove('black')).toBe('Find a better move for Black');
    expect(en.startLabel('black', 'From your blitz game vs x')).toBe(
      'Start: find a better move for Black. From your blitz game vs x',
    );
  });
});

describe('Study: analyses of an older version', () => {
  it('counts the games that need updating, in the singular and the plural', () => {
    const en = getMessages().study;
    expect(en.outdatedCount(1)).toBe('1 analysed game needs updating: open it in Game Review.');
    expect(en.outdatedCount(3)).toBe('3 analysed games need updating: open them in Game Review.');
  });
});
