import { expect, type Page } from '@playwright/test';

/**
 * The menu room with its sill globes: no surfaces z-fight from any camera position, and the
 * camera's near plane (kept far for depth precision) cuts nothing open.
 */
export async function expectRoomWithoutZFighting(page: Page): Promise<void> {
  await page.goto('./?seed=12345&debug=1');
  await page.waitForFunction(() => window.__game?.roomReady === true);
  expect(await page.evaluate(() => window.__game?.zFighting())).toEqual([]);
  expect(await page.evaluate(() => window.__game?.roomNearCuts())).toEqual([]);
}

/** A globe as it is played: models on the terrain, code-built geometry, rule decals. */
export async function expectGlobeWithoutZFighting(page: Page, globe: number): Promise<void> {
  await page.goto(`./?seed=12345&debug=1&globe=${globe}`);
  await page.waitForFunction(() => window.__game?.roomReady === true);
  await page.getByRole('button', { name: 'Žaisti' }).click();
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  expect(await page.evaluate(() => window.__game?.zFighting())).toEqual([]);
}
