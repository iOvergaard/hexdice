/** Median of a list in any order; 0 for an empty one. */
export function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length === 0) return 0;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** What `scripts/perf.ts` measures on the production build and holds against the limits. */
export interface PerfMeasured {
  /** Bytes, gzipped. */
  jsGzip: number;
  cssGzip: number;
  /** Bytes the service worker downloads to play offline: text gzipped, pictures as they are. */
  offlineCache: number;
  /** Opening a seeded link on a phone screen with the CPU slowed 4x: navigation to the board on screen. Median of the runs. */
  boardPaintedMs: number;
  /** Same runs: the longest stretch the page could not respond. */
  loadTaskMs: number;
  /** Elements on the page after a whole eight-player game, the ending included. */
  nodes: number;
}

/**
 * Set on 01-12-2026 (Jacob picked the size, start-up and board budgets over frame-time limits, which jitter on a shared
 * machine). The day before, the build measured 39.0 kB of JavaScript and 7.0 kB of CSS gzipped, 351 kB for the offline cache, the
 * board on screen after 258 ms (253 to 270 over seven runs) with a longest task of 192 ms, and 1,263 elements. On
 * GitHub's runners the medians of five runs were 303 to 437 ms and 205 to 298 ms (01-12-2026).
 * The sizes leave room for about a quarter more game; the times are multiples, since CI machines are slower and uneven,
 * so they catch a start-up that got several times slower, not one that drifted by a tenth.
 */
export const PERF_LIMITS = {
  maxJsGzip: 50_000,
  maxCssGzip: 10_000,
  maxOfflineCache: 450_000,
  maxBoardPaintedMs: 1500,
  maxLoadTaskMs: 800,
  maxNodes: 1600,
} as const;

const kB = (bytes: number): string => `${(bytes / 1000).toFixed(1)} kB`;

/** Why a build fails the limits; empty when it passes. */
export function perfFailures(m: PerfMeasured, limits: Record<keyof typeof PERF_LIMITS, number> = PERF_LIMITS): string[] {
  const failures: string[] = [];
  if (m.jsGzip > limits.maxJsGzip) failures.push(`JavaScript ${kB(m.jsGzip)} gzipped > ${kB(limits.maxJsGzip)}`);
  if (m.cssGzip > limits.maxCssGzip) failures.push(`CSS ${kB(m.cssGzip)} gzipped > ${kB(limits.maxCssGzip)}`);
  if (m.offlineCache > limits.maxOfflineCache) failures.push(`offline cache ${kB(m.offlineCache)} > ${kB(limits.maxOfflineCache)}`);
  if (m.boardPaintedMs > limits.maxBoardPaintedMs) failures.push(`board painted after ${Math.round(m.boardPaintedMs)} ms > ${limits.maxBoardPaintedMs} ms`);
  if (m.loadTaskMs > limits.maxLoadTaskMs) failures.push(`longest task while loading ${Math.round(m.loadTaskMs)} ms > ${limits.maxLoadTaskMs} ms`);
  if (m.nodes > limits.maxNodes) failures.push(`${m.nodes} elements on the page after a game > ${limits.maxNodes}`);
  return failures;
}
