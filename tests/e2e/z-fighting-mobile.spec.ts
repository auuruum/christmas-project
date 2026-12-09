import { test } from '@playwright/test';
import { expectRoomWithoutZFighting } from './z-fighting';

test('the menu room has no z-fighting on a phone (stacked menu, pulled-back camera)', async ({
  page,
}) => {
  await expectRoomWithoutZFighting(page);
});
