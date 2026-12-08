import { expect, test } from '@playwright/test';
import { screenToWorld } from '../../src/input/iso';
import { standAt } from './playthrough';

for (const [name, size] of [
  ['portrait', { width: 412, height: 915 }],
  ['landscape', { width: 915, height: 412 }],
] as const) {
  test(`phone ${name}: lay a plank and walk over fragile ice with the stick`, async ({ page }) => {
    test.slow();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.setViewportSize(size);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('./?seed=12345&debug=1&globe=3&curse=trukdis-01');
    await page.waitForFunction(() => window.__game?.roomReady === true);
    await page.getByRole('button', { name: 'Žaisti' }).tap();
    await page.waitForFunction(() => window.__game?.state === 'Playing');
    await expect(page.getByText('Nešk ledo lentas prie tilto ir užpildyk tarpus.')).toBeInViewport({
      ratio: 1,
    });
    await standAt(page, 'bridge/plank:0');
    const action = page.locator('.touch-action');
    await expect(action).toHaveText('Paimti');
    await action.tap();
    await expect.poll(() => page.evaluate(() => window.__game?.sim.goals?.carrying())).toBe(true);
    await standAt(page, 'bridge/gap');
    await expect(action).toHaveText('Pakloti');
    await action.tap();
    await expect(page.locator('.hud-goal-count').first()).toHaveText('1/3');

    const span = await page.evaluate(() => {
      const g = window.__game;
      if (!g) throw new Error('No test API');
      g.debug.solve('bridge');
      g.sim.advance(500);
      const b = g.sim.world.bridges?.bridges.find((bridge) => bridge.fragile);
      if (!b) throw new Error('No fragile bridge');
      const { grid } = g.sim.world;
      const a = grid.pos(b.tiles[0] ?? 0);
      const c = grid.tileCenter(a.x, a.z);
      const start = { x: c.x - b.dirX * 0.6, z: c.z - b.dirZ * 0.6 };
      g.teleport(start.x, start.z);
      return { ...start, dx: b.dirX, dz: b.dirZ, len: b.tiles.length, azimuth: g.cameraAzimuth };
    });
    const right = screenToWorld(1, 0, span.azimuth);
    const down = screenToWorld(0, -1, span.azimuth);
    const x = size.width / 2;
    const y = size.height / 2;
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [
        {
          x: x + 80 * (span.dx * right.x + span.dz * right.z),
          y: y + 80 * (span.dx * down.x + span.dz * down.z),
        },
      ],
    });
    await page.waitForFunction(
      (b) => {
        const p = window.__game?.sim.player;
        return p && (p.x - b.x) * b.dx + (p.z - b.z) * b.dz >= b.len + 0.12;
      },
      span,
      { timeout: 15_000 },
    );
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await cdp.detach();
    expect(await page.evaluate(() => !!window.__game?.sim.fall)).toBe(false);
    expect(errors).toEqual([]);
  });
}
