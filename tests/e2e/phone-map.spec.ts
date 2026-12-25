import { expect, test, type Page } from '@playwright/test';
import type { HexdiceDebug } from '../../src/debug';
import type { GameState } from '../../src/engine/types';

declare global {
  interface Window {
    __hexdice?: HexdiceDebug;
  }
}

const IPHONE = { width: 390, height: 664 };

async function start(page: Page, size: { width: number; height: number }, players = 8, seed = 202): Promise<void> {
  await page.setViewportSize(size);
  // A saved game would stop the link at the title.
  if (page.url().startsWith('http')) await page.evaluate(() => localStorage.clear());
  await page.goto(`/?seed=${seed}&players=${players}&speed=instant&sound=off`);
  await page.waitForFunction(() => !!window.__hexdice?.state());
  await page.evaluate(() => window.__hexdice!.idle());
}

const stripOpacity = (page: Page) => page.getByTestId('roll').evaluate((e) => Number(getComputedStyle(e).opacity));
const boardHeight = (page: Page) => page.locator('.board-wrap').evaluate((e) => e.getBoundingClientRect().height);

test('on an upright phone the map gets the space above it on your turn, with no message to read', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', 'phone layout');
  await start(page, IPHONE);
  await expect(page.getByTestId('end-turn')).toBeEnabled();
  await expect.poll(() => stripOpacity(page)).toBe(0);
  await expect(page.getByText('tap one of your territories')).toHaveCount(0);
  // Two thirds of an iPhone 13's screen; the map had 267 px.
  expect(await boardHeight(page)).toBeGreaterThanOrEqual(425);
  const top = await page.locator('.board-wrap').evaluate((e) => e.getBoundingClientRect().top);
  expect(top).toBeLessThanOrEqual(12);
  await page.screenshot({ path: 'playtest/screens/phone-map-your-turn.png' });
});

/** Your turn, with a sure attack between two territories at one end of the map. Returns the pair. */
async function fightAt(page: Page, end: 'top' | 'bottom', last = false): Promise<{ from: number; to: number }> {
  return page.evaluate(({ end, last }) => {
    const s: GameState = structuredClone(window.__hexdice!.state()!);
    const y = (id: number) => document.querySelector(`[data-token-for="${id}"]`)!.getBoundingClientRect().top;
    const byHeight = s.territories.map((_, id) => id).sort((a, b) => (end === 'top' ? y(a) - y(b) : y(b) - y(a)));
    const from = byHeight[0]!;
    const to = [...s.territories[from]!.neighbours].sort((a, b) => byHeight.indexOf(a) - byHeight.indexOf(b))[0]!;
    const human = s.players.find((p) => p.kind === 'human')!.id;
    s.territories[from]!.owner = human;
    s.territories[from]!.dice = 8;
    if (s.territories[to]!.owner === human) s.territories[to]!.owner = s.players.find((p) => p.kind === 'ai')!.id;
    s.territories[to]!.dice = 1;
    if (last) {
      const loser = s.territories[to]!.owner;
      const heir = s.players.find((p) => p.kind === 'ai' && p.id !== loser)!.id;
      s.territories.forEach((t, id) => {
        if (id !== to && t.owner === loser) t.owner = heir;
      });
    }
    s.current = human;
    window.__hexdice!.load(s);
    return { from, to };
  }, { end, last });
}

for (const end of ['top', 'bottom'] as const) {
  test(`a roll floats over the map, clear of a fight at the ${end}, and leaves by itself`, async ({ page }, info) => {
    test.skip(info.project.name !== 'phone', 'phone layout');
    await start(page, IPHONE);
    const { from, to } = await fightAt(page, end);
    const before = await boardHeight(page);
    await page.getByTestId('speed').selectOption('normal');
    await page.evaluate(({ from, to }) => void window.__hexdice!.attack(from, to), { from, to });
    await expect(page.locator('.roll.is-rolling')).toBeVisible();
    await expect.poll(() => stripOpacity(page)).toBe(1);
    const covered = await page.evaluate(
      (ids) => {
        const strip = document.querySelector('.roll')!.getBoundingClientRect();
        return ids.filter((id) => {
          const t = document.querySelector(`[data-token-for="${id}"]`)!.getBoundingClientRect();
          return t.left < strip.right && strip.left < t.right && t.top < strip.bottom && strip.top < t.bottom;
        });
      },
      [from, to],
    );
    expect(covered).toEqual([]);
    const strip = (await page.getByTestId('roll').boundingBox())!;
    const board = (await page.locator('.board-wrap').boundingBox())!;
    expect(strip.y).toBeGreaterThanOrEqual(board.y);
    expect(strip.y + strip.height).toBeLessThanOrEqual(board.y + board.height);
    expect(await boardHeight(page)).toBe(before);
    await page.screenshot({ path: `playtest/screens/phone-map-roll-${end}.png` });
    // The result stays long enough to read, then the map is yours again without a tap.
    await expect(page.locator('.roll.is-settled')).toBeVisible();
    expect(await stripOpacity(page)).toBe(1);
    await expect.poll(() => stripOpacity(page), { timeout: 4000 }).toBe(0);
    expect(await page.evaluate(() => window.__hexdice!.state()!.players[window.__hexdice!.state()!.current]!.kind)).toBe('human');
  });
}

test('a knockout banner has the map to itself: the roll makes way for it', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', 'phone layout');
  await start(page, IPHONE);
  const { from, to } = await fightAt(page, 'top', true);
  await page.getByTestId('speed').selectOption('normal');
  await page.evaluate(({ from, to }) => void window.__hexdice!.attack(from, to), { from, to });
  await expect(page.locator('.elimination')).toBeVisible();
  await expect.poll(() => stripOpacity(page), { timeout: 600, intervals: [50] }).toBe(0);
  await expect(page.locator('.elimination')).toBeVisible();
  await page.screenshot({ path: 'playtest/screens/phone-map-knockout.png' });
});

test('with reduced motion the roll still leaves the map', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', 'phone layout');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await start(page, IPHONE);
  const { from, to } = await fightAt(page, 'top');
  await page.getByTestId('speed').selectOption('normal');
  await page.evaluate(({ from, to }) => void window.__hexdice!.attack(from, to), { from, to });
  await expect(page.locator('.roll.is-settled')).toBeVisible();
  await expect.poll(() => stripOpacity(page), { timeout: 4000 }).toBe(0);
});

test('a tap goes through the floating roll to the map under it', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', 'phone layout');
  await start(page, IPHONE);
  expect(await page.getByTestId('roll').evaluate((e) => {
    const r = e.getBoundingClientRect();
    return !!document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('.board-wrap');
  })).toBe(true);
});

/**
 * Late in a game, everyone still in: the first computer player holds all but one territory per other player, 8 dice on
 * each. With `extras`, it has a reserve and a knockout bonus and is a runaway, and you have a bonus.
 */
async function lateGame(page: Page, extras: boolean): Promise<void> {
  await page.evaluate((extras) => {
    const s: GameState = structuredClone(window.__hexdice!.state()!);
    const human = s.players.find((p) => p.kind === 'human')!.id;
    const big = s.players.find((p) => p.kind === 'ai')!.id;
    const others = s.players.filter((p) => p.id !== big).map((p) => p.id);
    s.territories.forEach((t, i) => {
      t.owner = i < others.length ? others[i]! : big;
      t.dice = i < others.length ? 3 : 8;
    });
    s.players.forEach((p) => {
      p.alive = true;
      p.reserve = extras ? 12 : 0;
      p.knockouts = !extras ? 0 : p.id === big ? 2 : 1;
    });
    s.current = human;
    s.winner = null;
    window.__hexdice!.load(s);
  }, extras);
  await page.evaluate(() => window.__hexdice!.idle());
}

/** Every pair of texts and marks in the player bar that touch, and every one that runs past its chip's sides. */
async function clashes(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const range = document.createRange();
    const parts = [...document.querySelectorAll<HTMLElement>('.chip')].flatMap((chip) => {
      const box = chip.getBoundingClientRect();
      return [...chip.querySelectorAll<HTMLElement>('.chip-badge, .chip-runaway, .chip-name, .chip-group, .chip-dice, .chip-held, .chip-reserve, .chip-bonus')]
        .filter((e) => getComputedStyle(e).display !== 'none')
        .map((e) => {
          // As wide as its text, which can run out of a box that fits, and as tall as its line.
          range.selectNodeContents(e);
          const line = e.getBoundingClientRect();
          // The emblem's own box: the runaway mark inside it hangs over the corner on purpose.
          const text = /badge/.test(e.className) ? line : range.getBoundingClientRect();
          const left = Math.min(line.left, text.left);
          const r = new DOMRect(left, line.top, Math.max(line.right, text.right) - left, line.height);
          return { name: `${chip.dataset.testid} ${e.className}`, cls: e.className, r, out: r.right > box.right + 0.5 || (r.left < box.left - 0.5 && !/runaway/.test(e.className)) };
        });
    });
    const found = parts.filter((p) => p.out).map((p) => `${p.name} runs out of its chip`);
    parts.forEach((a, i) =>
      parts.slice(i + 1).forEach((b) => {
        // The runaway mark sits on the emblem's corner.
        if (/badge|runaway/.test(a.cls) && /badge|runaway/.test(b.cls)) return;
        const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
        const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
        if (w > 0.5 && h > 0.5) found.push(`${a.name} touches ${b.name}`);
      }),
    );
    return found;
  });
}

test('on an upright phone the player bar is slim, keeps every number, and a bonus or a reserve costs the map nothing', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', 'phone layout');
  for (const width of [320, 360, 375, 390, 430]) {
    await start(page, { width, height: 740 });
    await lateGame(page, false);
    const plain = await boardHeight(page);
    expect.soft(await clashes(page), `${width} px`).toEqual([]);
    await lateGame(page, true);
    expect.soft(await clashes(page), `${width} px, with bonuses and reserves`).toEqual([]);
    expect.soft(await boardHeight(page), `${width} px`).toBe(plain);
    const chips = await page.locator('.chips').evaluate((e) => e.getBoundingClientRect().height);
    expect.soft(chips, `${width} px`).toBeLessThanOrEqual(96);
    for (const part of ['.chip-group', '.chip-dice', '.chip-held']) await expect.soft(page.locator(`.chip ${part}`), `${width} px`).toHaveCount(8);
    await page.locator('.hud').screenshot({ path: `playtest/screens/phone-map-bar-${width}.png` });
  }
});
