import { expect, test } from '@playwright/test';
import { playWholeGlobe } from './playthrough';

test('desktop: room → globe 1 → 3/3 shards → memory → room, then a fresh run', async ({ page }) => {
  test.setTimeout(60_000);
  await playWholeGlobe(
    page,
    (p) => p.keyboard.press('Space'),
    (p, target) => (target ?? p.getByRole('button', { name: 'Žaisti' })).click(),
  );
});

test('desktop: Esc pauses; „Grįžti prie eglės“ returns the elf to the start', async ({ page }) => {
  await page.goto('./?seed=12345&debug=1');
  await page.waitForFunction(() => window.__game?.roomReady === true);
  await page.getByRole('button', { name: 'Žaisti' }).click();
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  await page.evaluate(() => {
    window.__game?.teleport(4, 4);
  });
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.__game?.state === 'Paused');
  await page.getByRole('button', { name: 'Grįžti prie eglės' }).click();
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  const pos = await page.evaluate(() => window.__game?.sim.player);
  const spawn = await page.evaluate(() => window.__game?.sim.world.spawn);
  test.expect(pos?.x).toBeCloseTo(spawn?.x ?? NaN, 3);
  test.expect(pos?.z).toBeCloseTo(spawn?.z ?? NaN, 3);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Į meniu' }).click();
  await page.waitForFunction(() => window.__game?.state === 'Menu', null, { timeout: 10_000 });
  // Leaving early saves nothing.
  test
    .expect(await page.evaluate(() => localStorage.getItem('supurtytos-kaledos.save.v1')))
    .toBeNull();
});

test('desktop: the curses’ objects are in the level on the first run and on a new run', async ({
  page,
}) => {
  await page.goto('./?seed=12345&debug=1');
  await page.waitForFunction(() => window.__game?.roomReady === true);
  for (let run = 0; run < 2; run++) {
    await page.getByRole('button', { name: 'Žaisti' }).click();
    await page.waitForFunction(() => window.__game?.state === 'Playing');
    // #1 drift mounds, footprints and puffs, #3 coal: all drawn, not just simulated.
    expect(await page.evaluate(() => window.__game?.ruleObjects())).toBeGreaterThanOrEqual(4);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Į meniu' }).click();
    await page.waitForFunction(() => window.__game?.state === 'Menu', null, { timeout: 10_000 });
  }
});

test('desktop: quitting from pause right after the 3rd shard still counts the globe', async ({
  page,
}) => {
  await page.goto('./?seed=12345&debug=1');
  await page.waitForFunction(() => window.__game?.roomReady === true);
  await page.getByRole('button', { name: 'Žaisti' }).click();
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  await page.evaluate(() => {
    window.__game?.debug.solveAll();
  });
  await expect(page.locator('.hud-shards')).toHaveText(/Šukės 3\/3/);
  // Within the short wait before the fly-out.
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Į meniu' }).click();
  await expect(page.getByRole('dialog', { name: /Prisiminimas I/ })).toBeVisible({
    timeout: 10_000,
  });
  expect(
    JSON.parse(
      (await page.evaluate(() => localStorage.getItem('supurtytos-kaledos.save.v1'))) ?? '{}',
    ),
  ).toEqual({ version: 1, completed: ['forest'] });
});

test('desktop: a catalogue trial is practice and does not complete globe 1', async ({ page }) => {
  await page.goto('./?seed=12345&debug=1');
  await page.waitForFunction(() => window.__game?.roomReady === true);
  await page.getByRole('button', { name: 'Grinčo trukdžiai' }).click();
  await page.getByRole('button', { name: 'Išbandyti „Klampios pusnys“ 1-ajame gaublyje' }).click();
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  await page.evaluate(() => {
    window.__game?.debug.solveAll();
  });
  await expect(page.locator('.hud-shards')).toHaveText(/Šukės 3\/3/);
  await page.waitForFunction(() => window.__game?.state === 'Menu', null, { timeout: 15_000 });
  expect(await page.evaluate(() => localStorage.getItem('supurtytos-kaledos.save.v1'))).toBeNull();
});
