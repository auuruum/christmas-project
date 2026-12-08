import { expect, type Locator, type Page } from '@playwright/test';
import { standAt } from './playthrough';

export async function collectGateParts(
  page: Page,
  tap: (button: Locator) => Promise<void>,
  interact: () => Promise<void>,
): Promise<void> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./?seed=12345&debug=1');
  await tap(page.getByRole('button', { name: 'Grinčo trukdžiai' }));
  await tap(page.getByRole('button', { name: 'Išbandyti „Trys rakto dalys“ 1-ajame gaublyje' }));
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  expect(await page.evaluate(() => window.__game?.sim.rules.activeIds())).toEqual(['trukdis-05']);
  expect(await page.evaluate(() => window.__game?.sim.world.theme)).toBe('forest');
  /** How far the left leaf has swung open, radians (null until the gate model is in). */
  const swing = () =>
    page.evaluate(() => {
      const scene = window.__game?.gameScene() as
        { getObjectByName(name: string): { rotation: { y: number } } | undefined } | undefined;
      const leaf = scene?.getObjectByName('Gate_Door_L_pivot');
      return leaf ? Math.abs(leaf.rotation.y) : null;
    });
  const obstacles = () => page.evaluate(() => window.__game?.sim.world.obstacles.length ?? 0);
  await expect.poll(swing).toBe(0);
  const closed = await obstacles();
  for (let i = 0; i < 3; i++) {
    await expect(page.getByText(`Rakto dalys: ${i}/3`)).toBeVisible();
    await standAt(page, `trukdis-05/key:${i}`);
    await expect(page.locator('.touch-action, .hud-prompt').first()).toContainText(/Paimti/);
    await interact();
  }
  // The whole key does not open anything from afar: the elf walks to the gate and unlocks it.
  await expect(page.getByText('Raktas surinktas – atrakink vartus!')).toBeVisible();
  await page.waitForTimeout(300);
  expect(await swing()).toBe(0);
  expect(await obstacles()).toBe(closed);
  await standAt(page, 'trukdis-05/gate');
  await expect(page.locator('.touch-action, .hud-prompt').first()).toContainText(/Atrakinti/);
  await interact();
  await expect(page.getByText('Vartai atverti!')).toBeVisible();
  await expect.poll(swing).toBeGreaterThan(1.4);
  await expect.poll(obstacles).toBe(closed - 1);
  await page.evaluate(() => window.__game?.sim.rules.deactivate('trukdis-05'));
  await expect(page.getByText('Vartai atverti!')).toHaveCount(0);
  expect(errors).toEqual([]);
}
