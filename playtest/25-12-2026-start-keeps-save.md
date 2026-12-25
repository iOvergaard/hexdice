# Start keeps your saved game (25-12-2026)

[Issue 49](https://github.com/iOvergaard/hexdice/issues/49): with a game in progress, pressing Start on the title deleted the save at once, before you answered "Play on this map?". The question covers the game bar, Quit included, so the only way back was a reload, and by then Continue game was gone. [Pull request 19](https://github.com/iOvergaard/hexdice/pull/19) fixed the same loss for Quit and links and left this one for later.

## The change

Dealing a map no longer touches the save (`newGame()` in `src/game/controller.ts`). Yes already saved the new game over the old one, so that is now the moment yours is replaced. No rule, layout or text changes.

## Scenarios

| Scenario | Result |
|---|---|
| Start, No, then reload: the title offers Continue game, which comes back to the same position | Verified: browser test on desktop and Pixel 7, which failed before the fix. By hand at 375×812: identical board, round and 52-move log |
| Start, then Yes: the new game replaces the save | Verified: same browser test, and by hand (the save changed from the old seed to the new one on Yes, not before) |
| Quit and Continue, game links, a finished game, a game you're out of | Verified: the other browser tests in `tests/e2e/resume.spec.ts` |
| Reload on the question with no game in progress: no Continue game | Partly verified: nothing is saved before Yes, by reading the code. Not tried by hand |
| Start opened on top of a game link | Partly verified: it takes the same path. Not tried by hand |
| The browser refuses to save the new game (storage full) | Not tested: your old game would then stay the one to continue. Before, nothing was |
| Safari and iOS | Not testable here: Chromium only |

## Not changed

There's still no way back from "Play on this map?" except a reload. The question covers Quit, and No deals another map. Your game is safe now, but on a phone's home screen a reload means closing the app and opening it again.

## Gates

- `npm run check`: 270 passed, tsc clean.
- `npm run e2e`: 164 passed, 26 skipped (the same per-project skips as CI on main: 14 on desktop, 12 on phone).
- `npm run perf`: passes. JavaScript 39.1 kB, CSS 7.0 kB, offline cache 351 kB, board painted after 267 ms, 1,265 elements.
- `npm run sim`: not run. Nothing in the engine or AI changed.

## Screenshots

`playtest/screens/start-keeps-save-{desktop,phone}.png` (gitignored): the title after Start, No and a reload, with Continue game.
