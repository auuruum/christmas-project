import { test } from '@playwright/test';
import { collectGateParts } from './trukdis-05';

test('keyboard: the catalogue gate opens after all three key parts', async ({ page }) => {
  await collectGateParts(
    page,
    (button) => button.click(),
    () => page.keyboard.press('Space'),
  );
});
