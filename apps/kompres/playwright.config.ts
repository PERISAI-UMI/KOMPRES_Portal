import { defineConfig, devices } from '@playwright/test';

const E2E_PORT = process.env.E2E_PORT ?? '3105';
const E2E_ORIGIN = `http://localhost:${E2E_PORT}`;

// Tiga viewport sesuai spesifikasi: 360x740, 390x844, 1280x800
export default defineConfig({
  testDir: './tests/e2e',
  timeout: 150_000,
  expect: { timeout: 30_000 },
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL: E2E_ORIGIN,
    browserName: 'chromium',
  },
  projects: [
    {
      name: 'hp-kecil',
      testMatch: /smoke\.spec\.ts/,
      use: {
        ...devices['Pixel 5'],
        browserName: 'chromium',
        viewport: { width: 360, height: 740 },
      },
    },
    {
      name: 'hp',
      testMatch: /smoke\.spec\.ts/,
      use: {
        ...devices['Pixel 5'],
        browserName: 'chromium',
        viewport: { width: 390, height: 844 },
      },
    },
    {
      name: 'desktop',
      use: {
        ...devices['Desktop Chrome'],
        browserName: 'chromium',
        viewport: { width: 1280, height: 800 },
      },
    },
  ],
  webServer: {
    command: `pnpm exec next dev -p ${E2E_PORT}`,
    url: `${E2E_ORIGIN}/api/health`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      NEXT_DIST_DIR: '.next-e2e',
      APP_ORIGIN: E2E_ORIGIN,
    },
  },
});
