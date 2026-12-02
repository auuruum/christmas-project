import { expect, test } from '@playwright/test';

test('#1 Klampios pusnys: drift shows the indicator and halves speed', async ({ page }) => {
  await page.goto('./?seed=12345&debug=1');
  await page.getByRole('button', { name: 'Žaisti' }).click();
  await page.waitForFunction(() => window.__game?.state === 'Playing');

  await expect(page.locator('.hud-curses')).toContainText('Klampios pusnys');
  await expect(page.getByText('Klampu! ×0,5')).toBeHidden();

  await page.evaluate(() => {
    const game = window.__game;
    if (!game) throw new Error('no test api');
    const zone = game.sim.zones.all('drift')[0];
    if (zone?.shape.kind !== 'tiles') throw new Error('no tile drift');
    const tile = zone.shape.tiles[0] ?? -1;
    const p = game.sim.world.grid.pos(tile);
    const c = game.sim.world.grid.tileCenter(p.x, p.z);
    game.teleport(c.x, c.z);
  });

  await expect(page.getByText('Klampu! ×0,5')).toBeVisible();
  await page.waitForTimeout(300);
  const speed = await page.evaluate(() => window.__game?.sim.stats.get('player.moveSpeed', 1));
  expect(speed).toBe(2);
});
