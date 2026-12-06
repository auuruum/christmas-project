import { expect, test } from '@playwright/test';

for (const [name, size] of [
  ['portrait', { width: 412, height: 915 }],
  ['landscape', { width: 915, height: 412 }],
] as const) {
  test(`phone ${name}: the lakes play with touch and the HUD fits`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.setViewportSize(size);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('./?seed=12345&debug=1');
    await page.evaluate(() => {
      localStorage.setItem(
        'supurtytos-kaledos.save.v1',
        JSON.stringify({ version: 1, completed: ['forest'] }),
      );
    });
    await page.reload();
    await page.waitForFunction(() => window.__game?.roomReady === true);
    expect(await page.evaluate(() => window.__game?.pulsingGlobes())).toEqual([1]);
    await page.getByRole('button', { name: 'Žaisti' }).tap();
    await page.waitForFunction(() => window.__game?.state === 'Playing');
    expect(await page.evaluate(() => window.__game?.sim.world.theme)).toBe('lakes');
    const blocks = page.getByText('Įsibėgėk ant ledo ir trenkis į luitą.', { exact: true });
    await expect(blocks).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => window.__game?.debug.breakBlock(1))).toBe(true);
    await expect(page.locator('.hud-goals li[data-goal="blocks"] .hud-goal-count')).toHaveText(
      '1/3',
    );
    await page.evaluate(() => window.__game?.debug.solve('blocks'));
    await expect(blocks).toBeHidden();
    await expect(page.getByText('Čiuožk nuo vieno švytinčio taško prie kito.')).toBeInViewport({
      ratio: 1,
    });
    await expect(page.getByText('Pasivyk laišką ir užvažiuok ant jo.')).toBeInViewport({
      ratio: 1,
    });
    expect(errors).toEqual([]);
  });
}
