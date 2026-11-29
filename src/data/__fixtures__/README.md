# Recorded API responses

Real responses from public APIs, recorded on 2026-11-13 by `scripts/record-import-fixtures.mjs`
(run `node scripts/record-import-fixtures.mjs` to record again; the contents will differ because
the accounts keep playing). Both accounts are public figures and the data is public. Requests
carry the generic User-Agent `chess-review-dev`.

| File | Source | Trimming |
|---|---|---|
| `lichess-user.ndjson` | `https://lichess.org/api/games/user/EricRosen?max=5&pgnInJson=true&clocks=true&opening=true`, header `Accept: application/x-ndjson` | none (5 games, as returned) |
| `chesscom-archives.json` | `https://api.chess.com/pub/player/hikaru/games/archives` | none |
| `chesscom-month.json` | `https://api.chess.com/pub/player/hikaru/games/2026/11` (the newest archive at the time) | only the last 6 of 220 games kept, wrapped as `{ "games": [...] }` |
| `chesscom-prev-month.json` | `https://api.chess.com/pub/player/hikaru/games/2026/10` (the second newest archive) | only the last 6 of 583 games kept, same wrapping. Added so the "second archive" path is tested against a real response. |

Neither month held a game with `rules` other than `chess`, so none was added. Tests that need a non-standard Chess.com game change the `rules` field of one recorded game inside
the test itself and say so there.

## `chesscom-depth.json` (import depth, 2026-11-28)

The whole Chess.com archive of a friend's account (a private person; the owner's choice: anonymised),
recorded on 2026-11-28 by `scripts/record-chesscom-depth-fixture.mjs`, for the tests of how far back
an import reads (`src/data/chesscom.depth.test.ts`, `docs/import-depth-plan.md`). 30 months, 856
games, 843 with `rules` `chess` (13 odds chess or chess960). Mostly rapid, few games in recent
months, so the newest 200 standard games reach back nine months.

Kept as recorded: the months and their order, each game's `end_time`, `rated`, `rules`,
`time_class`, `time_control`, ratings and result codes. Replaced: every name (the account is
`friend`, opponents `opp1`, `opp2`, ...), game links and `uuid`s, and the moves: each PGN is a short
stand-in game (1. e4 e5 2. Nf3 Nc6) with the real date, time control and result. Shape:
`{ recorded, account, archives: [url...], months: { "YYYY/MM": [game...] } }`; archive URLs use
the player name `friend`.

## `lichess-depth.ndjson` (import depth, 2026-11-28)

`https://lichess.org/api/games/user/EricRosen?max=12&perfType=ultraBullet,bullet,blitz,rapid,classical,correspondence&pgnInJson=true&clocks=true&opening=true`,
header `Accept: application/x-ndjson`, recorded on 2026-11-28 by
`scripts/record-lichess-depth-fixture.mjs`, as returned (12 games, newest first). The tests of
`src/data/lichess.depth.test.ts` serve these lines back page by page, honouring `since`, `until` and
`max` as Lichess does. Lichess answered this endpoint with 404 to curl's default User-Agent that
day, and with 200 to a browser's; the script names itself like a browser.
