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
  const visible = () =>
    page.evaluate(() => {
      const scene = window.__game?.gameScene() as
        | {
            getObjectByName(name: string): { visible: boolean } | undefined;
          }
        | undefined;
      return scene?.getObjectByName('Gate_Door')?.visible;
    });
  await expect.poll(visible).toBe(true);
  for (let i = 0; i < 3; i++) {
    await expect(page.getByText(`Rakto dalys: ${i}/3`)).toBeVisible();
    await standAt(page, `trukdis-05/key:${i}`);
    await interact();
    if (i < 2) await expect.poll(visible).toBe(true);
  }
  await expect(page.getByText('Vartai atverti!')).toBeVisible();
  await expect.poll(visible).toBe(false);
  await page.evaluate(() => window.__game?.sim.rules.deactivate('trukdis-05'));
  await expect(page.getByText('Vartai atverti!')).toHaveCount(0);
  expect(errors).toEqual([]);
}
