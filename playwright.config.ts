import { defineConfig, devices } from '@playwright/test';

/** Lets two checkouts test side by side without reusing each other's preview server. */
const port = Number(process.env.PREVIEW_PORT || 4173);
const baseURL = `http://localhost:${port}/christmas-project/`;

export default defineConfig({
  testDir: 'tests/e2e',
  // CI renders WebGL on a shared CPU (SwiftShader): the big glass globe runs at a few frames a
  // second there, so every real-time wait gets more room.
  timeout: process.env.CI ? 90_000 : 30_000,
  expect: { timeout: process.env.CI ? 15_000 : 5_000 },
  retries: process.env.CI ? 1 : 0,
  // Every worker renders WebGL in software; more than 4 starve the real-time waits on big CPUs.
  // CI keeps Playwright's default (half the runner's cores).
  ...(process.env.CI ? {} : { workers: 4 }),
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] }, testIgnore: /mobile\.spec/ },
    // Phones: touch controls and the compact layout (CLAUDE.md: the game must work on both).
    { name: 'mobile', use: { ...devices['Pixel 7'] }, testMatch: /mobile\.spec/ },
  ],
  webServer: {
    command: 'pnpm preview',
    url: baseURL,
    reuseExistingServer: !process.env.CI,
  },
});
