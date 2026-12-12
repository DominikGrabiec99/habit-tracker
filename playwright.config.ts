import { defineConfig, devices } from '@playwright/test'
import { generateKeyPairSync } from 'node:crypto'
import { E2E_SETUP_CODE } from './tests/e2e/constants'

// Przeglądarki Playwrighta nie są pobierane: używamy systemowego Chrome
// (PLAYWRIGHT_CHROME_PATH, np. /usr/bin/google-chrome) albo kanału `chrome`.
const executablePath = process.env['PLAYWRIGHT_CHROME_PATH']
const launchOptions = executablePath ? { executablePath } : undefined
const channel = executablePath ? undefined : 'chrome'

const PORT = 5174
// Build produkcyjny (`vite preview`) — tylko tu działa Service Worker (w `vite dev` jest wyłączony).
const PREVIEW_PORT = 5175

// Jednorazowa para kluczy VAPID dla e2e (nigdzie nie zapisywana); wysyłka do usługi push w e2e jest podstawiana.
const vapid = generateKeyPairSync('ec', { namedCurve: 'P-256' })
const vapidJwk = vapid.privateKey.export({ format: 'jwk' })
const vapidPublic = Buffer.concat([
  Buffer.from([4]),
  Buffer.from(vapidJwk.x ?? '', 'base64url'),
  Buffer.from(vapidJwk.y ?? '', 'base64url'),
]).toString('base64url')
const serverEnv = {
  E2E: '1',
  CLOUDFLARE_INCLUDE_PROCESS_ENV: 'true',
  SETUP_CODE: E2E_SETUP_CODE,
  VAPID_PUBLIC_KEY: vapidPublic,
  VAPID_PRIVATE_KEY: vapidJwk.d ?? '',
  VAPID_SUBJECT: 'mailto:e2e@example.test',
  WRANGLER_SEND_METRICS: 'false',
}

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
      testIgnore: /(setup|pwa)\.spec\.ts/,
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
      name: 'pwa',
      testMatch: /pwa\.spec\.ts/,
      dependencies: ['setup'],
      use: {
        ...devices['Pixel 7'],
        baseURL: `http://localhost:${PREVIEW_PORT}`,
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
      testIgnore: /(setup|pwa)\.spec\.ts/,
      dependencies: ['setup'],
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 }, channel, launchOptions },
    },
  ],
  webServer: [
    {
      command: `npx vite --port ${PORT} --strictPort`,
      url: `http://localhost:${PORT}`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: serverEnv,
    },
    {
      // Flaga CLOUDFLARE_INCLUDE_PROCESS_ENV tylko dla `preview` — przy `build` plugin próbuje serializować całe środowisko.
      command: `npx vite build && CLOUDFLARE_INCLUDE_PROCESS_ENV=true npx vite preview --port ${PREVIEW_PORT} --strictPort`,
      url: `http://localhost:${PREVIEW_PORT}`,
      reuseExistingServer: false,
      timeout: 180_000,
      // VITE_E2E włącza szew testowy `ht:update-available` w buildzie (w prawdziwej produkcji go nie ma).
      env: { ...serverEnv, CLOUDFLARE_INCLUDE_PROCESS_ENV: 'false', VITE_E2E: '1' },
    },
  ],
})
