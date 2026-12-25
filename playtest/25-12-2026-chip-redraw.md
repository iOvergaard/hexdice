# The player bar redraws only the players that changed (25-12-2026)

A study of the game on slower devices found that every update rebuilt all the player chips, up to eight. Each chip is a size container (`container-type: inline-size`), so every new one is styled and laid out from scratch.

## The change

`Hud.render()` in `src/ui/hud.ts` still builds every chip, then puts only those that differ from the chip already there (`isEqualNode`) on the page. If the number of players changes, it replaces them all, as before. No rule, layout or text changes.

## Fewer chips replaced

Seed 1, eight players, Hard, at 375×812, counted in the page:

| | Updates | Chips replaced before (8 per update) | Chips replaced now |
|---|---|---|---|
| Whole game, 10 rounds | 538 | 4,304 | 516 |
| Its replay | 268 | 2,144 | 516 |

Tapping one of your territories replaces none. An attack that captured one replaced two: yours and theirs.

## Frames

Measured on 25-12-2026 for the study, on an M1 Pro: one computer round at Fast, from the same saved eight-player game. They come from the study's prototype, whose `hud.ts` is the same as this one. They were not measured again on this branch. The token box cache and the terrain layers are other parts of that prototype and are not in this change.

Playwright's WebKit 27.2 at 375×812, two runs each, frames shown in a round of about 6 s:

| Build | Frames |
|---|---|
| Live build | 131 to 138 |
| **This change alone** | **362** |
| Token box cache alone | 126 |
| Everything together | 358 |

Chromium as a phone stand-in (CPU slowed 4x, 2x density, software drawing on one thread), share of frames dropped:

| Build | Dropped |
|---|---|
| Live build | 25% |
| This change and the token box cache | 24% |
| Those and the terrain on its own layers | 1% |

What this does and doesn't show:

- In Playwright's WebKit this change alone gives the whole gain. Why it affects WebKit's drawing that much was not established.
- It does not fix dropped frames in Chromium. The terrain layers do, but they cost memory (30 to 58 MB at peak at 2x density) and wait for a check on a real Android phone.
- The WebKit numbers may not match what Safari players see. One round of the live build in real Safari 27.3 on the same Mac already ran at about 120 frames a second with no slow frames, with the screen locked.
- No real phone has been measured.

## Did anything rely on new chips?

| What | Finding |
|---|---|
| Event listeners | None on a chip. The bar's listeners are on End turn, speed, Quit, sound and help, which are never replaced |
| Focus | Nothing in a chip can take focus |
| Animations and transitions | None on a chip, in the stylesheet or running in the page. The current player's highlight, the knocked-out look and the runaway mark are plain styles |
| Screen-reader labels | `aria-label` and `aria-current` are part of the comparison, so a chip whose label changes is replaced |
| Other code | Nothing outside `hud.ts` touches a chip |

## Scenarios

By hand means the built-in browser on the dev server. During those runs every update was also compared with a bar built from scratch for the same position.

| Scenario | Result |
|---|---|
| One player changes: their chip is swapped in, the other seven stay the same elements | Verified: new browser test on desktop and Pixel 7. It failed before the change, with all eight replaced |
| The bar is right after every update of a whole game | Verified by hand at 375×812: 538 updates, none differed from a fresh bar. My first turn by taps, the rest on autoplay at Instant |
| The current player's highlight moves, and one player has it until the game ends | Verified by hand: checked on each of those updates |
| Knocked out, runaway mark and knockout bonus | Verified by hand: all came up in that game, up to seven players out |
| Reserve | Verified by hand on a set-up position at 1280×800: only that player's chip was replaced |
| Replay | Verified by hand at 375×812: 268 updates, none differed |
| The number of players changes, eight to four and back | Verified by hand on set-up positions |
| Keyboard focus stays on the speed menu through an update | Verified by hand at 1280×800 |
| Phone on its side, where the bar scrolls | Verified by hand at 568×320: the scroll position stays put through an update |
| Desktop | Partly verified: set-up positions and two computer turns at 1280×800, not a whole game by hand |
| Smoother on a slower device | Partly verified: the numbers above, from Playwright's WebKit on a Mac |
| Screen readers | Partly verified: the labels were compared on every update; not tried with VoiceOver |
| A real iPhone or Android phone, and Safari | Not testable here: no device, and the built-in browser is Chromium |

## Gates

- `npm run check`: 270 passed, tsc clean.
- `npm run e2e`: 166 passed, 26 skipped (14 on desktop, 12 on phone, the usual per-project skips), desktop and phone run side by side. An earlier full run had two failures, explained below.
- `npm run perf`: passes. JavaScript 39.2 kB, CSS 7.0 kB, offline cache 351 kB, board painted after 237 ms, 1,265 elements.
- `npm run sim`: not run. Nothing in the engine or AI changed.

### A flaky test, not from this change

The first full run failed twice in `tests/e2e/preview.spec.ts` (Pixel 7 and iPhone 13, eight players): the board was 22 px shorter after Yes than in the preview. The test deals a random map. When someone is knocked out before your first turn, the "+1/turn" line makes the player bar taller and the board shorter.

- The same maps give the same heights with main's `hud.ts` and with this one: seeds 3, 23 and 91 shrink the board from 442.375 to 420.375 px and from 267.375 to 245.375 px, as in the failures. Seed 1, with no early knockout, doesn't.
- 18 of 1,000 simulated eight-player Normal games have such a knockout. Repeating the two tests 50 times passed every time on both versions, so two failures in one run was bad luck.
- The test is unchanged here. Dealing it a fixed map would fix it.

## Screenshots

`playtest/screens/` (gitignored): `chip-redraw-phone-turn.jpg`, `chip-redraw-phone-late.jpg`, `chip-redraw-desktop-bar.png`, `chip-redraw-landscape.jpg`.
