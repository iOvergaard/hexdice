/** Nearest-rank percentile of an ascending list; p in 0..1. */
export function percentile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return 0;
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1))]!;
}

export interface LengthStats {
  games: number;
  p50: number;
  p90: number;
  p99: number;
  max: number;
  /** Share of games that ran past 60 rounds. */
  over60Share: number;
}

export function lengthStats(rounds: readonly number[]): LengthStats {
  const sorted = [...rounds].sort((a, b) => a - b);
  return {
    games: sorted.length,
    p50: percentile(sorted, 0.5),
    p90: percentile(sorted, 0.9),
    p99: percentile(sorted, 0.99),
    max: sorted.at(-1) ?? 0,
    over60Share: sorted.length === 0 ? 0 : sorted.filter((r) => r > 60).length / sorted.length,
  };
}

/**
 * Eight-player game-length limits, first set at p90 26, p99 33: about 50% above front-line reinforcement (p90 17, p99 22,
 * none past 60 over 1,000 games; 18-11-2026). Raised on 20-11-2026 (Jacob, issue #7), since the Normal AI ganging up on
 * runaways gives p90 22, p99 31 on the CI seeds and left two rounds of headroom. Random reinforcement (p90 35, p99 54)
 * and the rules that caused endless standoffs (attrition, half-stack, narrow land bridges) still break them.
 */
export const LENGTH_LIMITS = { maxP90: 28, maxP99: 36, maxOver60Share: 0.005 } as const;

/** Why a length distribution fails the limits; empty when it passes. */
export function lengthFailures(stats: LengthStats, limits: { maxP90: number; maxP99: number; maxOver60Share: number } = LENGTH_LIMITS): string[] {
  const failures: string[] = [];
  if (stats.p90 > limits.maxP90) failures.push(`p90 ${stats.p90} rounds > ${limits.maxP90}`);
  if (stats.p99 > limits.maxP99) failures.push(`p99 ${stats.p99} rounds > ${limits.maxP99}`);
  if (stats.over60Share > limits.maxOver60Share) {
    failures.push(`${(stats.over60Share * 100).toFixed(1)}% of games past 60 rounds > ${limits.maxOver60Share * 100}%`);
  }
  return failures;
}

/** The player holding the most territories, from the owner of each territory; null when two or more share the lead. */
export function soleLeader(owners: readonly number[]): number | null {
  const held = new Map<number, number>();
  for (const owner of owners) held.set(owner, (held.get(owner) ?? 0) + 1);
  const most = Math.max(...held.values());
  const top = [...held].filter(([, count]) => count === most);
  return top.length === 1 ? top[0]![0] : null;
}

export interface LeaderStats {
  /** Games with one player in the lead at `LEADER_LIMITS.round`. */
  games: number;
  /** Of those, how many that player won. */
  wins: number;
  winRate: number;
}

export function leaderStats(results: ReadonlyArray<{ leader: number | null; winner: number | null }>): LeaderStats {
  const led = results.filter((r) => r.leader !== null);
  const wins = led.filter((r) => r.leader === r.winner).length;
  return { games: led.length, wins, winRate: led.length === 0 ? 0 : wins / led.length };
}

/**
 * How often an early lead may decide an eight-player game, measured on 25-12-2026. The leader at round 5 wins 42 to 44% on
 * today's rules and at most 48% with each other setting tried, against 65% with the connection bonuses that reward whoever
 * is ahead (`flat` and `smaller`), so the limit sits between the two groups.
 */
export const LEADER_LIMITS = { round: 5, maxWinRate: 0.55 } as const;

/** Why the early leader wins too often; empty when it passes. */
export function leaderFailures(stats: LeaderStats, limits: { round: number; maxWinRate: number } = LEADER_LIMITS): string[] {
  if (stats.winRate <= limits.maxWinRate) return [];
  return [`the leader at round ${limits.round} wins ${(stats.winRate * 100).toFixed(1)}% > ${Math.round(limits.maxWinRate * 100)}%`];
}
