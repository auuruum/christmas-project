import { expect, test } from '@playwright/test';

const SAVE = 'supurtytos-kaledos.save.v1';

test('the bridges open after the lakes, render and return the elf to the campfire', async ({
  page,
}) => {
  test.slow();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./?seed=12345&debug=1');
  await page.waitForFunction(() => window.__game?.roomReady === true);
  const globe = await page.evaluate(() => window.__game?.globeScreenPos(2));
  if (!globe) throw new Error('No bridges globe');
  await page.mouse.move(globe.x, globe.y);
  await expect(page.locator('.room-tooltip')).toContainText('Griūvantys ledo tiltai – dar užburta');
  await page.evaluate((key) => {
    localStorage.setItem(key, JSON.stringify({ version: 1, completed: ['forest', 'lakes'] }));
  }, SAVE);
  await page.reload();
  await page.waitForFunction(() => window.__game?.roomReady === true);
  const unlocked = await page.evaluate(() => window.__game?.globeScreenPos(2));
  if (!unlocked) throw new Error('No open globe');
  await page.mouse.click(unlocked.x, unlocked.y);
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  expect(await page.evaluate(() => window.__game?.sim.world.theme)).toBe('bridges');
  expect(
    await page.evaluate(() => {
      const scene = window.__game?.gameScene() as
        { getObjectByName(name: string): unknown } | undefined;
      return ['Abyss', 'Ice_Cliff', 'Bridge_Broken', 'Beacon', 'Campfire'].every((name) =>
        scene?.getObjectByName(name),
      );
    }),
  ).toBe(true);
  await page.evaluate(() => {
    const g = window.__game;
    const grid = g?.sim.world.grid;
    const gap = g?.sim.world.bridges?.gaps[0];
    if (!g || !grid || gap === undefined) throw new Error('No gap');
    const p = grid.pos(gap);
    const c = grid.tileCenter(p.x, p.z);
    g.teleport(c.x, c.z);
    g.sim.advance(1);
  });
  await expect(page.locator('.hud-toasts')).toContainText('Šiaudinukas nukrito');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Grįžti prie laužo' }).click();
  expect(
    await page.evaluate(() => {
      const s = window.__game?.sim;
      return !!s && !s.fall && s.player.x === s.world.spawn.x && s.player.z === s.world.spawn.z;
    }),
  ).toBe(true);
  expect(errors).toEqual([]);
});
