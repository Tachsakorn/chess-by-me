// The app's text. English is the only language (owner, 2026-11-27).
// Wording follows docs/ui-redesign/BRIEF-UI.md section 7 and the approved drawings.
//
// Move category names, Bullet / Blitz / Rapid / Classical, moves in SAN, site names, Stockfish and
// "chessby.me" live here too, so that no component holds text of its own.

import type { GameResult, MoveCategory, Termination, TimeClass } from '@/contract';

type Site = 'lichess' | 'chesscom';

const siteNames: Record<Site, string> = { lichess: 'Lichess', chesscom: 'Chess.com' };

export const en = {
  app: {
    name: 'Chess by me',
  },
  /** The browser tab's name of each screen; most use the screen's own title. */
  pageTitles: {
    /** The landing page: the site's own title, the same words as index.html. */
    site: 'Chess by me: free, unlimited chess game review',
    page: (name: string) => `${name} · Chess by me`,
    /** "ni5hu – EricRosen · Game Review" */
    review: (players: string) => `${players} · Game Review`,
    mirrorGame: 'Mirror game',
    /** "Opening puzzle · Study" */
    puzzle: (topic: string) => `${topic} puzzle · Study`,
    connect: 'Connect your account',
  },
  sites: siteNames,
  /** Never translated. */
  timeClass: {
    bullet: 'Bullet',
    blitz: 'Blitz',
    rapid: 'Rapid',
    classical: 'Classical',
    daily: 'Daily',
  } satisfies Record<TimeClass, string>,
  /** Never translated. */
  category: {
    brilliant: 'Brilliant',
    great: 'Great',
    best: 'Best',
    excellent: 'Excellent',
    good: 'Good',
    book: 'Book',
    inaccuracy: 'Inaccuracy',
    mistake: 'Mistake',
    miss: 'Miss',
    blunder: 'Blunder',
  } satisfies Record<MoveCategory, string>,
  game: {
    /** The result seen from the user's side. */
    outcome: { win: 'Win', loss: 'Loss', draw: 'Draw' },
    /** The square chip of a Home row (v6). */
    outcomeLetter: { win: 'W', loss: 'L', draw: 'D' },
    /** "Win · Blitz" */
    outcomeAndClass: (outcome: string, timeClass: string) => `${outcome} · ${timeClass}`,
    /** "ni5hu – EricRosen" */
    players: (white: string, black: string) => `${white} – ${black}`,
    /** A row of the user's own game (2026-12-05, as chess.com and Lichess): "vs EricRosen". */
    versus: (opponent: string) => `vs ${opponent}`,
    /** Spoken after it: the side the user played. */
    asColor: (color: 'white' | 'black') => `as ${color === 'white' ? 'White' : 'Black'}`,
    /** "1-0 by checkmate"; a game whose ending is unknown shows its result alone. */
    ending: (result: GameResult, termination: Termination) => {
      const how = endingWords[termination];
      return how ? `${result} ${how}` : result;
    },
    noValue: '—',
  },
  nav: {
    mainMenu: 'Main menu',
    home: 'Home',
    /** Home / Games / Study / Mirror / Board (U4; Study joined in R2, owner 2026-12-07). */
    games: 'Games',
    study: 'Study',
    mirror: 'Mirror',
    board: 'Board',
    back: 'Back',
    /** The gear at the top of Home (v6 drawing). */
    settings: 'Settings',
  },
  /**
   * The list of keyboard shortcuts (U7), opened with ? on the review and the analysis board, and
   * on a Study puzzle (R3) with its own keys.
   */
  shortcuts: {
    title: 'Keyboard shortcuts',
    close: 'Close',
    or: 'or',
    actions: {
      next: 'Next move',
      previous: 'Previous move',
      first: 'Go to start',
      last: 'Go to end',
      flip: 'Flip board',
      exit: 'Back to the game from your own moves',
      help: 'Show this list',
    },
    /** On a Study puzzle; a key works only while its button is on the screen. */
    studyActions: {
      play: 'Play the move you typed',
      hint: 'Hint',
      skip: 'Skip (before your first try)',
      nextPuzzle: 'Next puzzle',
      tryAgain: 'Try again',
      help: 'Show this list',
    },
    /** How a key is drawn on its key cap; letters are drawn as they are. */
    caps: {
      ArrowRight: '→',
      ArrowLeft: '←',
      ArrowUp: '↑',
      ArrowDown: '↓',
      Escape: 'Esc',
      Home: 'Home',
      End: 'End',
    } as Record<string, string>,
    /** How a screen reader says a key cap drawn as an arrow. */
    spoken: {
      ArrowRight: 'Right arrow',
      ArrowLeft: 'Left arrow',
      ArrowUp: 'Up arrow',
      ArrowDown: 'Down arrow',
      Escape: 'Escape',
    } as Record<string, string>,
  },
  home: {
    title: 'Home',
    /** The wordmark at the top of Home; the dot is drawn in the accent. */
    wordmark: { name: 'chessby', dot: '.', end: 'me' },
    ratings: 'Your ratings',
    seeAll: 'See all',
    /** Spoken with "See all". */
    seeAllLabel: 'See all games',
    /**
     * Under Play Mirror (v6): "42 games analyzed · Blitz level 0 · 3 of 10 played". The level is
     * the Auto-adjust step of the kind of game the user plays most (0 = as built).
     */
    mirrorLine: {
      analysed: (n: number) => `${n} ${n === 1 ? 'game' : 'games'} analyzed`,
      kinds: {
        ultraBullet: 'Bullet',
        bullet: 'Bullet',
        blitz: 'Blitz',
        rapid: 'Rapid',
        classical: 'Classical',
        correspondence: 'Daily',
      },
      level: (kind: string, step: string) => `${kind} level ${step}`,
      played: (played: number, total: number) => `${played} of ${total} played`,
      off: 'Auto-adjust off',
    },
    ratingsLabel: (site: Site) => `Your ${siteNames[site]} ratings`,
    /** Spoken, two sites connected: the ratings switch site when tapped (owner, 2026-11-15). */
    ratingsSwitch: (site: Site, other: Site) =>
      `Your ${siteNames[site]} ratings. Tap to show ${siteNames[other]}.`,
    /** The sync banner (2026-12-06): what went wrong, saved data still shown, and Retry. */
    syncFailed: (site: Site) => `Couldn't update ${siteNames[site]}. Showing saved data.`,
    syncBusy: (site: Site) => `${siteNames[site]} is busy. Showing saved data.`,
    retry: 'Try again',
    retryLabel: (site: Site) => `Try again to update ${siteNames[site]}`,
    retrying: 'Updating…',
    /** "Lichess · <username> · change over the last 12 games" (UX review 2026-12-11): the line
     *  under the ratings says what their changes compare to. */
    accountLine: (site: Site, username: string, note: string) =>
      `${siteNames[site]} · ${username} · ${note}`,
    /** Two sites connected: after the site name and the switch icon (owner, 2026-11-15). */
    accountLineAfterSite: (username: string, note: string) => ` · ${username} · ${note}`,
    continue: 'Continue',
    /** Direction C: the button of the Continue card. */
    continueReview: 'Continue review',
    /** Direction C: the button when the review was read to the end. */
    openReview: 'Open review',
    /** Direction C: the line over the headline, "EricRosen – ni5hu, Rapid, Nov 4". */
    continueMeta: (parts: readonly string[]) => parts.filter((part) => part !== '').join(', '),
    /** Direction C: the headline of the Continue card, "You lost by checkmate" when the user
     *  played the game (as chess.com speaks to the player), else "EricRosen won by checkmate". */
    resultHeadline: (
      result: GameResult,
      termination: Termination,
      white: string,
      black: string,
      you: 'white' | 'black' | null = null,
    ) => {
      const how = endingWords[termination];
      if (result === '1-0' || result === '0-1') {
        const winnerSide = result === '1-0' ? 'white' : 'black';
        const subject =
          you === null
            ? `${winnerSide === 'white' ? white : black} won`
            : you === winnerSide
              ? 'You won'
              : 'You lost';
        if (!how) return subject;
        return how.startsWith('by ') || how.startsWith('on ')
          ? `${subject} ${how}`
          : `${subject}, ${how}`;
      }
      if (result === '1/2-1/2') {
        if (!how) return 'Draw';
        return how.startsWith('by ') ? `Draw ${how}` : `Draw, ${how}`;
      }
      return 'Game not finished';
    },
    /** Direction C: the evaluation graph on Home, spoken. */
    graphLabel: 'Evaluation across the game. Higher means White is better.',
    /** The accuracies on the Continue card, one cell per player (as chess.com's review). */
    accuracy: 'Accuracy',
    /** The user's own cell: "You" in place of their name. */
    you: 'You',
    /** Direction C: the labels inside the graph, Black's share at the top, White's at the foot. */
    graphWhite: 'White',
    graphBlack: 'Black',
    /** Direction C: the turning points under the graph, spoken. */
    momentsLabel: 'Moments to look at',
    /** Spoken on a turning point: "Open the review at 16... Ne5?!" */
    openAt: (move: string) => `Open the review at ${move}`,
    /** v6: the blue button of the Mirror card. */
    playMirror: 'Play Mirror',
    /** Spoken: how far through the game the user is. */
    progress: (ply: number, total: number) => `Move ${ply} of ${total}`,
    pausedAt: (move: string) => `Paused at ${move}`,
    latestReview: 'Latest review',
    notAnalyzed: 'Not analyzed yet',
    recentGames: 'Recent games',
    /** Under the ratings: what their changes compare to. Lichess gives the change over the last
     *  twelve games; Chess.com gives none, so the app keeps the last visit's. */
    ratingsChangeBase: (site: Site) =>
      site === 'lichess' ? 'change over the last 12 games' : 'change since your last visit',
    /** Spoken: the rating change. */
    ratingUp: (n: number) => `up ${n}`,
    ratingDown: (n: number) => `down ${n}`,
  },
  games: {
    title: 'Games',
    /** Under the title with no account: the way to Connect (its own words, not Connect's title). */
    connectLink: 'Connect your chess account',
    /** "Lichess · <username>" */
    accountLine: (site: Site, username: string) => `${siteNames[site]} · ${username}`,
    accountLineFailed: (site: Site, username: string) =>
      `${siteNames[site]} · ${username} · Couldn't update`,
    /** Added to the account line when every site that failed asked the app to wait (HTTP 429). */
    tryLater: 'Try again in a moment',
    /** Every connected account: "Lichess · a · Chess.com · B" (owner, 2026-11-15). */
    accountsLine: (accounts: readonly { site: Site; username: string }[]) =>
      accounts.map((a) => `${siteNames[a.site]} · ${a.username}`).join(' · '),
    /** The same, saying which site could not be updated (no site named when none could). */
    accountsLineFailed: (
      accounts: readonly { site: Site; username: string }[],
      failed: readonly Site[],
    ) => {
      const line = accounts.map((a) => `${siteNames[a.site]} · ${a.username}`).join(' · ');
      const all = accounts.every((a) => failed.includes(a.site));
      return all
        ? `${line} · Couldn't update`
        : `${line} · Couldn't update ${failed.map((s) => siteNames[s]).join(', ')}`;
    },
    filterLabel: 'Filter games',
    /** The last filter: games opened from Board, a link or a PGN (UX review 2026-12-11). */
    filter: { all: 'All', others: 'Opened' },
    /** The summary card (Walnut + Forest, 2026-12-01): "Last 20 games", "11 won". */
    lastGames: (count: number) => `Last ${count} games`,
    won: (count: number) => `${count} won`,
    drawn: (count: number) => `${count} drawn`,
    lost: (count: number) => `${count} lost`,
    /** The chip of a reviewed game: "91% accuracy"; an other game's two: "W 91 · B 84". */
    accuracyChip: (value: string) => `${value}${/\d/.test(value) ? '%' : ''} accuracy`,
    accuracyBoth: (white: string, black: string) => `W ${white} · B ${black}`,
    /** Games opened from Board, a game link or pasted PGN (Fable review A6-06). */
    recentlyOpened: 'Recently opened',
    /** Where an other game came from, in its row. */
    from: { lichess: 'Lichess', chesscom: 'Chess.com', pgn: 'Pasted PGN' },
    /** "Blitz · Pasted PGN · Nov 13"; the time class is left out when unknown. */
    otherMeta: (timeClass: string | null, from: string, date: string) =>
      [timeClass, from, date].filter(Boolean).join(' · '),
    /** Under the two accuracies of an other game: neither side is the user. */
    whiteBlack: 'White · Black',
    noOthers: 'No games opened yet',
    noOthersHint: 'A game you open on Board, from a link or a PGN, is kept in this list.',
    thisWeek: 'This week',
    lastWeek: 'Last week',
    /** "Ni5hu · Nov 12" */
    meta: (opponent: string, date: string) => `${opponent} · ${date}`,
    accuracy: 'Accuracy',
    analyze: 'Analyze',
    analyzing: (percent: number) => `${percent}%`,
    /** A game waiting for the one before it (UX review 2026-12-11), in place of "0%". */
    waiting: 'Waiting',
    noGames: (site: Site) => `No games from ${siteNames[site]} yet`,
    noGamesBoth: 'No games from Lichess or Chess.com yet',
    noGamesHint: 'Your latest games come in every time you open the app.',
    /** A speed filter with no games: "No bullet games". */
    nothingHere: (speed: string) => `No ${speed.toLowerCase()} games`,
    /** Spoken: the button of one row. */
    analyzeGame: (players: string) => `Analyze ${players}`,
  },
  review: {
    title: 'Game Review',
    tabsLabel: 'Review details',
    tabs: { move: 'Move', summary: 'Summary', moves: 'Moves' },
    boardAt: 'Board at the start',
    /** The evaluation bar (owner, 2026-11-15): "Evaluation +2.5, White is better". */
    evalLabel: (figure: string, leader: 'white' | 'black' | 'equal') =>
      `Evaluation ${figure}, ${leader === 'equal' ? 'equal' : leader === 'white' ? 'White is better' : 'Black is better'}`,
    evalPending: 'Evaluation not ready yet',
    /** The Move panel when the win chance moved less than 1% (owner, 2026-11-15). */
    alreadyLost: 'Lost either way.',
    stillWinning: 'Still winning.',
    /** A Miss that let a forced mate go: "Missed mate in 1." */
    missedMate: (moves: number) => `Missed mate in ${moves}.`,
    boardAfter: (move: string) => `Board after ${move}`,
    /** "Board after 8... d5, a mistake": the board's label once the move is analyzed. */
    boardAfterCategory: (move: string, category: MoveCategory) =>
      `Board after ${move}, ${categoryPhrase[category]}`,
    graphLabel: 'Evaluation across the game. Tap to jump to a move.',
    winDropped: (n: number) => `Win chance dropped ${n}%`,
    winHeld: 'Win chance held',
    betterWas: 'Better was',
    /** The quality card of a phone (Walnut + Forest, 2026-12-01): "d5 is inaccurate",
     *  "Kf1 is a blunder", "Re1 is excellent". One line, so the shortest correct English. */
    isCategory: (san: string, category: MoveCategory) => `${san} is ${cardPhrase[category]}`,
    /** The words after the move in that line (" is inaccurate"): on a narrow card they are the
     *  part that shortens, never the move. isCategory = the move + these words. */
    afterMove: (category: MoveCategory) => ` is ${cardPhrase[category]}`,
    /** The words of the step bar (Review, the analysis board), under its icons and on Next; their
     *  spoken names are `showLabel`, `bestLabel` and `stepper`. */
    bar: {
      show: 'Show',
      showLabel: "Show the engine's best move",
      best: 'Best',
      bestLabel: "Play the engine's best move",
      /** Best greyed while the game is still being analyzed (owner, 2026-12-08): a tap on it, and
       *  its tooltip, say why. */
      bestWaiting: 'Available when analysis finishes',
      flip: 'Flip',
      start: 'Start',
      end: 'End',
      back: 'Back',
      next: 'Next',
    },
    /** Spoken: a move of the move strip, "12. e4" or "12... e5". */
    stripMove: (number: number, color: 'white' | 'black', san: string) =>
      `${number}${color === 'white' ? '.' : '...'} ${san}`,
    noMoves: 'No moves',
    /** The move strip of a phone, for screen readers. */
    stripLabel: 'Moves',
    bestWas: 'Best was',
    bestMove: 'Best move',
    /** Under "Rh8# is best" when the move gives mate (UX review 2026-12-11). */
    checkmate: 'Checkmate',
    bookMove: 'Book move',
    start: 'Start of the game',
    startHint: 'Tap Next to step through the moves',
    analyzing: (n: number) => `Analyzing… ${n}%`,
    downloading: (n: number) => `Downloading the engine… ${n}%`,
    /** The engine's files are already on the device (1.1.1). */
    loadingEngine: 'Loading the engine…',
    /** Summary (UX review 2026-12-11): "Accuracy  EricRosen 94.1  ni5hu 88.5" on one line. */
    accuracy: 'Accuracy',
    stopped: "Analysis didn't finish. Tap to try again.",
    /** Under "stopped": the reason's code (1.1.1, Fable review 1.1 B8-01). */
    details: (code: string) => `Details: ${code}`,
    /** The depth of this game's analysis, top right of the review, and analysing again (1.2). */
    depth: {
      pill: (depth: number) => `Depth ${depth}`,
      /** Spoken: the pill as a button. */
      pillButton: (depth: number) => `Analyzed at depth ${depth}. Analyze again`,
      againTitle: (depth: number) => `Analyze again at depth ${depth}?`,
      againBody: (from: number) =>
        `This game was analyzed at depth ${from}. The new result replaces it.`,
      sameTitle: (depth: number) => `Analyzed at depth ${depth}`,
      sameBody: 'To analyze deeper, change the depth in Settings.',
      again: 'Analyze again',
      openSettings: 'Open Settings',
      cancel: 'Cancel',
      /** The same-depth sheet has nothing to cancel. */
      close: 'Close',
    },
    stepper: {
      label: 'Step through the game',
      start: 'Go to start',
      /** Back in the bar: the word on the button is in its spoken name (owner, 2026-12-31). */
      back: 'Back one move',
      /** The move strip's own arrow. */
      previous: 'Previous move',
      next: 'Next move',
      end: 'Go to end',
      flip: 'Flip board',
    },
    /** Spoken: the side of a player row. */
    white: 'White',
    black: 'Black',
    /** Spoken after the pieces a player has taken: "+2" on screen (UI v5 player strip). */
    ahead: (pawns: number) => `ahead by ${pawns} in material`,
    /** "Try your own move": a line of the reader's own on the review board (owner, 2026-11-16). */
    tryLine: {
      /** The bar in place of the tabs: "Your line · from move 8". */
      title: (move: number) => `Your line · from move ${move}`,
      /** After Best (owner, 2026-12-11): the engine's move, not the reader's. */
      bestTitle: (move: number) => `Best line · from move ${move}`,
      back: 'Back to game',
      /** The badge of the Move panel while the engine thinks. */
      checking: 'Checking',
      /** The reader's own move or the engine's reply: the same words for both. */
      checkingMove: 'Checking this move',
      /** "Game move was 8... d5?" */
      gameMoveWas: (move: string) => `Game move was ${move}`,
      better: (move: string) => `Better than ${move} in the game`,
      /** Within 1% of the win chance: another move can be as good, so not "the same". */
      same: 'As good as the game move',
      worse: (move: string) => `Worse than ${move} in the game`,
      /** Followed by the engine's line: "Then 9. Bxh6 gxh6". */
      bestReply: 'Then',
      /** At the start of an analyzed game, under "Tap Next to step through the moves". */
      startHint: 'Drag a piece to try your own move',
      /** Spoken: the choice of piece for a pawn on the last row. */
      promote: 'Choose a piece',
      pieces: { q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' },
    },
  },
  /** Study (R2): puzzles from the reader's own mistakes. */
  study: {
    title: 'Study',
    lede: 'Puzzles from the mistakes in your own games.',
    nextPuzzle: 'Next puzzle',
    topics: 'Topics',
    start: 'Start',
    /** "Find a better move for White". */
    findMove: (side: 'white' | 'black') =>
      `Find a better move for ${side === 'white' ? 'White' : 'Black'}`,
    /** "From your blitz game vs HlalVLSI"; the time class in lower case, left out when unknown. */
    fromGame: (timeClass: string | null, opponent: string) =>
      `From your ${timeClass ? `${timeClass} ` : ''}game vs ${opponent}`,
    /** The same, short, after the move on a puzzle's first card: "blitz vs HlalVLSI". */
    fromGameShort: (timeClass: string | null, opponent: string) =>
      `${timeClass ? `${timeClass} ` : 'game '}vs ${opponent}`,
    /** Spoken name of the Next puzzle card's Start button. */
    startLabel: (side: 'white' | 'black', from: string) =>
      `Start: find a better move for ${side === 'white' ? 'White' : 'Black'}. ${from}`,
    topicNames: {
      opening: 'Opening',
      middlegame: 'Middlegame',
      endgame: 'Endgame',
      tactics: 'Tactics',
    },
    noneYet: 'None yet',
    allSolved: 'All solved',
    /** Spoken count after a topic's name: "Opening 3 puzzles left". */
    left: (n: number) => `${n} ${n === 1 ? 'puzzle' : 'puzzles'} left`,
    /** Under the lists: "5 puzzles from 3 analyzed games". */
    summary: (puzzles: number, games: number) =>
      `${puzzles} ${puzzles === 1 ? 'puzzle' : 'puzzles'} from ${games} analyzed ${games === 1 ? 'game' : 'games'}`,
    noGamesTitle: 'Analyze a game first',
    noGamesHint: 'The moves you could have played better become your puzzles.',
    /** Only analyses made by an older version of the app: Game Review updates them. */
    outdatedTitle: 'Your analyses need updating',
    outdatedHint:
      'They were made by an older version of the app. Open a game in Game Review to update it, and its puzzles appear here.',
    /** Under the lists, when some analyzed games still need updating. */
    outdatedCount: (n: number) =>
      `${n} analyzed ${n === 1 ? 'game needs' : 'games need'} updating: open ${n === 1 ? 'it' : 'them'} in Game Review.`,
    noPuzzlesTitle: 'No clear mistakes yet',
    noPuzzlesHint: 'Analyze more games to get puzzles.',
    doneTitle: 'Every puzzle solved',
    doneHint: 'Analyze more games to add puzzles.',
    goToGames: 'Go to Games',
    loading: 'Finding your puzzles',
    failed: "Your puzzles couldn't be read",
    failedHint: "This device's storage didn't answer. Try again.",
    retry: 'Try again',
    /** A puzzle (R2, the screen the owner approved on 2026-12-07). */
    puzzle: {
      /** Spoken name of the toolbar under the board. */
      toolbar: 'Puzzle actions',
      /** Spoken name of the toolbar button labelled with the game move: it replays that move. */
      replayMove: (san: string) => `Show the move you played, ${san}`,
      /** "You played Bh4 · blitz vs …" around the game move, a button that replays it on the board. */
      youPlayedAround: (from: string) => ({ before: 'You played ', after: ` · ${from}` }),
      /** The progress row under the board: "Opening · 3 of 12" (or "All puzzles · …") and "5 solved". */
      progress: (set: string, n: number, total: number) => `${set} · ${n} of ${total}`,
      solved: (k: number) => `${k} solved`,
      /** The set of puzzles when not opened from a topic row. */
      allTopics: 'All puzzles',
      checking: (san: string) => `Checking ${san}`,
      checkingLine: 'The engine is looking at your move.',
      sameAsGame: 'The same move as in your game. Look again.',
      lookAgain: 'Look again: one move here is much stronger.',
      goodTitle: 'Playable, but there is better',
      goodLine: (san: string) => `${san} is good. One move here is clearly stronger.`,
      betterLine: 'There is an even better move. Look again, or play on to prove yours.',
      playingLine: 'Now keep the advantage against the best replies.',
      replying: 'The engine is choosing its reply.',
      /** "Move 1 of 3" while playing on. */
      counter: (n: number, total: number) => `Move ${n} of ${total}`,
      provedTitle: 'Proved',
      provedLine: (san: string, moves: number) =>
        `You found ${san} and kept the advantage for ${moves} moves.`,
      provedMate: (san: string) => `You found ${san} and gave checkmate.`,
      /** The game ended in a draw by the rules (stalemate, too little material), the result kept. */
      provedDraw: (san: string) => `You found ${san} and held the draw.`,
      slippedTitle: 'The advantage slipped',
      /** Under "Qxf6 is a blunder": the reader's first, found move. */
      slippedLine: (san: string) => `The advantage slipped after ${san}.`,
      shownTitle: (san: string) => `The answer: ${san}`,
      /** After a slip, the answer for the move that slipped: "Qd1 kept the advantage. You played Qxf6." */
      slipAnswerLine: (best: string, played: string) =>
        `${best} kept the advantage. You played ${played}.`,
      /** Under "The answer: Bxf6" (the title names the move): what the game had. */
      shownLine: (played: string) => `You played ${played} in the game.`,
      failedTitle: "Couldn't check this move",
      failedLine: 'The engine stopped. Try again.',
      showAnswer: 'Show answer',
      /** The toolbar's label for Show answer (its spoken name is the whole of it). */
      answer: 'Answer',
      /** Before the first try: on to the next puzzle, nothing saved (owner, 2026-12-07). */
      skip: 'Skip',
      /** Picks up the piece to move, its squares marked; not where it goes (owner, 2026-12-07). */
      hint: 'Hint',
      /** Once the puzzle is over: its game on the review screen, at the move (owner, 2026-12-07). */
      openInReview: 'Open in Game Review',
      /** The toolbar's label for Open in Game Review: the feature's name (owner, 2026-12-11). */
      gameReview: 'Game Review',
      tryAgain: 'Try again',
      /** Play on from a right move when a better one exists, to prove it. */
      playOn: 'Play on',
      nextPuzzle: 'Next puzzle',
      retry: 'Try again',
      backToStudy: 'Back to Study',
      /**
       * The move field (R3, owner 2026-12-08): a move typed in the usual notation or from square
       * to square, played with Enter as if dragged.
       */
      moveField: 'Your move',
      movePlaceholder: 'Type a move, as Nf3 or g1f3',
      /** Under the field on a wide screen. */
      moveHelp: 'Enter plays it · ? lists the keys',
      moveIllegal: (typed: string) => `${typed} isn't a legal move here.`,
      moveUnknown: (typed: string) => `${typed} isn't a move. Type one as Nf3 or g1f3.`,
      /** "Nd2 could be Nbd2 or Nfd2." */
      moveAmbiguous: (typed: string, options: readonly string[]) =>
        `${typed} could be ${
          options.length > 1
            ? `${options.slice(0, -1).join(', ')} or ${options[options.length - 1]}`
            : options.join('')
        }.`,
      /** Spoken (not shown) while playing on: the engine's reply, which only the board shows. */
      engineReplied: (san: string) => `The engine replied ${san}.`,
      /** Spoken while the puzzle is read (its screen's placeholders show). */
      loading: 'Loading the puzzle',
      missingTitle: "This puzzle isn't here",
      missingBody:
        'It may come from a game that is no longer on this device, or from a move made on low time.',
    },
    /** The public puzzles (R5): Lichess puzzles, for a reader with few of their own. */
    practice: {
      /** The group on the hub, under Topics. */
      group: 'Not from your games',
      note: 'Puzzles from Lichess, near your rating. Downloaded once, then they work offline.',
      /** Not "a better move", as on the reader's own puzzles: nobody made a worse one before. */
      findBest: (side: 'white' | 'black') =>
        `Find the best move for ${side === 'white' ? 'White' : 'Black'}`,
      source: (rating: number) => `Not from your games · rated ${rating}`,
      rightTitle: (san: string) => `${san} is right`,
      rightLine: 'Now find the next move.',
      /** No quality name: no engine has looked at a wrong move here. */
      wrongTitle: (san: string) => `${san} isn't the move`,
      solvedTitle: 'Solved',
      solvedLine: 'You found every move.',
      /** The row under the board: "Middlegame · not from your games". The smallest phones leave the
       *  topic out (the screen's title says it), and the rest gets a capital letter. */
      progressTopic: (topic: string) => `${topic} · `,
      progress: 'not from your games',
      /** Spoken (not shown): the stored reply, which only the board shows. */
      replied: (san: string) => `The reply is ${san}.`,
      /** Spoken while the puzzles are read or downloaded. */
      loading: 'Getting the puzzles',
      failedTitle: "Couldn't get these puzzles",
      failedBody: 'Connect to the internet once, and they stay on this device.',
      retry: 'Try again',
      doneTitle: 'Every puzzle solved',
      doneBody: (total: number) => `You solved all ${total} puzzles of this topic.`,
      backToStudy: 'Back to Study',
    },
  },
  search: {
    title: 'Board',
    placeholder: 'Lichess or Chess.com username',
    fieldLabel: 'Player name',
    /** Board's first card (Walnut + Forest, 2026-12-01): one field for a link or a PGN; the field
     *  says what it takes, so the card has no line under its title (UX review 2026-12-11). */
    reviewAny: 'Review any game',
    reviewField: 'Game link or PGN',
    reviewPlaceholder: 'Lichess or Chess.com link, or PGN',
    reviewGame: 'Review game',
    findPlayer: 'Find a player',
    findPlayerSub: 'Any player on Lichess or Chess.com',
    /** The way into the analysis board (owner, 2026-11-26). */
    analysisBoard: 'Analysis board',
    analysisBoardSub: 'Try moves for both sides with the engine',
    /** The games last opened in the review (Walnut + Forest, 2026-12-01). */
    recentlyReviewed: 'Recently reviewed',
    publicNote: "Games on Lichess and Chess.com are public, so you can review anyone's games.",
    pgnInvalid: "This PGN couldn't be read.",
    /** A variant or a game from a set-up position (Fable review A1-06, owner 1.1 round 2). */
    pgnUnsupported: "This game uses a variant or custom start position, which isn't supported yet.",
    /**
     * A pasted PGN with more than one game: only the first opens (Fable review A6-06). `more`: the
     * text goes on beyond the games read (security audit 2026-11-29, S-02), "20+ games".
     */
    pgnMany: (count: number, players: string, more = false) =>
      `This PGN has ${count}${more ? '+' : ''} games. The first one will open (${players}).`,
    /** Text over the paste limit (security audit 2026-11-29, S-02). */
    pgnTooLong: 'This text is too long to read here. Paste one game, or a shorter PGN.',
    noPlayer: (name: string) => `No player named “${name}” on Lichess or Chess.com.`,
    /** A Chess.com link opens through a player's games (1.2): no player known yet. */
    chesscomWho:
      "Chess.com links open through a player's games. Type the username of either player.",
    /** Searched: the names whose games were read, joined with "and". */
    chesscomNotFound: (names: string) =>
      `This game isn't in ${names}'s games. Try the other player, or paste the PGN.`,
    chesscomNoPlayer: (name: string) => `No Chess.com player named “${name}”.`,
    chesscomName: 'Chess.com username',
    chesscomFind: 'Find game',
    and: 'and',
    gameNotLoaded: "This game couldn't be loaded.",
    notAGameLink: "That isn't a Lichess or Chess.com game link.",
    offline: "Can't reach Lichess or Chess.com right now.",
    busy: 'Lichess or Chess.com is busy. Try again in a moment.',
    searching: 'Searching…',
  },
  settings: {
    title: 'Settings',
    groups: {
      accounts: 'Accounts',
      general: 'General',
      analysis: 'Analysis',
      storage: 'Storage',
      about: 'About',
    },
    storageUsed: 'Space used on this device',
    /** Megabytes, one decimal. */
    megabytes: (mb: number) => `${mb.toFixed(1)} MB`,
    storageUnknown: 'Unknown',
    clearData: 'Clear saved data',
    clearTitle: 'Clear everything saved?',
    clearBody:
      'Your connected accounts, games and reviews will be deleted from this device. Nothing changes on Lichess or Chess.com.',
    clearConfirm: 'Clear everything',
    clearCancel: 'Cancel',
    connect: 'Connect',
    accountsNote: 'Your usernames, games and reviews are kept on this device only.',
    /** Light (the default) or dark, picked from a list (2026-12-05). */
    appearance: 'Appearance',
    themeChoice: { light: 'Light', dark: 'Dark', device: 'Match device' },
    /** Move sounds on the review screen (owner, 2026-11-16). */
    sound: 'Sound',
    engine: 'Engine',
    /** The search depth, picked from a list (owner, 1.1 round 1). */
    depth: 'Depth',
    /** The default depth in that list. */
    depthDefault: (depth: number) => `${depth} · Default`,
    analysisNote:
      'Higher depth is more accurate but slower. Games already analyzed keep their results.',
    /** R4 Task 7: the switch under Depth (owner, 2026-12-09, question 8 (a)), on by default.
     *  Named "Background analysis" (owner, 2026-12-16): the longer name was cut at 390 px. */
    background: 'Background analysis',
    /** Added to `analysisNote` where the switch shows (question 8 (a)). */
    backgroundNote:
      'While the app is open, one engine reviews your new games when you are not using it.',
    /** The line under the switch (question 9 (a); the waiting lines: owner, 2026-12-11, 2 (a)). */
    backgroundStatus: {
      working: (done: number, total: number) => `Analyzing your games · ${done} of ${total} done`,
      starting: 'Starting in a moment',
      /** The engine file is not on the device yet: the background never downloads it. */
      needsEngine: 'Starts after you review your first game',
      otherTab: 'Working in another tab',
      yielded: 'Paused while you use the engine',
      paused: 'Paused while the app is in the background',
      done: 'All your games are analyzed',
      /** R4 Task 8: a low battery (Chromium tells it; owner's decision 5 (a)). */
      battery: 'Stopped to save battery',
      /** R4 Task 8 (owner, 2026-12-11, 1 (a)): Data Saver has its own line. */
      saveData: 'Paused while Data Saver is on',
      noAccount: 'Connect an account to start',
    },
    /** Under the Depth row at 20 and 22, and in the review before analysing again (1.2). The
     *  figures were measured: one game, 14 s at 18, 31 s at 20, 65 s at 22 (docs/BENCHMARKS.md). */
    depthSlow: (depth: number) =>
      `Depth ${depth} takes ${depth >= 22 ? 'about 4 to 5 times' : 'about twice'} as long as depth 18.`,
    buyCoffee: 'Buy me a coffee',
    contact: 'Contact',
    version: 'Version',
    licenses: 'Open-source licenses',
    privacy: 'Privacy',
    /** Only on an iPhone or iPad, until the app is opened from the Home Screen (1.2). */
    homeScreen: 'Add to Home Screen',
    connected: 'Connected',
    engineValue: (version: string, variant: string) => `Stockfish ${version} ${variant}`,
  },
  /** The e-mail "Contact" opens (owner, 2026-11-15). */
  contact: {
    subject: 'Chess by me feedback',
    prompt: 'What happened:',
    appVersion: 'App version',
    screen: 'Screen',
    game: 'Game',
    move: 'Move',
    /** The last analysis that failed in this session (1.1.1, B8-01). */
    lastError: 'Last error',
  },
  /** A newer version on the server than the page that runs (1.1.1, Fable review 1.1 B1-02). */
  update: {
    ready: 'A new version is ready. Tap to reload',
    note: 'A new version is ready.',
    reload: 'Reload',
  },
  storage: {
    title: "This browser isn't letting Chess by me save",
    body: 'Chess by me keeps your games and reviews in this browser. Allow site data (cookies and website data) for this site, leave private browsing, or open it in another browser.',
    retry: 'Try again',
    saveFailed:
      "Couldn't save on this device. It may be full: free some space, or clear saved data in Settings.",
    dismiss: 'Close',
  },
  /** A game opened from the app's short address, chessby.me/lichess/<id> (1.2). */
  open: {
    opening: 'Opening the game…',
    from: (site: Site) => `From ${siteNames[site]}`,
    failed: "This game couldn't be loaded",
    toSearch: 'Go to Board',
  },
  /** Settings › Add to Home Screen, on an iPhone or iPad (1.2). Safari's own words in quotes. */
  homeScreen: {
    title: 'Add to Home Screen',
    why: 'Chess by me then opens from its own icon, full screen, and the games already on your phone open without the internet.',
    stepsTitle: 'In Safari on iPhone',
    steps: [
      'Open chessby.me in Safari.',
      'Tap Share: the square with an arrow pointing up. If you can’t see it, tap ⋯ first.',
      'Tap “Add to Home Screen”. You may need to tap “View More” to see it.',
      'Leave “Open as Web App” on, then tap “Add”.',
    ],
    otherTitle: 'Other browsers',
    other:
      'Chrome and other browsers on iPhone have the same Share › Add to Home Screen. On Android, the browser offers to install the app itself.',
  },
  /** Something shared to the app on Android with no game in it (1.2). */
  share: {
    nothing: "That isn't a game",
    hint: 'Share a game from Lichess or Chess.com, or a PGN, to review it here.',
  },
  error: {
    title: "This page couldn't be shown",
    body: 'What is saved on this device is safe.',
    home: 'Back to Home',
  },
  privacy: {
    title: 'Privacy',
    sections: [
      {
        // Security audit 2026-11-29, S-08: Mirror (1.4) keeps data too.
        title: 'Kept on this device',
        // One fact per line (UX review 2026-12-11); every fact of the audit kept.
        body: [
          'Your usernames, the games the app loads, their reviews, your ratings and where you stopped in each game.',
          'Mirror: what it learns from your games, the games you play against it and its settings.',
          'Study: how each puzzle went, and the Lichess puzzles you open. Those come with the app, not from Lichess.',
          'Engine results for positions already analyzed, so the next analysis is faster. Positions only, no names or games; up to about 50 MB.',
          'All of it stays in this browser. None of it is sent to the maker of the app.',
        ],
      },
      {
        title: 'Sent to Lichess and Chess.com',
        body: [
          'The usernames you connect or look up, and the game of a link you paste or share. A Chess.com game is found in a player’s games by their username.',
          'Like any website, they see your IP address.',
          'Nothing else is sent.',
        ],
      },
      {
        title: 'Not in this app',
        // Security audit 2026-11-29, S-03: a game's address is a web address like any other.
        body: [
          'No tracking, no analytics, no ads, no cookies.',
          'Cloudflare delivers the site, like a web host. A game’s address on chessby.me (such as chessby.me/lichess/…), with the game’s number and any username in it, reaches Cloudflare like any web address. The site does not store it.',
        ],
      },
    ],
    contactTitle: 'Questions',
    contactBody: 'Write to',
    /** R4 Task 7 (owner, 2026-12-11, 4 (a)): added to "Kept on this device" where the background
     *  runs. */
    background:
      'While the app is open, it analyzes the games kept on this device when you are not using the engine. Nothing is sent anywhere for this.',
    /** R4 Task 9 (owner, 2026-12-14, C (a)): added to "Sent to Lichess and Chess.com", before its
     *  last line, where the background runs. */
    backfill:
      'When Study is short of puzzles, the app also asks for your older games. Only your username is sent.',
  },
  licenses: {
    title: 'Open-source licenses',
    note: 'Chess by me is free software under GPL-3.0. It is built with these.',
    notices: 'Full license texts and notices',
    source: 'Source code',
  },
  /** The analysis board (owner, 2026-11-26). */
  analysis: {
    title: 'Analysis',
    settingsButton: 'Analysis settings',
    tabsLabel: 'Analysis details',
    /** One name for the engine's lines on every size (owner, 2026-12-11): Suggestions. */
    tabs: { move: 'Move', moves: 'Moves', suggestions: 'Suggestions' },
    /** Under the board at the start, where no opening is named yet. */
    startPosition: 'Starting position',
    /** The evaluation in plain words (thresholds: owner, 2026-12-01). */
    standing: {
      equal: 'The position is equal',
      ahead: (side: 'white' | 'black', by: 'slightly' | 'clearly' | 'winning') =>
        `${side === 'white' ? 'White' : 'Black'} is ${by === 'winning' ? 'winning' : `${by} ahead`}`,
      mate: (side: 'white' | 'black', moves: number) =>
        `${side === 'white' ? 'White' : 'Black'} has mate in ${moves}`,
      over: 'The game is over',
    },
    toMove: (side: 'white' | 'black') => `${side === 'white' ? 'White' : 'Black'} to move`,
    /** The rest of a line after its first move, as moves only: "Bc5 Nf3 Qe7". */
    then: (rest: readonly string[]) => rest.join(' '),
    /** The tag of an engine line against the first one (owner, 2026-12-01). */
    tags: { best: 'Best', good: 'Good', weaker: 'Weaker' },
    /** Spoken before a suggestion, which is then read as shown: "Play +0.3 20. Re1 Best Bc5 …". */
    play: 'Play',
    start: 'The starting position. Make a move on the board.',
    thinking: 'Thinking…',
    bookMove: 'A well-known opening move.',
    nextInBook: (moves: string) => `Next in the book: ${moves}`,
    noMoves: 'No moves yet. Make one on the board.',
    gameOver: 'The game is over in this position.',
    /** Under the engine lines: the depth and time they were searched with. */
    linesFoot: (depth: number, seconds: number) => `Depth ${depth} · ${seconds} s per move`,
    linesOff: 'Engine lines are off.',
    turnOnInSettings: 'Turn them on in the settings.',
    stopped: 'The engine stopped. Tap to try again.',
    settings: {
      title: 'Settings',
      close: 'Close',
      onBoard: 'On the board',
      evalBar: 'Evaluation bar',
      suggestion: 'Suggestion arrow',
      threat: 'Threat arrow',
      labels: 'Move labels',
      engine: 'Engine',
      lines: 'Show engine lines',
      time: 'Time per move',
      seconds: (seconds: number) => `${seconds} s`,
      timeNote: 'Longer is stronger but slower.',
      general: 'General',
      sound: 'Sound',
    },
  },
  /**
   * The landing page (/welcome, owner 2026-12-19): what a first visit sees before Connect. Every
   * claim is one the app keeps; the board is a real, public-domain game, named.
   */
  welcome: {
    /** The large title is the promise; the name is in the top bar (owner, 2026-12-19). No-break
     *  spaces keep the thought's groups together, so it breaks only as "See where / every game /
     *  was won and lost." or "See where every game / was won and lost." */
    title: 'See where every\u00a0game was\u00a0won and\u00a0lost.',
    promise: 'Free, unlimited game review for Lichess and Chess.com, right in your browser.',
    start: 'Review my games',
    pasteInstead: 'Paste a PGN instead',
    /** The top bar's link on the right (owner, 2026-12-19); it goes where Review my games goes. */
    openApp: 'Open the app',
    /** Three short feature lines (owner, 2026-12-19, worded so each says only what v1.9.0 does:
     *  the review has no per-game rating and no coach-style notes). */
    featuresLabel: 'What the review gives you',
    features: {
      marks: {
        lead: 'Every move marked',
        line: 'Brilliant to Blunder, with the better move where there was one.',
      },
      accuracy: {
        lead: 'Accuracy and turning points',
        line: 'How well each side played, and where the game turned.',
      },
      privacy: {
        lead: 'Private',
        line: 'The engine runs in your browser. Your games stay on your device.',
      },
    },
    /** The quiet line pinned to the foot of the first screen. */
    footer: 'No account needed · Your games stay on your device',
    /** The board's name for screen readers (the caption is gone, owner 2026-12-19): the game, who
     *  played and where. Its moves are not read out. */
    boardLabel:
      'Animated board: the Opera Game, Paul Morphy against Duke Karl of Brunswick and Count Isouard, Paris 1858',
  },
  connect: {
    /** The first launch (UX review 2026-12-11): the first screen says what the app is. */
    title: 'Chess by me',
    intro:
      'Reviews your own games, move by move. Type your username to bring in your latest games. No password needed.',
    /** Opened from Settings for an account already connected: "Lichess account". */
    accountTitle: (site: Site) => `${siteNames[site]} account`,
    accountIntro:
      'Games of this account come in every time you open the app. Type another username to switch.',
    /** Opened from Settings for a site not connected yet. */
    connectIntro: 'Your latest games come in every time you open the app. No password needed.',
    sitesLabel: 'Where you play',
    username: (site: Site) => `${siteNames[site]} username`,
    continue: 'Continue',
    /** The button for an account already connected. */
    change: 'Change account',
    checking: 'Checking…',
    pasteInstead: 'Paste a PGN instead',
    laterNote: 'You can connect the other site later in Settings.',
    notFound: (name: string, site: Site) => `No ${siteNames[site]} player named “${name}”.`,
    offline: (site: Site) =>
      `Can't reach ${siteNames[site]} right now. Check your connection and try again.`,
    busy: (site: Site) => `${siteNames[site]} is busy. Try again in a moment.`,
    disconnect: 'Disconnect',
    disconnectTitle: (site: Site) => `Disconnect ${siteNames[site]}?`,
    disconnectBody: (name: string) =>
      `The games and reviews of ${name} saved on this device will be deleted.`,
    disconnectConfirm: 'Disconnect and delete',
    disconnectCancel: 'Cancel',
  },
  /** Mirror mode (1.4): a bot that opens and slips like the user. Named "Mirror" (owner, 2026-11-27). */
  mirror: {
    title: 'Mirror',
    /** The row on Home and in Search. */
    entry: 'Play your Mirror',
    entrySub: 'A bot that opens and slips like you',
    account: (name: string, site: Site) => `${name} · ${siteNames[site]}`,
    rough: 'Rough Mirror',
    /** A strong player with no blunders of their own yet (owner, 2026-11-27, F4). */
    nearEngine: 'Until then it plays close to the engine, as players of your rating do.',
    bookDepth: (moves: number) =>
      `Your book is about ${moves} ${moves === 1 ? 'move' : 'moves'} deep`,
    noBook: 'No opening book yet',
    /** The status card (UX review 2026-12-11, with the owner's #5): "1 analyzed game" on the bar. */
    analyzedGames: (games: number) => `${games} analyzed ${games === 1 ? 'game' : 'games'}`,
    builtFrom: (games: number) => `Built from ${games} ${games === 1 ? 'game' : 'games'}`,
    updated: (when: string) => `Updated ${when}`,
    today: 'today',
    building: 'Building your Mirror',
    /** Under "Built from": how the account's games were imported (import depth, owner Q2). Only
     *  shown when games were left out (UX review 2026-12-11). */
    imported: {
      used: (count: number) => `${count} used (the newest) · older games not read`,
      variants: (count: number) => `${count} variant ${count === 1 ? 'game' : 'games'} left out`,
      failedMonths: (count: number) =>
        `${count} ${count === 1 ? 'month' : 'months'} couldn't be read, trying again next update`,
      failedLichess: "Older games couldn't be read, trying again next update",
      reading: (site: Site, month: string | null, games: number, target: number) =>
        `Reading ${siteNames[site]}${month ? `: ${month}` : ''} · ${games} of ${target} games`,
    },
    /** Analyze games, in the box under "Built from" (owner, 2026-11-28). */
    analyse: {
      title: 'Analyze games',
      games: (count: number) => `${count} ${count === 1 ? 'game' : 'games'}`,
      /** Q1: the first size over what is left analyses what is left. */
      left: (count: number) => `${count} left`,
      /** Always approximate: "~3 min", "~1 h 10 min". */
      about: (hours: number, minutes: number) =>
        hours === 0
          ? `~${minutes} min`
          : minutes === 0
            ? `~${hours} h`
            : `~${hours} h ${minutes} min`,
      /** Spoken; it holds the words the button shows ("2 games" or "2 left"), WCAG 2.5.3. */
      buttonLabel: (count: number, about: string, left = false) =>
        left
          ? `Analyze the ${count} left, ${about}`
          : `Analyze ${count} ${count === 1 ? 'game' : 'games'}, ${about}`,
      progress: (done: number, total: number, about: string) => `${done}/${total} · ${about} left`,
      paused: (done: number, total: number) => `${done}/${total} · Paused while you play`,
      cancel: 'Cancel',
      finished: (count: number) => `${count} ${count === 1 ? 'game' : 'games'} analyzed`,
      /** Cancelled after at least one game. */
      stopped: (count: number) => `Stopped · ${count} ${count === 1 ? 'game' : 'games'} analyzed`,
      failed: (count: number) => `${count} couldn't be analyzed`,
      noneLeft: 'Every game here is analyzed.',
      phoneNote: 'Takes a while on a phone. Keep it plugged in.',
      /**
       * What the Mirror would be after a batch (owner, 2026-11-28). The steps are the profile's
       * tiers; what each step can learn is an estimate, hence "roughly".
       */
      outcome: (
        games: number,
        tier: 'rough' | 'overall' | 'phase' | 'phase-clock',
        done: boolean,
      ) => {
        const have = `${done ? 'You have' : "You'd have"} ${games} analyzed ${games === 1 ? 'game' : 'games'}`;
        return {
          rough: `${have}: a rough Mirror, it copies how players of your rating slip.`,
          overall: `${have}: roughly enough for it to learn how often you slip.`,
          phase: `${have}: roughly enough for it to learn when you slip, opening, middlegame or endgame.`,
          'phase-clock': `${have}: roughly enough for it to also learn how you slip when your clock runs low.`,
        }[tier];
      },
      /** The tapped batch would not reach another step. */
      /** `need`: the analyzed games the next step needs, when the games left cannot reach it. */
      stays: (
        games: number,
        rough: boolean,
        next: number | null,
        top: boolean,
        need: number | null = null,
      ) => {
        const count = `${games} ${games === 1 ? 'game' : 'games'}`;
        if (next === null && need !== null) {
          return `${rough ? 'Still a rough Mirror' : 'No new step'} with all ${count} analyzed. The next step needs ${need}.`;
        }
        const where = rough
          ? `Stays a rough Mirror at ${games} analyzed ${games === 1 ? 'game' : 'games'}`
          : `No new step at ${games} analyzed ${games === 1 ? 'game' : 'games'}`;
        if (top) return `${where}: it already learns all it can from your games.`;
        if (next === null) return `${where}: not enough games left for the next step.`;
        return `${where}, ${next} gets you to the next step.`;
      },
    },
    /**
     * M6 in the box (docs/mirror-m6-plan.md): Serious games against the Mirror nudge it, per kind
     * of game. `step` is -3..3, + = stronger.
     */
    adjust: {
      switchLabel: 'Auto-adjust',
      kinds: {
        ultraBullet: 'bullet',
        bullet: 'bullet',
        blitz: 'blitz',
        rapid: 'rapid',
        classical: 'classical',
        correspondence: 'daily',
      },
      off: 'Auto-adjust is off. Your Mirror plays as built from your games.',
      first: (played: number, total: number, kind: string) =>
        `Serious ${kind} games tune your Mirror: ${played} of ${total} played.`,
      since: (played: number, total: number, kind: string) =>
        `${played} of ${total} Serious ${kind} games since then.`,
      /** Where the Mirror is now, with why when the last change went that way. */
      made: (step: number, why: string | null) => {
        const size = Math.abs(step);
        const word = size === 1 ? 'a bit ' : size === 3 ? 'much ' : '';
        const limit = size === 3 ? ' (the limit)' : '';
        const now = `Made ${word}${step > 0 ? 'stronger' : 'weaker'}${limit}`;
        return why ? `${now} ${why}.` : `${now}.`;
      },
      /** Back at step 0 after a change. */
      back: (why: string) => `Back to your Mirror as built ${why}.`,
      /** The last change went back towards the Mirror as built. */
      stepBack: (stronger: boolean, why: string) =>
        `Last change: a step ${stronger ? 'stronger' : 'weaker'} ${why}.`,
      /** "after you won 8 of your last 10 Serious blitz games"; with draws, the score. */
      why: (
        result: { wins: number; draws: number; losses: number; stronger: boolean },
        total: number,
        kind: string,
      ) => {
        const games = `of your last ${total} Serious ${kind} games`;
        if (result.draws > 0) {
          const points = result.wins + result.draws / 2;
          const shown = Number.isInteger(points) ? String(points) : `${Math.floor(points)}½`;
          return `after you scored ${shown} ${games}`;
        }
        return result.stronger
          ? `after you won ${result.wins} ${games}`
          : `after you lost ${result.losses} ${games}`;
      },
      reset: 'Reset adjustment',
    },
    buildFailed: "Your Mirror couldn't be built. You can still play a level.",
    level: 'Level',
    levelNote: 'Connect an account in Settings to play a bot that plays like you.',
    playAs: 'Play as',
    colors: { white: 'White', random: 'Random', black: 'Black' },
    time: 'Time',
    /** U5: the Game group's row that opens the time sheet. */
    timeControl: 'Time control',
    timeValue: (time: string, kind: string) => `${time} ${kind}`,
    close: 'Close',
    /** U5: the groups under the status card. */
    gameGroup: 'Game',
    /** U5: the step bar in the status card, the profile's four tiers. */
    steps: (step: number, games: number) =>
      `Step ${step} of 4 · ${games} analyzed ${games === 1 ? 'game' : 'games'}`,
    mode: 'Mode',
    modes: { practice: 'Practice', serious: 'Serious' },
    modeNote: 'Practice lets you take moves back. Serious games tune your Mirror.',
    play: 'Play',
    /** U5: with the user's own Mirror (a level keeps "Play"). */
    playMirror: 'Play Mirror',
    /** The play screen. */
    navTitle: (timeClass: string, time: string, mode: string) => `${timeClass} ${time} · ${mode}`,
    mirrorOf: (name: string) => `Mirror of ${name}`,
    /** The play screen of a phone (Walnut + Forest, 2026-12-01, drawing FINAL 7). */
    playTitle: 'Mirror',
    /** The chip of the phone's header: "3+0 · Practice" (the time class is read out in full). */
    chip: (time: string, mode: string) => `${time} · ${mode}`,
    yourMove: 'Your move',
    mirrorThinking: 'Your Mirror is thinking…',
    botThinking: (name: string) => `${name} is thinking…`,
    levelBot: (rating: number) => `Level ${rating}`,
    you: 'You',
    clockLabel: (who: string, time: string) => `${who}, ${time} left`,
    toMove: 'to move',
    engineLoading: 'Getting the engine ready',
    engineFailed: "The engine couldn't start. Go back and try again.",
    thinking: 'Thinking',
    bookMove: 'From your book',
    movesLabel: 'Moves',
    /** Spoken name of the bar under the board. */
    toolbar: 'Game actions',
    resign: 'Resign',
    offerDraw: 'Offer draw',
    takeBack: 'Take back',
    resignTitle: 'Resign this game?',
    resignConfirm: 'Resign',
    cancel: 'Cancel',
    drawDeclined: 'Draw declined',
    /** Spoken after the bot's move, which only the board shows. */
    botPlayed: (name: string, san: string) => `${name} played ${san}.`,
    /** The end of the game. */
    won: 'You won',
    lost: 'You lost',
    drawn: 'Draw',
    resultLine: (score: string, reason: string, moves: number) =>
      `${score} ${reason} · ${moves} ${moves === 1 ? 'move' : 'moves'}`,
    reasons: {
      checkmate: 'by checkmate',
      stalemate: 'by stalemate',
      insufficient: 'by insufficient material',
      threefold: 'by repetition',
      fiftyMoves: 'by the 50-move rule',
      timeout: 'on time',
      timeoutDraw: 'on time, nothing left to mate',
      resignation: 'by resignation',
      agreement: 'by agreement',
    },
    playAgain: 'Play again',
    /** After the game (plan M5): saved in Games (owner, 2026-12-11: no filter name); opened in Game Review. */
    review: 'Review',
    savedNote: 'Saved in Games.',
    /** Share (owner, 2026-11-27): the PGN as text, or copied when there is no share sheet. */
    share: 'Share',
    shareLabel: 'Share this game',
    shareTitle: 'Chess by me · Mirror game',
    copied: 'PGN copied',
    shareFailed: "Couldn't share this game",
    bookTitle: 'From your book',
    bookLine: (first: string, last: string) => (first === last ? first : `${first} … ${last}`),
    bookCount: (san: string, count: number, total: number) =>
      `You played ${san} here in about ${count} of ${total} games`,
    slipTitle: 'A mistake like yours',
    slipTitleLevel: 'A mistake of this level',
    phases: { opening: 'Opening', middlegame: 'Middlegame', endgame: 'Endgame' },
    clocks: {
      over60: 'over a minute left',
      '20to60': '20 to 60 s left',
      under20: 'under 20 s left',
    },
    slipLine: (where: string, percent: number, level: boolean) =>
      level
        ? `${where}: players of this rating slip on about ${percent}% of such moves`
        : `${where}: you slip on about ${percent}% of moves here`,
    leaveTitle: 'Leave this game?',
    leaveBody: 'It counts as a resignation.',
    leaveConfirm: 'Leave',
  },
};

const categoryPhrase: Record<MoveCategory, string> = {
  brilliant: 'a brilliant move',
  great: 'a great move',
  best: 'the best move',
  excellent: 'an excellent move',
  good: 'a good move',
  book: 'a book move',
  inaccuracy: 'an inaccuracy',
  mistake: 'a mistake',
  miss: 'a miss',
  blunder: 'a blunder',
};

/** The quality card's title after "d5 is": short, as it is one line that ends in "…" when too
 *  long. "inaccurate" and "book" keep it as wide as the old "d5 is Inaccuracy" (measured at
 *  375x667, where the title has about 140px). */
const cardPhrase: Record<MoveCategory, string> = {
  brilliant: 'brilliant',
  great: 'great',
  best: 'best',
  excellent: 'excellent',
  good: 'good',
  book: 'book',
  inaccuracy: 'inaccurate',
  mistake: 'a mistake',
  miss: 'a miss',
  blunder: 'a blunder',
};

const endingWords: Record<Termination, string> = {
  checkmate: 'by checkmate',
  resignation: 'by resignation',
  timeout: 'on time',
  abandonment: 'abandoned',
  stalemate: 'stalemate',
  repetition: 'by repetition',
  'fifty-move': 'fifty-move rule',
  'insufficient-material': 'insufficient material',
  'timeout-vs-insufficient-material': 'time out, insufficient material',
  agreement: 'by agreement',
  unknown: '',
};

export type Messages = typeof en;
