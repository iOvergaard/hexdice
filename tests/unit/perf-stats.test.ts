import { describe, expect, it } from 'vitest';
import { PERF_LIMITS, median, perfFailures, type PerfMeasured } from '../../scripts/perf-stats';

// What the production build measured on 30-11-2026.
const today: PerfMeasured = { jsGzip: 39_024, cssGzip: 7_004, offlineCache: 351_159, boardPaintedMs: 258, loadTaskMs: 192, nodes: 1_263 };

describe('performance limits', () => {
  it('takes the median without caring about order', () => {
    expect(median([270, 253, 258, 255, 262])).toBe(258);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([])).toBe(0);
  });

  it("passes today's build", () => {
    expect(perfFailures(today)).toEqual([]);
  });

  it('passes a build that is exactly on every limit', () => {
    const onTheLine: PerfMeasured = {
      jsGzip: PERF_LIMITS.maxJsGzip,
      cssGzip: PERF_LIMITS.maxCssGzip,
      offlineCache: PERF_LIMITS.maxOfflineCache,
      boardPaintedMs: PERF_LIMITS.maxBoardPaintedMs,
      loadTaskMs: PERF_LIMITS.maxLoadTaskMs,
      nodes: PERF_LIMITS.maxNodes,
    };
    expect(perfFailures(onTheLine)).toEqual([]);
  });

  it('fails a dependency that doubles the script', () => {
    expect(perfFailures({ ...today, jsGzip: 78_000 })).toEqual(['JavaScript 78.0 kB gzipped > 50.0 kB']);
  });

  it('fails a big picture in the offline cache', () => {
    expect(perfFailures({ ...today, offlineCache: 900_000 }).join(' ')).toContain('offline cache 900.0 kB');
  });

  it('fails a slow start on a slow phone', () => {
    const failures = perfFailures({ ...today, boardPaintedMs: 2_400, loadTaskMs: 1_900 });
    expect(failures).toEqual(['board painted after 2400 ms > 1500 ms', 'longest task while loading 1900 ms > 800 ms']);
  });

  it('fails a board that got much heavier', () => {
    expect(perfFailures({ ...today, nodes: 4_000 })).toEqual(['4000 elements on the page after a game > 1600']);
  });

  it('names every limit that is broken', () => {
    const all = perfFailures({ jsGzip: 1e6, cssGzip: 1e6, offlineCache: 1e7, boardPaintedMs: 1e4, loadTaskMs: 1e4, nodes: 1e5 });
    expect(all).toHaveLength(6);
  });
});
