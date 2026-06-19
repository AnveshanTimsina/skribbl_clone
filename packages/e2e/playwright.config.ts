import { defineConfig, devices } from '@playwright/test';

// Each browser context is one player. The client + server are expected to be
// already running (CI starts them; locally use `docker compose up`).
const CLIENT_URL = process.env.CLIENT_URL ?? 'http://localhost:5173';

export default defineConfig({
  testDir: './tests',
  timeout: 120_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: CLIENT_URL,
    trace: 'on-first-retry',
    video: process.env.CI ? 'retain-on-failure' : 'off',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
