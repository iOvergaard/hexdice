import { describe, expect, it } from 'vitest';
import { LEADER_LIMITS, LENGTH_LIMITS, leaderFailures, leaderStats, lengthFailures, lengthStats, percentile, soleLeader } from '../../scripts/stats';

describe('game-length stats', () => {
  it('takes nearest-rank percentiles', () => {
    const sorted = Array.from({ length: 100 }, (_, i) => i + 1);
    expect(percentile(sorted, 0.5)).toBe(50);
    expect(percentile(sorted, 0.9)).toBe(90);
    expect(percentile(sorted, 0.99)).toBe(99);
    expect(percentile([7], 0.99)).toBe(7);
  });

  it('summarises rounds without caring about order', () => {
    const stats = lengthStats([30, 10, 20, 70, 40]);
    expect(stats).toEqual({ games: 5, p50: 30, p90: 70, p99: 70, max: 70, over60Share: 0.2 });
  });

  it('passes a healthy distribution', () => {
    const rounds = Array.from({ length: 1000 }, (_, i) => 8 + (i % 16));
    expect(lengthFailures(lengthStats(rounds))).toEqual([]);
  });

  it('fails a long tail of endless standoffs', () => {
    // Like the attrition rule on continent maps: most games are fine, a few never end.
    const rounds = Array.from({ length: 1000 }, (_, i) => (i < 30 ? 1001 : 8 + (i % 16)));
    const failures = lengthFailures(lengthStats(rounds));
    expect(failures.join(' ')).toContain('p99');
    expect(failures.join(' ')).toContain('past 60');
  });

  it('fails a slow middle even without a tail', () => {
    const rounds = Array.from({ length: 1000 }, () => LENGTH_LIMITS.maxP90 + 5);
    expect(lengthFailures(lengthStats(rounds)).join(' ')).toContain('p90');
  });
});

describe('early-leader stats', () => {
  it('finds the player with the most territories', () => {
    expect(soleLeader([0, 1, 1, 2, 1, 0])).toBe(1);
  });

  it('finds no leader when the most territories are shared', () => {
    expect(soleLeader([0, 1, 1, 0, 2])).toBeNull();
  });

  it('counts how often the leader goes on to win, leaving out games without one', () => {
    const stats = leaderStats([
      { leader: 2, winner: 2 },
      { leader: 2, winner: 0 },
      { leader: 0, winner: 0 },
      { leader: 1, winner: 3 },
      { leader: null, winner: 1 },
    ]);
    expect(stats).toEqual({ games: 4, wins: 2, winRate: 0.5 });
  });

  it('passes when most early leaders are caught', () => {
    expect(leaderFailures({ games: 859, wins: 365, winRate: 365 / 859 })).toEqual([]);
  });

  it('fails when an early lead usually decides the game', () => {
    // Like the plain connection bonus, which rewards whoever is already ahead.
    const failures = leaderFailures({ games: 917, wins: 601, winRate: 601 / 917 });
    expect(failures).toEqual([`the leader at round ${LEADER_LIMITS.round} wins 65.5% > 55%`]);
  });
});
