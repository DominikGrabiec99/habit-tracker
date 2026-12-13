import { expect, loginWithPassword, shot, test, testName } from './fixtures'
import { seedHabit } from './helpers/seed'

// Ten plik działa na buildzie produkcyjnym (`vite preview`, projekt `pwa`) — tylko tam jest Service Worker.

test('manifest: nazwa, start_url, ikony; meta iOS i apple-touch-icon', async ({ page, request }) => {
  await page.goto('/login')
  const href = await page.locator('link[rel="manifest"]').getAttribute('href')
  expect(href).toBeTruthy()
  const manifest = (await (await request.get(href ?? '')).json()) as Record<string, unknown> & { icons: { src: string; sizes: string; purpose?: string }[] }
  expect(manifest).toMatchObject({
    name: 'Habit Tracker',
    short_name: 'Nawyki',
    lang: 'pl',
    display: 'standalone',
    start_url: '/today',
    scope: '/',
    background_color: '#F6F5F1',
    theme_color: '#F6F5F1',
  })
  expect(manifest.icons.map((i) => `${i.sizes}:${i.purpose}`).sort()).toEqual(['192x192:any', '512x512:any', '512x512:maskable'])
  for (const icon of manifest.icons) {
    const res = await request.get(icon.src)
    expect(res.status()).toBe(200)
    expect(res.headers()['content-type']).toContain('image/png')
  }
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute('href', '/icons/apple-touch-icon.png')
  await expect(page.locator('meta[name="apple-mobile-web-app-capable"]')).toHaveAttribute('content', 'yes')
  await expect(page.locator('meta[name="apple-mobile-web-app-status-bar-style"]')).toHaveCount(1)
  await expect(page.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute('content', 'Nawyki')
})

test('Service Worker rejestruje się, a odpowiedzi /api/* nie trafiają do Cache Storage', async ({ page }) => {
  await loginWithPassword(page)
  const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope)
  expect(scope).toBe(`${new URL(page.url()).origin}/`)
  await page.reload()
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
  await expect(page.getByRole('heading', { name: 'Dziś', level: 1 })).toBeVisible()
  const cached = await page.evaluate(async () => {
    const urls: string[] = []
    for (const name of await caches.keys()) for (const req of await (await caches.open(name)).keys()) urls.push(new URL(req.url).pathname)
    return urls
  })
  expect(cached.length).toBeGreaterThan(0)
  expect(cached.some((u) => u.startsWith('/api/'))).toBe(false)
})

test('offline: reload pokazuje Dziś z persystencji (IndexedDB) i informację o braku połączenia', async ({ page, context }, testInfo) => {
  const name = testName(testInfo, 'Offline nawyk')
  await loginWithPassword(page)
  await seedHabit(page, { name })
  await page.goto('/today')
  await expect(page.getByRole('button', { name: new RegExp(`^${name}`) }).first()).toBeVisible()
  await page.evaluate(async () => (await navigator.serviceWorker.ready).active?.state)
  await page.reload()
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
  await expect(page.getByRole('button', { name: new RegExp(`^${name}`) }).first()).toBeVisible()

  // Cache zapytań zapisuje się z throttlingiem 1 s (pierwszy zapis w oknie bywa niepełny, pełny dochodzi na końcu okna) —
  // czekamy dłużej niż okno, potem sprawdzamy, że dane są w IndexedDB.
  await page.waitForTimeout(1500)
  await expect
    .poll(async () =>
      page.evaluate(
        () =>
          new Promise<boolean>((resolve) => {
            const open = indexedDB.open('keyval-store')
            open.onerror = () => resolve(false)
            open.onsuccess = () => {
              const db = open.result
              if (!db.objectStoreNames.contains('keyval')) return resolve(false)
              const req = db.transaction('keyval').objectStore('keyval').get('ht-query-cache')
              req.onsuccess = () => resolve(typeof req.result === 'string' && req.result.includes(name))
              req.onerror = () => resolve(false)
            }
          }),
      ),
    )
    .toBe(true)

  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Dziś', level: 1 })).toBeVisible()
  await expect(page.getByRole('button', { name: new RegExp(`^${name}`) }).first()).toBeVisible()
  await expect(page.getByRole('status').filter({ hasText: 'Jesteś offline' })).toBeVisible()
  await shot(page, testInfo, 'today-offline-persisted')
  await context.setOffline(false)
})

test('toast „Dostępna nowa wersja” z przyciskiem „Odśwież”', async ({ page }, testInfo) => {
  await loginWithPassword(page)
  await expect(page.getByRole('heading', { name: 'Dziś', level: 1 })).toBeVisible()
  await page.evaluate(() => window.dispatchEvent(new Event('ht:update-available')))
  const toast = page.getByText('Dostępna nowa wersja')
  await expect(toast).toBeVisible()
  await expect(page.getByRole('button', { name: 'Odśwież' })).toBeVisible()
  await shot(page, testInfo, 'update-toast')
})

test('wylogowanie czyści cache zapytań w IndexedDB (brak danych nawyków/zadań)', async ({ page }, testInfo) => {
  const name = testName(testInfo, 'Wylogowany nawyk')
  await loginWithPassword(page)
  await seedHabit(page, { name })
  await page.goto('/today')
  await expect(page.getByRole('button', { name: new RegExp(`^${name}`) }).first()).toBeVisible()
  await page.waitForTimeout(1500)

  const nav = page.getByRole('navigation', { name: 'Nawigacja główna' })
  await nav.getByRole('link', { name: 'Więcej' }).click()
  await page.getByRole('navigation', { name: 'Więcej' }).getByRole('link', { name: 'Ustawienia' }).click()
  await page.getByRole('button', { name: 'Wyloguj', exact: true }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Wyloguj', exact: true }).click()
  await expect(page).toHaveURL(/\/login/)

  const readCache = () =>
    page.evaluate(
      () =>
        new Promise<string | null>((resolve) => {
          const open = indexedDB.open('keyval-store')
          open.onerror = () => resolve(null)
          open.onsuccess = () => {
            const db = open.result
            if (!db.objectStoreNames.contains('keyval')) return resolve(null)
            const req = db.transaction('keyval').objectStore('keyval').get('ht-query-cache')
            req.onsuccess = () => resolve(typeof req.result === 'string' ? req.result : null)
            req.onerror = () => resolve(null)
          }
        }),
    )
  const clean = (cache: string | null) => cache === null || !cache.includes(name)

  // `removeClient` leci od razu po zablokowaniu zapisów (nie czeka okna throttlingu 1 s) — przeładowanie tuż po
  // wylogowaniu nie może odtworzyć danych. Limit 900 ms jest krótszy niż okno throttlingu.
  await expect.poll(async () => clean(await readCache()), { timeout: 900, intervals: [50, 100] }).toBe(true)
  // Po upływie okna oczekujące zapisy są pomijane — cache nie wraca.
  await page.waitForTimeout(2500)
  expect(clean(await readCache())).toBe(true)
})
