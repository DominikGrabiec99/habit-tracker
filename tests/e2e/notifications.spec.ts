import type { Page, Request } from '@playwright/test'
import { expect, loginWithPassword, shot, test } from './fixtures'


const DEFAULTS = {
  morning: { enabled: true, time: '07:30' },
  evening: { enabled: true, time: '21:00' },
  weekly: { enabled: true, time: '19:00' },
  habits: { enabled: true },
}

interface MockOptions {
  permission?: 'default' | 'granted' | 'denied'
  withPushManager?: boolean
}

/** Podstawia Notification / PushManager / serviceWorker.ready (w `vite dev` Service Worker nie działa). */
async function mockPush(page: Page, { permission = 'default', withPushManager = true }: MockOptions = {}) {
  await page.addInitScript(
    ({ permission, withPushManager }) => {
      const w = window as unknown as Record<string, unknown>
      w['__permissionRequests'] = 0
      let current = permission
      class FakeNotification {
        static get permission() {
          return current
        }
        static async requestPermission() {
          ;(w['__permissionRequests'] as number)++
          current = 'granted'
          return current
        }
      }
      Object.defineProperty(window, 'Notification', { value: FakeNotification, configurable: true })
      if (!withPushManager) {
        delete (window as unknown as { PushManager?: unknown }).PushManager
        return
      }
      // Subskrypcja przeżywa odświeżenie strony (jak prawdziwa) — endpoint trzymamy w sessionStorage.
      const STORE = '__mockPushEndpoint'
      const endpoint = sessionStorage.getItem(STORE) ?? `https://fcm.googleapis.com/e2e-${Math.random().toString(36).slice(2)}`
      const make = () => ({
        endpoint,
        toJSON: () => ({ endpoint, keys: { p256dh: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM', auth: 'tBHItJI5svbpez7KI4CCXg' } }),
        unsubscribe: async () => {
          sessionStorage.removeItem(STORE)
          return true
        },
      })
      const pushManager = {
        getSubscription: async () => (sessionStorage.getItem(STORE) ? make() : null),
        subscribe: async (options: { userVisibleOnly: boolean; applicationServerKey: Uint8Array }) => {
          w['__subscribeOptions'] = { userVisibleOnly: options.userVisibleOnly, keyLength: options.applicationServerKey.length }
          sessionStorage.setItem(STORE, endpoint)
          return make()
        },
      }
      Object.defineProperty(navigator, 'serviceWorker', { value: { ready: Promise.resolve({ pushManager }) }, configurable: true })
    },
    { permission, withPushManager },
  )
}

// Toaster też ma region „Powiadomienia” — wskazujemy sekcję po nagłówku.
const section = (page: Page) => page.locator('section[aria-labelledby="notifications-heading"]')

async function openSettings(page: Page) {
  await loginWithPassword(page)
  await page.goto('/settings')
  await expect(page.getByRole('heading', { name: 'Powiadomienia', level: 2 })).toBeVisible()
}

async function resetSettings(page: Page) {
  const res = await page.request.put('/api/settings/notifications', { data: DEFAULTS })
  expect(res.ok()).toBe(true)
}

test.describe('Ustawienia → Powiadomienia', () => {
  test('włączenie (zgoda dopiero po kliknięciu), przełączniki z godzinami, test i wyłączenie', async ({ page }, testInfo) => {
    await mockPush(page)
    await openSettings(page)
    const box = section(page)

    await expect(box.getByRole('button', { name: 'Włącz powiadomienia' })).toBeVisible()
    expect(await page.evaluate(() => (window as unknown as Record<string, number>)['__permissionRequests'])).toBe(0)

    const subscribe = page.waitForRequest((r) => r.url().endsWith('/api/push/subscribe') && r.method() === 'POST')
    await box.getByRole('button', { name: 'Włącz powiadomienia' }).click()
    const body = (await subscribe).postDataJSON() as { endpoint: string; keys: { p256dh: string; auth: string }; deviceName: string }
    expect(body.endpoint).toMatch(/^https:\/\/fcm\.googleapis\.com\/e2e-/)
    expect(body.keys.auth).toBeTruthy()
    expect(body.deviceName).toBeTruthy()
    expect(await page.evaluate(() => (window as unknown as Record<string, number>)['__permissionRequests'])).toBe(1)
    expect(await page.evaluate(() => (window as unknown as Record<string, { keyLength: number }>)['__subscribeOptions']?.keyLength)).toBe(65)

    await expect(box.getByText('Powiadomienia są włączone na tym urządzeniu.')).toBeVisible()
    await expect(box.getByRole('button', { name: 'Wyłącz na tym urządzeniu' })).toBeVisible()
    await expect(box.getByRole('list').getByText('(to urządzenie)')).toBeVisible()

    // Przełączniki: domyślne godziny, zapis z optymistyczną aktualizacją.
    const morning = box.getByRole('switch', { name: 'Poranny plan' })
    await expect(morning).toBeChecked()
    await expect(box.getByLabel('Godzina: Poranny plan')).toHaveValue('07:30')
    await expect(box.getByLabel('Godzina: Wieczorne podsumowanie')).toHaveValue('21:00')
    await expect(box.getByLabel('Godzina: Niedzielny przegląd')).toHaveValue('19:00')

    const save = (pred: (b: typeof DEFAULTS) => boolean) =>
      page.waitForRequest((r: Request) => r.url().endsWith('/api/settings/notifications') && r.method() === 'PUT' && pred(r.postDataJSON() as typeof DEFAULTS))
    const off = save((b) => !b.morning.enabled)
    await morning.click()
    await off
    await expect(morning).not.toBeChecked()
    await expect(box.getByLabel('Godzina: Poranny plan')).toHaveCount(0)

    const on = save((b) => b.morning.enabled && b.morning.time === '07:30')
    await morning.click()
    await on
    const time = save((b) => b.morning.time === '06:45')
    await box.getByLabel('Godzina: Poranny plan').fill('06:45')
    await time
    const habits = save((b) => !b.habits.enabled)
    await box.getByRole('switch', { name: 'Przypomnienia nawyków' }).click()
    await habits

    // Ustawienia przeżywają odświeżenie.
    await page.reload()
    await expect(box.getByLabel('Godzina: Poranny plan')).toHaveValue('06:45')
    await expect(box.getByRole('switch', { name: 'Przypomnienia nawyków' })).not.toBeChecked()

    // Test: odpowiedź usługi podstawiona (w e2e nie wysyłamy do prawdziwej usługi push).
    await page.route('**/api/push/test', (route) => route.fulfill({ json: { sent: 1, failed: 0, removed: 0 } }))
    const test$ = page.waitForRequest((r) => r.url().endsWith('/api/push/test') && r.method() === 'POST')
    await box.getByRole('button', { name: 'Wyślij testowe powiadomienie' }).click()
    await test$
    await expect(page.getByText('Wysłano testowe powiadomienie')).toBeVisible()

    await box.scrollIntoViewIfNeeded()
    await shot(page, testInfo, 'settings-notifications')

    // Wyłączenie na tym urządzeniu usuwa subskrypcję (żądanie DELETE) i czyści listę.
    const unsubscribe = page.waitForRequest((r) => r.url().endsWith('/api/push/subscribe') && r.method() === 'DELETE')
    await box.getByRole('button', { name: 'Wyłącz na tym urządzeniu' }).click()
    expect(((await unsubscribe).postDataJSON() as { endpoint: string }).endpoint).toBe(body.endpoint)
    await expect(box.getByRole('button', { name: 'Włącz powiadomienia' })).toBeVisible()
    await expect(box.getByText('Brak urządzeń.')).toBeVisible()

    await resetSettings(page)
  })

  test('zablokowana zgoda pokazuje instrukcję zamiast przycisku', async ({ page }) => {
    await mockPush(page, { permission: 'denied' })
    await openSettings(page)
    await expect(section(page).getByText(/zablokowane w przeglądarce/)).toBeVisible()
    await expect(section(page).getByRole('button', { name: 'Włącz powiadomienia' })).toHaveCount(0)
  })

  test('przeglądarka bez PushManager: informacja o braku wsparcia', async ({ page }) => {
    await mockPush(page, { withPushManager: false })
    await openSettings(page)
    await expect(section(page).getByText('Ta przeglądarka nie obsługuje powiadomień push.')).toBeVisible()
    await expect(section(page).getByRole('button', { name: 'Włącz powiadomienia' })).toHaveCount(0)
  })

  test('błąd zapisu subskrypcji na serwerze: toast i brak stanu „włączone”', async ({ page }) => {
    await mockPush(page)
    await openSettings(page)
    await page.route('**/api/push/subscribe', (route) =>
      route.request().method() === 'POST' ? route.fulfill({ status: 500, json: { error: { code: 'INTERNAL', message: 'x' } } }) : route.continue(),
    )
    await section(page).getByRole('button', { name: 'Włącz powiadomienia' }).click()
    await expect(page.getByText('Nie udało się włączyć powiadomień. Spróbuj ponownie.')).toBeVisible()
    await expect(section(page).getByRole('button', { name: 'Włącz powiadomienia' })).toBeVisible()
  })
})

test.describe('iPhone poza trybem standalone', () => {
  test.use({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1' })

  test('pokazuje prośbę o instalację na ekranie początkowym', async ({ page }) => {
    await mockPush(page)
    await openSettings(page)
    await expect(section(page).getByText(/Zainstaluj aplikację na ekranie początkowym, aby włączyć powiadomienia/)).toBeVisible()
    await expect(section(page).getByRole('button', { name: 'Włącz powiadomienia' })).toHaveCount(0)
  })
})
