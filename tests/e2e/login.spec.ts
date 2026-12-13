import { E2E_PASSWORD, expect, loginWithPassword, shot, test } from './fixtures'


// Uwaga na throttle (5 złych prób = blokada 15 min): cały plik robi 1 złą próbę
// na projekt (mobile, desktop), a udane logowanie zeruje licznik.

test.describe('logowanie', () => {
  test('karta „Zainstaluj na telefonie” widoczna w przeglądarce, ukryta w trybie standalone', async ({ page }) => {
    await page.goto('/login')
    await expect(page.getByRole('heading', { name: 'Zainstaluj na telefonie' })).toBeVisible()
    await expect(page.getByText('Android:')).toBeVisible()

    await page.addInitScript(`(() => {
      const orig = window.matchMedia.bind(window)
      window.matchMedia = (q) =>
        q === '(display-mode: standalone)' ? { ...orig(q), matches: true, media: q } : orig(q)
    })()`)
    await page.goto('/login')
    await expect(page.getByRole('heading', { name: 'Logowanie' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Zainstaluj na telefonie' })).toHaveCount(0)
  })

  test('złe hasło → komunikat przy polu, potem poprawne hasło loguje', async ({ page }, testInfo) => {
    await page.goto('/login')
    const password = page.getByLabel('Hasło', { exact: true })
    await password.fill('zupelnie-zle-haslo')
    await page.getByRole('button', { name: 'Zaloguj się' }).click()
    await expect(page.getByText('Nieprawidłowe hasło.')).toBeVisible()
    await expect(password).toHaveAccessibleDescription(/Nieprawidłowe hasło\./)
    await expect(page).toHaveURL(/\/login/)
    await shot(page, testInfo, 'login-wrong-password')

    await password.fill(E2E_PASSWORD)
    await page.getByRole('button', { name: 'Zaloguj się' }).click()
    await expect(page).toHaveURL(/\/today$/)
  })

  test('puste hasło → „Podaj hasło.” bez wywołania API', async ({ page }) => {
    let calls = 0
    await page.route('**/api/auth/login', (route) => {
      calls++
      return route.continue()
    })
    await page.goto('/login')
    await page.getByRole('button', { name: 'Zaloguj się' }).click()
    await expect(page.getByText('Podaj hasło.')).toBeVisible()
    expect(calls).toBe(0)
  })

  test('/habits bez sesji → /login?redirect=%2Fhabits → po zalogowaniu /habits', async ({ page }) => {
    await page.goto('/habits')
    await expect(page).toHaveURL(/\/login\?redirect=%2Fhabits$/)
    await page.getByLabel('Hasło', { exact: true }).fill(E2E_PASSWORD)
    await page.getByRole('button', { name: 'Zaloguj się' }).click()
    await expect(page).toHaveURL(/\/habits$/)
    await expect(page.getByRole('heading', { name: 'Nawyki', level: 1 })).toBeVisible()
  })

  test('anulowanie klucza dostępu → informacja, logowanie hasłem nadal działa', async ({ page }, testInfo) => {
    await page.addInitScript(() => {
      const nav = navigator as unknown as { credentials: { get: () => Promise<never> } }
      nav.credentials.get = () => Promise.reject(new DOMException('The operation was cancelled.', 'NotAllowedError'))
    })
    await page.goto('/login')
    await page.getByRole('button', { name: 'Zaloguj kluczem dostępu' }).click()
    await expect(page.getByText('Anulowano. Możesz zalogować się hasłem.')).toBeVisible()
    await expect(page).toHaveURL(/\/login/)
    await shot(page, testInfo, 'login-passkey-cancelled')

    await page.getByLabel('Hasło', { exact: true }).fill(E2E_PASSWORD)
    await page.getByRole('button', { name: 'Zaloguj się' }).click()
    await expect(page).toHaveURL(/\/today$/)
  })

  test('brak WebAuthn → przycisk klucza dostępu niewidoczny, hasło działa', async ({ page }) => {
    await page.addInitScript(() => {
      // symulacja przeglądarki bez WebAuthn
      delete (globalThis as unknown as Record<string, unknown>)['PublicKeyCredential']
    })
    await page.goto('/login')
    await expect(page.getByRole('heading', { name: 'Logowanie' })).toBeVisible()
    await expect(page.getByLabel('Hasło', { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Zaloguj kluczem dostępu' })).toHaveCount(0)
    await page.getByLabel('Hasło', { exact: true }).fill(E2E_PASSWORD)
    await page.getByRole('button', { name: 'Zaloguj się' }).click()
    await expect(page).toHaveURL(/\/today$/)
  })

  test('redirect=//evil.com jest ignorowany → po logowaniu /today', async ({ page }) => {
    await page.goto('/login?redirect=//evil.com')
    await page.getByLabel('Hasło', { exact: true }).fill(E2E_PASSWORD)
    await page.getByRole('button', { name: 'Zaloguj się' }).click()
    await expect(page).toHaveURL(/\/today$/)
    expect(page.url()).not.toContain('evil.com')
  })

  test('zalogowany użytkownik wchodzący na /login trafia na /today', async ({ page }) => {
    await loginWithPassword(page)
    await page.goto('/login')
    await expect(page).toHaveURL(/\/today$/)
  })
})
