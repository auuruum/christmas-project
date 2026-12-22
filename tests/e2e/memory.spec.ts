import { expect, test, type Page } from '@playwright/test';
import { openMemory } from './memory';

const state = (page: Page) => page.evaluate(() => window.__game?.state);
const seek = (page: Page, time: number) =>
  page.evaluate((t) => {
    window.__game?.seekMemory(t);
  }, time);

/** From the room into the forest globe, solved, and out until the shards have flown. */
async function finishForest(page: Page): Promise<void> {
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  await page.evaluate(() => {
    window.__game?.debug.solveAll();
  });
  await page.waitForFunction(() => window.__game?.state === 'Sill', null, { timeout: 60_000 });
}

test('memory I plays through its three places and glides back to the room', async ({ page }) => {
  const errors = await openMemory(page);
  const line = page.locator('.cutscene-line');
  await expect(page.locator('.menu-card')).toBeHidden();
  await seek(page, 5);
  await expect(line).toContainText('gyveno mažas žalias vaikas');
  await seek(page, 10.5);
  await expect(line).toContainText('Jos šviesa į kalną niekada neatkeliaudavo');
  await seek(page, 18.3);
  await expect(line).toContainText('Kalėdų Senelis ilgai žiūrėjo pro langą');
  await seek(page, 24.1);
  await page.waitForFunction(() => window.__game?.state === 'Menu');
  await expect(page.locator('.cutscene')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Žaisti' })).toBeVisible();
  // The next globe is the one that pulses.
  expect(await page.evaluate(() => window.__game?.pulsingGlobes())).toEqual([1]);
  expect(errors).toEqual([]);
});

test('Esc in the past goes straight back to the room; a click on the picture does not', async ({
  page,
}) => {
  // The room shot at rest: once the memory opens, the camera is already gliding away from it.
  await page.goto('./?seed=12345&debug=1');
  await page.waitForFunction(() => window.__game?.roomReady === true);
  const room = await page.evaluate(() => window.__game?.roomCamera());
  await openMemory(page);
  await seek(page, 7);
  await page.mouse.click(300, 300);
  expect(await state(page)).toBe('Memory');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.__game?.state === 'Menu');
  // Not left hanging in the past's coordinates.
  await expect
    .poll(async () => {
      const now = await page.evaluate(() => window.__game?.roomCamera());
      return Math.hypot((now?.x ?? 99) - (room?.x ?? 0), (now?.z ?? 99) - (room?.z ?? 0));
    })
    .toBeLessThan(0.5);
});

test('memory I plays by itself only the first time the forest is finished', async ({ page }) => {
  test.slow();
  await page.goto('./?seed=12345&debug=1');
  await page.waitForFunction(() => window.__game?.roomReady === true);
  await page.getByRole('button', { name: 'Žaisti' }).click();
  await finishForest(page);
  await page.waitForFunction(() => window.__game?.state === 'Memory', null, { timeout: 30_000 });
  await page.getByRole('button', { name: 'Praleisti sceną' }).click();
  await page.waitForFunction(() => window.__game?.state === 'Menu');

  // The forest again: from the sill straight to the room.
  const spot = await page.evaluate(() => window.__game?.globeScreenPos(0));
  if (!spot) throw new Error('no forest globe');
  await page.mouse.click(spot.x, spot.y);
  await finishForest(page);
  await page.waitForFunction(() => window.__game?.state !== 'Sill', null, { timeout: 30_000 });
  expect(await state(page)).toBe('Menu');
});

test('with reduced motion the memory still plays to its end', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errors = await openMemory(page);
  await seek(page, 7);
  await expect(page.locator('.cutscene-line')).toContainText('Ledinio kalno');
  await seek(page, 24.1);
  await page.waitForFunction(() => window.__game?.state === 'Menu');
  expect(errors).toEqual([]);
});

test('memory II plays through the letter, the wind and the drawer', async ({ page }) => {
  const errors = await openMemory(page, 2);
  const line = page.locator('.cutscene-line');
  await seek(page, 5);
  await expect(line).toContainText('parašė laišką');
  await seek(page, 11);
  await expect(line).toContainText('laišką jis atidavė vėjui');
  await seek(page, 19.1);
  await expect(line).toContainText('atitraukė stalčių');
  await seek(page, 26.5);
  await page.waitForFunction(() => window.__game?.state === 'Menu');
  await expect(page.getByRole('button', { name: 'Žaisti' })).toBeVisible();
  expect(await page.evaluate(() => window.__game?.pulsingGlobes())).toEqual([2]);
  expect(errors).toEqual([]);
});

test('memory II leaves the study as it was, played out or skipped', async ({ page }) => {
  test.slow();
  const calls = () => page.evaluate(() => window.__game?.renderInfo().calls ?? 0);
  // Reloaded with the lakes done: the study before any memory was played in it.
  await openMemory(page, 2);
  await page.reload();
  await page.waitForFunction(() => window.__game?.roomReady === true);
  await expect.poll(calls).toBeGreaterThan(20);
  await page.waitForTimeout(1500);
  const untouched = await calls();

  const replay = async (): Promise<void> => {
    await page.getByRole('button', { name: 'Istorija' }).click();
    await page.getByRole('button', { name: 'Žiūrėti: Prisiminimas II ·' }).click();
    await page.waitForFunction(() => window.__game?.state === 'Memory');
  };
  await replay();
  await seek(page, 21.2);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.__game?.state === 'Menu');
  await expect.poll(calls).toBe(untouched);
  await replay();
  await seek(page, 26.55);
  await page.waitForFunction(() => window.__game?.state === 'Menu');
  // Once the camera is back at the room shot, nothing extra is drawn.
  await expect.poll(calls).toBe(untouched);
});

test('with reduced motion memory II still plays to its end', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errors = await openMemory(page, 2);
  await seek(page, 14);
  await expect(page.locator('.cutscene-line')).toContainText('užšalusius ežerus');
  await seek(page, 26.5);
  await page.waitForFunction(() => window.__game?.state === 'Menu');
  expect(errors).toEqual([]);
});
