// Gate 4: builds the game as it ships and holds its size, start-up and board against PERF_LIMITS (scripts/perf-stats.ts).
// The browser is headless Chromium on a phone-sized screen with the CPU slowed 4x. Usage: npm run perf
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { chromium, type Browser, type CDPSession, type Page } from '@playwright/test';
import { build } from 'vite';
import type { HexdiceDebug } from '../src/debug';
import type { GameState } from '../src/engine/types';
import { PagesServer } from '../tests/e2e/pages-server';
import { PERF_LIMITS, median, perfFailures, type PerfMeasured } from './perf-stats';

interface Probe {
  /** Milliseconds from navigation to the frame after the board appeared. */
  painted: number | null;
  /** Durations of the tasks that held the page for over 50 ms. */
  tasks: { start: number; duration: number }[];
  /** Times of the frames drawn since `frames` was last emptied. */
  frames: number[];
  tick(): void;
}

declare global {
  interface Window {
    __hexdice?: HexdiceDebug;
    __probe: Probe;
  }
}

const LINK = '?seed=1&players=8&ai=hard&sound=off';
const PHONE = { viewport: { width: 375, height: 812 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true };
const CPU_SLOWDOWN = 4;
const RUNS = 5;

const kB = (bytes: number): string => `${(bytes / 1000).toFixed(1)} kB`;
const longTasks = (n: number): string => `${n} long ${n === 1 ? 'task' : 'tasks'}`;
const ms = (values: number[]): string => `${Math.round(median(values))} ms (${Math.round(Math.min(...values))} to ${Math.round(Math.max(...values))})`;

/** Runs in the page before the game's own script. */
function probe(): void {
  const p: Probe = {
    painted: null,
    tasks: [],
    frames: [],
    tick() {
      p.frames.push(performance.now());
      requestAnimationFrame(p.tick);
    },
  };
  window.__probe = p;
  new PerformanceObserver((list) => list.getEntries().forEach((e) => p.tasks.push({ start: e.startTime, duration: e.duration }))).observe({ type: 'longtask', buffered: true });
  const seen = new MutationObserver(() => {
    if (!document.querySelector('[data-territory]')) return;
    seen.disconnect();
    // The second frame's callback runs once the first frame, the one with the board in it, is done.
    requestAnimationFrame(() => requestAnimationFrame(() => (p.painted = performance.now())));
  });
  seen.observe(document, { childList: true, subtree: true });
  requestAnimationFrame(p.tick);
}

async function open(browser: Browser, url: string, slowdown: number): Promise<{ page: Page; cdp: CDPSession }> {
  const context = await browser.newContext(PHONE);
  const page = await context.newPage();
  await page.addInitScript(probe);
  const cdp = await context.newCDPSession(page);
  await cdp.send('Performance.enable');
  if (slowdown > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: slowdown });
  await page.goto(url);
  await page.waitForFunction(() => window.__probe.painted !== null);
  return { page, cdp };
}

async function metrics(cdp: CDPSession): Promise<Record<string, number>> {
  return Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
}

/** Waits for the game to end, or for `round` to start if that comes first. */
const reached = (page: Page, round = Infinity) =>
  page.waitForFunction((r) => window.__hexdice!.state()!.winner !== null || window.__hexdice!.state()!.round >= r, round, { polling: 20, timeout: 120_000 });

/** Empties the frame record; `since` then reports on what came after. */
const mark = (page: Page) => page.evaluate(() => void (window.__probe.frames.length = 0));
const since = (page: Page) =>
  page.evaluate(() => {
    const { frames, tasks } = window.__probe;
    const from = frames[0] ?? 0;
    let worstFrame = 0;
    for (let i = 1; i < frames.length; i++) worstFrame = Math.max(worstFrame, frames[i]! - frames[i - 1]!);
    return { worstFrame, longTasks: tasks.filter((t) => t.start >= from).length, span: performance.now() - from };
  });

// ---- size ----
const dir = await mkdtemp(join(tmpdir(), 'hexdice-perf-'));
await build({ logLevel: 'warn', build: { outDir: dir, emptyOutDir: true } });
const TEXT = ['.html', '.js', '.css', '.svg', '.webmanifest'];
const sent = async (file: string): Promise<number> => {
  const bytes = await readFile(join(dir, file));
  return TEXT.includes(extname(file)) ? gzipSync(bytes, { level: 9 }).length : bytes.length;
};
const worker = await readFile(join(dir, 'sw.js'), 'utf8');
const cached = JSON.parse(/const FILES = (\[.*?\]);/.exec(worker)![1]!) as string[];
const sizes = new Map<string, number>();
for (const file of cached) sizes.set(file, await sent(file));
const total = (ext: string): number => [...sizes].filter(([file]) => file.startsWith('assets/') && file.endsWith(ext)).reduce((sum, [, n]) => sum + n, 0);
const offlineCache = [...sizes.values()].reduce((a, b) => a + b, 0);

const server = await PagesServer.start(dir);
const browser = await chromium.launch();
let measured: PerfMeasured;
try {
  // ---- start-up: a seeded link opens straight on the board ----
  const painted: number[] = [];
  const loadTasks: number[] = [];
  for (let i = 0; i < RUNS; i++) {
    const { page } = await open(browser, `${server.url}${LINK}&speed=fast`, CPU_SLOWDOWN);
    await page.waitForTimeout(200);
    const p = await page.evaluate(() => ({ painted: window.__probe.painted!, tasks: window.__probe.tasks }));
    painted.push(p.painted);
    loadTasks.push(Math.max(0, ...p.tasks.map((t) => t.duration)));
    await page.context().close();
  }

  // ---- board: elements after a whole game, then what three more games from the title leave behind ----
  const { page: game, cdp } = await open(browser, `${server.url}${LINK}&speed=instant`, 1);
  const playOut = async (): Promise<void> => {
    await game.evaluate(() => window.__hexdice!.autoplay(true));
    await reached(game);
    await game.evaluate(() => window.__hexdice!.autoplay(false));
  };
  await playOut();
  const nodes = await game.evaluate(() => document.querySelectorAll('*').length);
  await cdp.send('HeapProfiler.enable');
  const kept = async (): Promise<{ nodes: number; listeners: number }> => {
    await cdp.send('HeapProfiler.collectGarbage');
    await cdp.send('HeapProfiler.collectGarbage');
    const m = await metrics(cdp);
    return { nodes: m.Nodes!, listeners: m.JSEventListeners! };
  };
  const first = await kept();
  const GAMES = 3;
  for (let i = 0; i < GAMES; i++) {
    await game.getByTestId('overlay-title').click();
    await game.getByTestId('start').click();
    await game.getByTestId('preview-yes').click();
    await playOut();
  }
  const last = await kept();
  await game.context().close();

  // ---- for the log only: one 8 against 8 roll and one round of eight, both at Fast ----
  const { page: roll } = await open(browser, `${server.url}${LINK}&speed=fast`, CPU_SLOWDOWN);
  const pair = await roll.evaluate(() => {
    const s: GameState = structuredClone(window.__hexdice!.state()!);
    const you = s.players.find((p) => p.kind === 'human')!.id;
    const them = s.players.find((p) => p.kind === 'ai')!.id;
    const from = s.territories.find((t) => t.owner === you)!;
    from.dice = 8;
    for (const n of from.neighbours) Object.assign(s.territories[n]!, { owner: them, dice: 8 });
    Object.assign(s, { current: you, spent: [], shaken: [] });
    window.__hexdice!.load(s);
    return [from.id, from.neighbours[0]!] as const;
  });
  await roll.evaluate(() => window.__hexdice!.idle());
  await roll.waitForTimeout(300);
  await mark(roll);
  const rollMs = await roll.evaluate(async ([from, to]) => {
    const t0 = performance.now();
    await window.__hexdice!.attack(from, to);
    return performance.now() - t0;
  }, pair);
  await roll.waitForTimeout(250);
  const rolled = await since(roll);
  await roll.context().close();

  const { page: round, cdp: roundCdp } = await open(browser, `${server.url}${LINK}&speed=fast`, CPU_SLOWDOWN);
  await round.evaluate(() => window.__hexdice!.autoplay(true));
  await reached(round, 2);
  await mark(round);
  const before = await metrics(roundCdp);
  await reached(round, 3);
  const rounded = await since(round);
  const busy = ((await metrics(roundCdp)).TaskDuration! - before.TaskDuration!) / (rounded.span / 1000);
  await round.context().close();

  measured = { jsGzip: total('.js'), cssGzip: total('.css'), offlineCache, boardPaintedMs: median(painted), loadTaskMs: median(loadTasks), nodes };

  console.log(`Size: JavaScript ${kB(measured.jsGzip)} gzipped (≤ ${kB(PERF_LIMITS.maxJsGzip)}), CSS ${kB(measured.cssGzip)} (≤ ${kB(PERF_LIMITS.maxCssGzip)}), offline cache ${kB(offlineCache)} (≤ ${kB(PERF_LIMITS.maxOfflineCache)})`);
  console.log(`Start-up (phone screen, CPU slowed ${CPU_SLOWDOWN}x, ${RUNS} runs): board painted after ${ms(painted)} (≤ ${PERF_LIMITS.maxBoardPaintedMs}), longest task ${ms(loadTasks)} (≤ ${PERF_LIMITS.maxLoadTaskMs})`);
  console.log(`Board: ${nodes} elements on the page after a game (≤ ${PERF_LIMITS.maxNodes})`);
  console.log(`Not limited: each new game from the title keeps ${Math.round((last.nodes - first.nodes) / GAMES)} more nodes and ${Math.round((last.listeners - first.listeners) / GAMES)} more listeners alive`);
  console.log(`Not limited (CPU slowed ${CPU_SLOWDOWN}x): an 8 against 8 roll took ${Math.round(rollMs)} ms, worst frame ${Math.round(rolled.worstFrame)} ms, ${longTasks(rolled.longTasks)}`);
  console.log(`Not limited (CPU slowed ${CPU_SLOWDOWN}x): a round of eight took ${(rounded.span / 1000).toFixed(1)} s, worst frame ${Math.round(rounded.worstFrame)} ms, ${longTasks(rounded.longTasks)}, page busy ${Math.round(busy * 100)}% of the time`);
} finally {
  await browser.close();
  await server.stop();
  await rm(dir, { recursive: true, force: true });
}

const failures = perfFailures(measured);
for (const f of failures) console.error(`Performance gate: ${f}`);
if (failures.length > 0) {
  console.error('PERF FAILED');
  process.exit(1);
}
