import { expect, test } from '@playwright/test';
import { collectGateParts } from './trukdis-05';

test('touch: the catalogue gate opens after all three key parts', async ({ page }) => {
  const action = page.locator('.touch-action');
  await collectGateParts(
    page,
    (button) => button.tap(),
    async () => {
      await expect(action).toHaveText('Paimti');
      await action.tap();
    },
  );
});
