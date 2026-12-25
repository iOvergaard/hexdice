# Fairness gate: how often the early leader wins (25-12-2026)

The simulation (gate 2) failed on crashes, on Hard or Normal not beating Easy often enough, and on long games. It never looked at whether an early lead decides the game. The plain connection bonus shows the gap: it was passed over on 18-11-2026 for the catch-up version because it mostly helps whoever is ahead, but the gate passes it, with shorter games than today's. Jacob asked for a gate that catches it.

## The check

In the eight-player games the simulation already plays (all Hard), it notes who is alone in the lead on territories when round 5 starts, and counts how often that player wins. Games with a shared lead at round 5, about one in seven, are left out. Over 55% fails the run (`LEADER_LIMITS` in `scripts/stats.ts`). It plays no extra games.

## Numbers behind the limit

1,000 eight-player all-Hard games per row, on the CI seeds, one setting changed at a time.

| Rules | Round 5 leader wins |
|---|---|
| Today | **42.5%** |
| Today, two sets of fresh seeds | 43.9% and 44.3% |
| Weighted reinforcement | 40.7% |
| Random reinforcement | 40.0% (fails on game length) |
| Overflow to the reserve | 42.1% |
| Shaken off | 42.3% |
| No last stand | 43.1% |
| Classic loss rule | 43.8% |
| Knockout bonus +3 instead of +1 | 46.4% |
| Connection bonus off | 47.6% |
| AIs that don't gang up on a runaway | 52.4%, fresh seeds 48.8% |
| Connection bonus `smaller` | **65.3%** |
| Connection bonus `flat` | **65.5%** |

- **Why round 5.** At the halfway round the same comparison is 54.9% against 66.7%, half the gap, and random reinforcement scores 65.8% there although it fails for another reason.
- **Why 55%.** It sits between the two groups: 12.5 points above today, 10 below the two that were passed over. The standard error is about 1.7 points on CI's 2,000 games and about 3.4 on a local run of 500.
- **What it doesn't catch.** AIs that stop ganging up on a runaway still pass. A 50% limit would catch them on the CI seeds (52.4%) but not on the fresh ones (48.8%), so it would be luck.

## Seats: measured, not gated

Wins per seat are printed and not limited. The CI seeds give 95 to 168 wins of 1,000, but that is mostly those seeds: over 8,000 fresh eight-player games the seats win 11.4% to 13.5% (fair share 12.5%). Telling a real drift from noise takes about 4,000 games per table size, too long for every pull request.

The widest seat is the third in four-player games: 27.7% on Hard and 28.2% on Normal, against 25%, over 4,000 games each on the same seeds. That is 2.7 and 3.2 points off, at or just past the 2 to 3 points the plan aims for. Nothing was changed.

## Scenarios

| Scenario | Result |
|---|---|
| Today's rules pass at CI size | Verified: `npm run sim -- --games 2000`, 365 of 859 (42.5%), exit 0 |
| The plain connection bonus fails | Verified: `--connection flat`, 65.5% with 2,000 games and 68.3% with 500, exit 1, `Fairness gate: the leader at round 5 wins 65.5% > 55%` |
| `--connection smaller` fails | Verified with 500 games: 64.1%, exit 1 |
| Random reinforcement still fails on game length only | Verified with 500 games: p90 46, p99 87, leader 43.8% |
| No last stand still passes | Verified with 500 games: 45.0%, exit 0 |
| Every other number in the simulation is unchanged | Verified: `sim-latest.json` differs from the last record only in the date, the duration and the new `earlyLeader` block |
| Shared leads and games without a leader are left out | Verified: unit tests in `tests/unit/stats.test.ts` |
| A run too small to judge | Partly verified: with 20 games the leader check passes on 7 games, and the run fails on the Normal win rate, as it does on main. Use 500 or more |
| Tables of other sizes | Not covered: the gate only sees eight-player games |
| Games with a person in them | Not testable here: computer players only |
