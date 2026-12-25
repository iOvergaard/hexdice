# More map on an upright phone (25-12-2026)

Jacob: the players' area is too big on mobile, the map gets about half the screen, and "Your turn: tap one of your territories with 2+ dice" isn't needed above it. He picked layout A of the mock-ups:

- The roll strip gives its place to the map. It floats over the map while there's a roll, new dice or news, at the end away from the fight, and a roll leaves by itself 1.6 seconds after its result.
- The player chips are half as tall with every number kept, and all one height: a knockout bonus or a reserve no longer makes the bar taller and the map smaller.
- The how-to line is gone everywhere. A phone on its side, a tablet and a desktop keep their strip, which reads "Your turn". How to play already says how to attack.

## The map, before and after

Chromium at each phone's size in Safari or Chrome, 8 players, the live site against this branch, the same 8 seeds each. "Larger" is the scale of the map each way.

| Phone | Map's share of the height | Map larger, mean (range) | Maps standing upright |
|---|---|---|---|
| iPhone 17, 402×714 | 44% to 67% | 1.27x (1.19 to 1.29) | 0 to 8 of 8 |
| iPhone 13, 390×664 | 40% to 64% | 1.21x (1.19 to 1.34) | 0 to 8 of 8 |
| 375×812 | 51% to 71% | 1.23x (1.00 to 1.38) | 8 to 8 of 8 |
| Pixel 7, 412×839 | 53% to 72% | 1.26x (1.02 to 1.36) | 8 to 8 of 8 |
| 4-inch, 320×568 | 42% to 49% | 1.00x (1.00 to 1.01) | 0 to 0 of 8 |

A map that is wide for its height gains least: the width of the screen limits it. A 4-inch phone gets no larger map, but the page no longer scrolls to End turn.

## Scenarios

| Scenario | Result | How |
|---|---|---|
| Your turn: nothing over the map, End turn on screen, no scroll | Verified | e2e `on an upright phone the map gets the space above it…` and `phone-fit.spec.ts`; iOS Safari. ![your turn](screens/phone-map-your-turn.png) |
| A roll shows at the end away from the fight, covers neither territory, and leaves by itself | Verified | e2e, a fight at the top and one at the bottom; iOS Safari, computer turns and my own attack. ![roll](screens/phone-map-roll-top.png) |
| The strip never covers a fight | Partly verified | It moves only for a fight in the outer 35% of the map at its own end. A fight between one territory at each end of the map would leave one under it; none seen. |
| Taps go through the strip | Verified | e2e `a tap goes through the floating roll…` |
| New dice at the end of a turn (pile, and the one-line message at Fast) | Verified | Chromium at 402×714, looked at |
| Last stand message | Not testable by eye here | Same message path as the one above; `last-stand.spec.ts` passes on phone |
| Knockout: the banner has the map to itself | Verified | e2e `a knockout banner has the map to itself…`. ![knockout](screens/phone-map-knockout.png) |
| Every number fits: income 20, 184 dice, a reserve, a bonus, a runaway, You | Verified | e2e at 320, 360, 375, 390 and 430 px: no text touches another or leaves its chip, and the map keeps its height. ![bar](screens/phone-map-bar-390.png) |
| The tags stay apart in a wider font | Partly verified | CI's Linux font made You touch +1/turn at 360 px, so both are smaller below 400 px. With Verdana, the widest font tried, they now clear each other from 360 to 430 px by 4 px or more; at 320 px they still overlap by 4 px. In the system font they clear by 6 px there. |
| The map keeps its size from the preview into the game, and during a roll | Verified | e2e `preview.spec.ts`, `phone-map.spec.ts` |
| 2, 5 and 8 players; the game-over card | Verified | Chromium, looked at |
| Reduced motion | Verified | e2e `with reduced motion the roll still leaves the map` |
| Phone on its side | Verified | `landscape.spec.ts`; iOS Safari. Its layout is unchanged. With Safari's tab bar showing, the player chips are cut off there, on the live site too. |
| Tablet and desktop | Verified | Chromium at 768×1024 and 1280×800: only the message changed |
| iOS Safari | Verified | iPhone 17 simulator, production build: a round watched, an attack, End turn, on its side and back |
| A real phone, Android Chrome | Not testable here | No device. Chromium at a Pixel 7's size stands in for it. |
| Screen reader | Not testable here | The strip stays in the page while unseen, so "Your turn" should still be read out; no screen reader was run. |

## Gates

- `npm run check`: 270 passed.
- `npm run e2e`: desktop 82 passed, 21 skipped; phone 91 passed, 12 skipped. After that the How to play wording and one condition for 320 px phones changed; the phone layout specs ran again (15 passed), and CI runs the rest.
- `npm run perf`: JavaScript 39.3 kB, CSS 7.4 kB, offline cache 351.8 kB, board painted after 238 ms, longest task 179 ms, 1,265 elements. All within the limits.
