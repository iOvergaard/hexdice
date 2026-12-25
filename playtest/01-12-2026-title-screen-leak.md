# Old title screens were kept in memory (01-12-2026)

A performance measurement of the production build at `e97d815` (30-11-2026) found that each new game started from the title added about 900 DOM nodes, exactly 15 event listeners and 0.2 MB of heap that were never released.

## Cause

It was the title screen that stayed, not the game screen. The offline note on the title (`offlineNote` in `src/ui/screens.ts`, added in #42) subscribed to the offline status once per title screen, and only unsubscribed when a status change arrived after the note had left the page. Once the worker is ready the status never changes again (and on the dev server it never changes at all), so every title screen you left stayed referenced: the note, and through it the whole screen with the board behind the menu.

How it was confirmed, on the production build in headless Chromium:

- After three visits to the title, `Runtime.queryObjects` found three detached `main.title` trees of 869 elements each, and no detached `main.game` tree.
- With the subscription taken out and nothing else changed, the counts stopped growing and no detached tree was left.

## Fix

One subscription for the page, made when the module loads, which looks up the note on screen (`.offline-note`) and updates it. A new note reads the current status when it is built, as before. Nothing holds an element any more.

## Numbers

Production build, headless Chromium through CDP, forced collection twice before each sample, 8 Hard players at instant speed. Game 1 starts from a link; each further game is Title, Start, Yes. Heap / nodes / listeners after each game, at 375×812:

| Game | Before | After |
|---|---|---|
| 1 | 2.48 MB / 1,457 / 31 | 2.48 MB / 1,457 / 31 |
| 2 | 3.79 MB / 2,333 / 61 | 3.56 MB / 1,438 / 46 |
| 3 | 3.95 MB / 3,321 / 76 | 3.74 MB / 1,413 / 46 |
| 4 | 4.13 MB / 4,154 / 91 | 3.92 MB / 1,346 / 46 |
| 5 | 4.42 MB / 5,025 / 106 | 3.99 MB / 1,333 / 46 |
| 6 | 4.57 MB / 6,139 / 121 | 3.93 MB / 1,331 / 46 |

Eleven games in a row after the fix: 4.21 MB / 1,388 / 46 at 375×812 and 4.06 MB / 1,356 / 46 at 1280×800. Nodes move between about 1,300 and 1,480 with the size of the ending on screen. Games after the first use a random seed, so no two runs play the same games.

## Scenarios

| Scenario | Result | How |
|---|---|---|
| Nodes and listeners stop growing over new games | Verified | New e2e `a new game from the title lets go of the screens it left`, desktop and phone: the title holds the same listener count and (within 100) the same node count three games later. In the 16 runs that printed the counts it was 990 or 991 nodes and 51 listeners on every visit. Before the fix it fails with 51 listeners becoming 96. Also the production build numbers above, at 375×812 and 1280×800. |
| No title or game screen is left detached | Verified | Production build, `Runtime.queryObjects` after 11 games at both sizes: no detached element with a live reference. |
| The title says saving, then ready, while it is on screen | Verified | Existing e2e `the title says when the game is saved for offline play`, desktop and phone. |
| A second title screen follows the status too | Verified | Production build, throwaway script, both sizes: with the worker's install held, the first title says saving; Start, Yes, Quit; the second title says saving and turns to ready when the install is released. This is the case the old per-note subscription existed for. ![second title, saving](screens/title-leak-phone-second-title-saving.png) ![second title, ready](screens/title-leak-phone-second-title-ready.png) |
| The worker turns ready while a game is on screen | Verified | Same script: a link game starts at once, so no note is on the page when the status changes. No page error, and the title after the game says ready. ![title after a link game](screens/title-leak-desktop-title-after-link-game.png) |
| Start, No, Yes, play to the end, Title | Verified | Same script: the note says ready and there is one note on the page. |
| Heap stops growing | Partly verified | The 0.2 MB a game is gone: game 6 holds 3.93 MB where it held 4.57 MB. In the eleven-game run the heap still rose by about 0.1 MB from game 6 to game 11 (4.10 to 4.21 MB at 375×812, 3.96 to 4.06 MB at 1280×800), with nodes and listeners flat. Not looked into: the games differ in length, so it may be the size of each game's ending rather than something kept. |
| Dev server: the note stays hidden | Verified | Existing e2e `the dev server registers no service worker`. |
| Safari / Firefox | Not testable here | e2e and the measurements run Chromium only. The fix does not depend on the browser, but the counts were not taken elsewhere. |
| Long sessions on a real phone | Not testable here | Measured in headless Chromium at phone size, not on a device. |

## Gates

- `npm run check`: 257 passed.
- `npm run e2e` (`E2E_PORT=5196`): 162 passed, 26 skipped.
- The new test alone, repeated 10 times on each of desktop and phone: 20 passed with the fix, 2 failed of 2 without it. It samples on the title screen with tracing off; an earlier version that sampled on the ending failed 3 runs in 40, because the ending's node count varies with the game and tracing adds nodes of its own.
