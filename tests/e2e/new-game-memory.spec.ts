import { expect, test, type CDPSession, type Page } from '@playwright/test';
import type { HexdiceDebug } from '../../src/debug';

declare global {
  interface Window {
    __hexdice?: HexdiceDebug;
  }
}

/** What the page still holds after a forced collection, on screen or not. */
async function held(cdp: CDPSession): Promise<{ nodes: number; listeners: number }> {
  await cdp.send('HeapProfiler.collectGarbage');
  await cdp.send('HeapProfiler.collectGarbage');
  const { metrics } = await cdp.send('Performance.getMetrics');
  const value = (name: string): number => metrics.find((m) => m.name === name)!.value;
  return { nodes: value('Nodes'), listeners: value('JSEventListeners') };
}

async function autoplayToEnd(page: Page): Promise<void> {
  await page.evaluate(() => window.__hexdice!.autoplay(true));
  await expect(page.getByTestId('overlay')).toBeVisible({ timeout: 90_000 });
  await page.evaluate(() => window.__hexdice!.autoplay(false));
}

/** From a finished game: the title, with its board drawn, which is the same screen every time. */
async function toTitle(page: Page): Promise<void> {
  await page.getByTestId('overlay-title').click();
  await expect(page.getByTestId('title-scene').locator('svg')).toBeVisible();
}

async function playFromTitle(page: Page): Promise<void> {
  await page.getByTestId('start').click();
  await page.getByTestId('preview-yes').click();
  await autoplayToEnd(page);
}

// Tracing snapshots the page, which adds nodes of its own to the count.
test.use({ trace: 'off' });

test('a new game from the title lets go of the screens it left', async ({ page, context }) => {
  test.setTimeout(180_000);
  const cdp = await context.newCDPSession(page);
  await cdp.send('Performance.enable');
  await cdp.send('HeapProfiler.enable');
  await page.goto('/?seed=1&players=8&ai=hard&speed=instant&sound=off');
  await page.waitForFunction(() => !!window.__hexdice?.state());
  await autoplayToEnd(page);

  await toTitle(page);
  const first = await held(cdp);
  for (let game = 0; game < 3; game++) {
    await playFromTitle(page);
    await toTitle(page);
  }
  const last = await held(cdp);

  // A title screen kept alive is about 900 nodes and 15 listeners, a game screen more.
  expect(last.listeners, 'listeners, three games later').toBe(first.listeners);
  expect(Math.abs(last.nodes - first.nodes), `nodes went from ${first.nodes} to ${last.nodes}`).toBeLessThan(100);
});
