import { defineConfig, devices } from '@playwright/test'
import { E2E_SETUP_CODE } from './tests/e2e/constants'

// Przeglądarki Playwrighta nie są pobierane: używamy systemowego Chrome
// (PLAYWRIGHT_CHROME_PATH, np. /usr/bin/google-chrome) albo kanału `chrome`.
const executablePath = process.env['PLAYWRIGHT_CHROME_PATH']
const launchOptions = executablePath ? { executablePath } : undefined
const channel = executablePath ? undefined : 'chrome'

const PORT = 5174

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    channel,
    launchOptions,
  },
  projects: [
    {
      name: 'setup',
      testMatch: /setup\.spec\.ts/,
      use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, channel, launchOptions },
    },
    {
      name: 'mobile',
      testIgnore: /setup\.spec\.ts/,
      dependencies: ['setup'],
      use: {
        ...devices['Pixel 7'],
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 3,
        channel,
        launchOptions,
      },
    },
    {
      name: 'desktop',
      testIgnore: /setup\.spec\.ts/,
      dependencies: ['setup'],
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 }, channel, launchOptions },
    },
  ],
  webServer: {
    command: `npx vite --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      E2E: '1',
      CLOUDFLARE_INCLUDE_PROCESS_ENV: 'true',
      SETUP_CODE: E2E_SETUP_CODE,
      WRANGLER_SEND_METRICS: 'false',
    },
  },
})
