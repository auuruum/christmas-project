import { test } from '@playwright/test';
import { collectGateParts } from './trukdis-05';

test('keyboard: three key parts, then the gate is unlocked at the gate', async ({ page }) => {
  await collectGateParts(
    page,
    (button) => button.click(),
    () => page.keyboard.press('Space'),
  );
});
