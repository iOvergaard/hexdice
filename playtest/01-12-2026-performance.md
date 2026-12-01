# Performance gate (01-12-2026)

`npm run perf` is gate 4. It builds the game as it ships, measures it in headless Chromium on a 375×812 screen with the CPU slowed 4x, and fails when the build is over a limit (`PERF_LIMITS` in `scripts/perf-stats.ts`). CI runs it on every pull request as the Performance job, and a deploy needs it.

Jacob picked this on 01-12-2026 from three options: a size budget only; size plus start-up and board budgets (this one); or those plus frame-time limits on a roll and a round. The frame-time numbers are printed in the job log and not limited: the measurements below show why.

## Limits

| What | Limit | Measured 30-11-2026 | Room |
|---|---|---|---|
| JavaScript, gzipped | 50.0 kB | 39.0 kB (112.5 kB raw) | 28% |
| CSS, gzipped | 10.0 kB | 7.0 kB (27.1 kB raw) | 43% |
| Offline cache (text gzipped, pictures as they are) | 450 kB | 351 kB, 299 kB of it three icons | 28% |
| Seeded link to the board on screen, CPU slowed 4x, median of 5 | 1,500 ms | 258 ms (253 to 270) | 5.8x |
| Longest task while loading, same runs | 800 ms | 192 ms (187 to 201) | 4.2x |
| Elements on the page after an eight-player game | 1,600 | 1,263 | 27% |

The time limits are multiples on purpose. GitHub's runners are slower than the laptop these were measured on and vary from run to run, so the gate catches a start-up that got several times slower, not one that drifted.

## Before numbers

Production build of `e97d815`, headless Chromium 159, Apple M1 Pro, 30-11-2026. The laptop was busy with other sessions (load average 7 to 10). Median (lowest to highest). The scripts were throwaway ones outside the repo.

### Navigation to painted, ms (7 runs, local server)

| | 1x | 4x | 6x |
|---|---|---|---|
| Phone 375×812, seeded board | 62 (59–66) | 258 (253–270) | 379 (374–400) |
| Phone, title screen | 87 (85–88) | 282 (278–284) | 411 (395–430) |
| Desktop 1280×800, seeded board | 58 (57–62) | 246 (228–257) | 344 (340–349) |
| Desktop, title screen | 84 (83–85) | 278 (267–297) | 404 (391–416) |
| Phone board, longest task | 0 | 192 (187–201) | 283 (275–301) |
| Phone board, second visit (service worker warm) | 69 (60–70) | 209 (207–223) | 323 (314–332) |
| Phone board, emulated slow 4G, 5 runs | 617 (612–661) | 816 (807–830) | not run |

### One eight-player Hard round at Fast (5 runs; round 2 of seed 1: 37 actions, 29 attacks)

| | 1x | 4x | 6x |
|---|---|---|---|
| Phone, round length | 9.17 s | 9.54 s | 9.90 s |
| Phone, frame time p95, ms | 17.5 | 20.1 | 25.5 |
| Phone, worst frame, ms | 34 (19–34) | 29 (28–31) | 39 (33–46) |
| Phone, page busy | 8% | 32% | 49% |
| Desktop, worst frame, ms | 39 (26–96) | 31 (29–48) | 47 (45–53) |
| Desktop, frames over 33 ms, of about 540 | 16 (0–21) | 0 (0–3) | 12 (11–17) |
| Tasks over 50 ms, both sizes | 0 | 0 | 0 |

The unthrottled desktop runs are the noisiest row: a 96 ms frame and up to 21 slow frames while the page was idle 92% of the time and no task was long. That is the machine's frame scheduling, not the game, and it is why frame times are printed and not limited.

### One 8 against 8 roll at Fast, 400 ms nominal (7 runs)

| | 1x | 4x | 6x |
|---|---|---|---|
| Phone, settled after, ms | 443 (439–450) | 469 (464–477) | 512 (506–532) |
| Phone, worst frame, ms | 32 (28–35) | 39 (36–44) | 51 (44–65) |
| Desktop, settled after, ms | 425 (420–445) | 478 (468–493) | 512 (505–524) |
| Desktop, worst frame, ms | 27 (23–62) | 50 (41–57) | 69 (61–79) |
| Tasks over 50 ms | 0 | 0 | 0–1 (up to 61 ms) |

The tap handler itself runs for 1 to 2 ms unthrottled.

### Memory (5 runs per screen size, identical on both)

| | Heap | DOM nodes | Listeners |
|---|---|---|---|
| Same game replayed in place, after game 1 → game 6 | 2.6 → 2.9 MB, flat from game 5 | 1,453 → 1,453 | 29 → 29 |
| New game through Title, Start, Yes, after game 1 → game 6 | 3.9 → 4.9 MB | 2,370 → 6,900 | 61 → 136 |

Playing does not leak. Starting a new game from the title keeps the previous screen alive: about 900 nodes, 15 listeners and 0.2 MB per game. The `ResizeObserver` in `src/ui/board-view.ts` was tested as the cause and ruled out. A separate session is on it; until its fix is merged the gate prints the growth and does not limit it.

## Scenarios

| Scenario | Result | How |
|---|---|---|
| Today's build passes | Verified | `npm run perf` twice locally: board after 251 and 261 ms; 39.0 kB, 7.0 kB, 351.2 kB; 1,265 elements. Exit 0. |
| A limit that is broken fails the run | Verified | A 131 kB picture copied into `public/` for one run: `Performance gate: offline cache 482.6 kB > 450.0 kB`, `PERF FAILED`, exit 1. The other five limits: unit tests in `tests/unit/perf-stats.test.ts`. |
| The run leaves `dist/` alone | Verified | It builds into a temporary folder and removes it. |
| A real phone | Not testable here | Throttled Chromium on a laptop measures script, style and layout work. It does not measure a phone's graphics chip, heat or low memory. |
| Safari and Firefox | Not testable here | The gate and the browser tests run Chromium only. |
| A real network | Partly verified | One emulated slow 4G pass (table above): the network was about two thirds of the 816 ms. The emulation delays each request; it makes no real connections. The gate itself runs on a local server. |
| Sound | Not testable here | All runs had sound off. |
| Slow animation is caught | Not covered | By choice: the roll and round numbers are printed, not limited. |

## Gates

- `npm run check`: 265 passed.
- `npm run perf`: passed, 38 s locally.
- `npm run e2e` and `npm run sim` were not run locally: nothing in `src/` changed. CI runs both on the pull request.

## On CI

The Performance job ran five times on the pull request (run 46603533787, 01-12-2026), each on a fresh GitHub runner. Each line is the median of that run's five loads, with its lowest and highest.

| Run | Board painted, ms | Longest task while loading, ms | Roll: time, worst frame | Round: time, worst frame, page busy | Job |
|---|---|---|---|---|---|
| 1 | 392 (350–417) | 264 (239–286) | 502 ms, 68 ms | 9.5 s, 42 ms, 38% | 83 s |
| 2 | 375 (367–395) | 241 (238–265) | 475 ms, 50 ms | 9.7 s, 42 ms, 45% | 72 s |
| 3 | 303 (290–325) | 205 (201–216) | 465 ms, 42 ms | 9.3 s, 37 ms, 33% | 89 s |
| 4 | 355 (329–368) | 237 (224–255) | 465 ms, 47 ms | 9.5 s, 46 ms, 39% | 73 s |
| 5 | 437 (427–462) | 298 (288–309) | 495 ms, 65 ms | 9.7 s, 46 ms, 45% | 76 s |

- The runners are 1.2 to 1.7 times slower than the laptop, and they differ from each other by more than the five loads inside one run do (303 to 437 ms between runs, at most 67 ms within one).
- The limits stay as proposed. The slowest run has 3.4x of room to the 1,500 ms limit and 2.7x to the 800 ms one.
- Sizes and the element count were the same in every run (39.0 kB, 7.0 kB, 351.2 kB, 1,265), as they should be.
- Every run kept about 900 nodes and 20 listeners per new game from the title: the leak is the same on Linux.
- The roll had one long task in one run of five, and its worst frame ranged from 42 to 68 ms. A 100 ms frame limit would have passed all five, with about 1.5x of room in two of them.
- The job takes 72 to 89 s, about 42 s of it the measurement. The phone browser tests take about 3 min 30 s, so the pull request does not wait longer than before.

| Scenario | Result | How |
|---|---|---|
| The limits hold on GitHub's runners | Verified | Five runs, all passed, table above |
| The limits hold on a slow or noisy runner | Partly verified | Five runs is a small sample; the room is 2.7x at the tightest |
