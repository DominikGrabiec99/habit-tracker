import { E2E_PASSWORD, expect, loginWithPassword, shot, test } from './fixtures'


test('po utracie sesji wejście na /goals przekierowuje na logowanie z redirect', async ({ page, context }) => {
  await loginWithPassword(page)
  await context.clearCookies()
  await page.goto('/goals')
  await expect(page).toHaveURL(/\/login\?redirect=%2Fgoals$/)
  await expect(page.getByRole('heading', { name: 'Logowanie' })).toBeVisible()

  await page.getByLabel('Hasło', { exact: true }).fill(E2E_PASSWORD)
  await page.getByRole('button', { name: 'Zaloguj się' }).click()
  await expect(page).toHaveURL(/\/goals$/)
})

test('błąd 500 na /api/auth/me → ErrorState i „Spróbuj ponownie”', async ({ page }, testInfo) => {
  await loginWithPassword(page)
  const failing = (route: import('@playwright/test').Route) =>
    route.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ error: { code: 'INTERNAL', message: 'Coś poszło nie tak. Spróbuj ponownie.' } }),
    })
  await page.route('**/api/auth/me', failing)
  // Cache zapytań (IndexedDB) zapisuje się z opóźnieniem do 1 s po logowaniu; jeśli zdąży, `me` pochodzi z cache
  // i żądanie nie wychodzi. Usuwamy bazę, żeby test nie zależał od tego wyścigu (kolejność w pełnym przebiegu).
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        const request = indexedDB.deleteDatabase('keyval-store')
        request.onsuccess = request.onerror = request.onblocked = () => resolve(null)
      }),
  )

  await page.goto('/goals')
  await expect(page.getByText('Nie udało się połączyć z serwerem.')).toBeVisible({ timeout: 15_000 })
  const retry = page.getByRole('button', { name: 'Spróbuj ponownie' })
  await expect(retry).toBeVisible()
  await expect(page).toHaveURL(/\/goals$/)
  await shot(page, testInfo, 'error-500')

  await page.unroute('**/api/auth/me', failing)
  await retry.click()
  await expect(page.getByRole('heading', { name: 'Cele', level: 1 })).toBeVisible({ timeout: 15_000 })
  await expect(page.getByText('Nie udało się połączyć z serwerem.')).toHaveCount(0)
})

test('brak sieci przy logowaniu → komunikat i aktywny przycisk', async ({ page }, testInfo) => {
  await page.route('**/api/auth/login', (route) => route.abort('connectionfailed'))
  await page.goto('/login')
  await page.getByLabel('Hasło', { exact: true }).fill(E2E_PASSWORD)
  const submit = page.getByRole('button', { name: 'Zaloguj się' })
  await submit.click()
  await expect(page.getByText('Brak połączenia z internetem.')).toBeVisible()
  await expect(submit).toBeEnabled()
  await expect(page).toHaveURL(/\/login/)
  await shot(page, testInfo, 'login-offline')
})
