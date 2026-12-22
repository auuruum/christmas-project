import type { Page } from '@playwright/test';

const GLOBES = ['forest', 'lakes', 'bridges', 'cave'];
const TITLES = ['Prisiminimas I ·', 'Prisiminimas II ·', 'Prisiminimas III ·', 'Finalas ·'];

/** Opens the room with the first `globe` globes done and plays the last one's memory from „Istorija“. */
export async function openMemory(page: Page, globe = 1): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  await page.addInitScript(
    (completed) => {
      localStorage.setItem('supurtytos-kaledos.save.v1', JSON.stringify({ version: 1, completed }));
    },
    GLOBES.slice(0, globe),
  );
  await page.goto('./?seed=12345&debug=1');
  await page.waitForFunction(() => window.__game?.roomReady === true);
  await page.getByRole('button', { name: 'Istorija' }).click();
  await page.getByRole('button', { name: `Žiūrėti: ${TITLES[globe - 1] ?? ''}` }).click();
  await page.waitForFunction(() => window.__game?.state === 'Memory');
  return errors;
}
