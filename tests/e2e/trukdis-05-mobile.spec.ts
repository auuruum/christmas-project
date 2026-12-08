import { expect, test } from '@playwright/test';
import { collectGateParts } from './trukdis-05';

test('touch: three key parts, then the gate is unlocked at the gate', async ({ page }) => {
  const action = page.locator('.touch-action');
  await collectGateParts(
    page,
    (button) => button.tap(),
    async () => {
      // „Paimti“ for a part, „Atrakinti“ at the gate (the shared steps check which).
      await expect(action).toBeEnabled();
      await action.tap();
    },
  );
});
