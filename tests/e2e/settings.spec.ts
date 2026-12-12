import { E2E_PASSWORD, expect, loginWithPassword, shot, test, testName } from './fixtures'
import { clearActiveHabits, seedHabit, warsawToday } from './habit-helpers'
import { clearTasks, seedTask } from './task-helpers'

const ORIGIN = { Origin: 'http://localhost:5174' }
const NEW_PASSWORD = 'nowe-e2e-haslo-98765'

test.beforeEach(async ({ page }) => {
  await loginWithPassword(page)
})

test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: 'ignoreErrors' })
})

test('Ustawienia: ekran z sekcjami, urządzenie bieżące i klucz dostępu', async ({ page }, testInfo) => {
  await page.goto('/settings')
  await expect(page.getByRole('heading', { name: 'Ustawienia', level: 1 })).toBeVisible()
  for (const heading of ['Klucz dostępu', 'Urządzenia', 'Zmiana hasła', 'Motyw', 'Powiadomienia', 'Kalendarz w telefonie', 'Eksport danych', 'Sesja']) {
    await expect(page.getByRole('heading', { name: heading, level: 2 })).toBeVisible()
  }
  await expect(page.getByRole('list', { name: 'Urządzenia' }).getByText('To urządzenie')).toHaveCount(1)
  if (testInfo.project.name === 'mobile') await shot(page, testInfo, 'settings')
})

test('Ustawienia: „Anuluj” w trakcie wylogowania zostaje fokusowalne (aria-disabled), a okno nie zamyka się', async ({ context }) => {
  // Osobna sesja — nie wylogowujemy sesji używanej przez resztę testów.
  const other = await context.browser()!.newContext({ baseURL: 'http://localhost:5174' })
  try {
    const p = await other.newPage()
    await loginWithPassword(p)
    let release: () => void = () => undefined
    const gate = new Promise<void>((resolve) => (release = resolve))
    await p.route('**/api/auth/logout', async (route) => {
      await gate
      await route.continue()
    })
    await p.goto('/settings')
    await p.getByRole('button', { name: 'Wyloguj', exact: true }).click()
    const dialog = p.getByRole('alertdialog')
    await dialog.getByRole('button', { name: 'Wyloguj', exact: true }).click()
    const cancel = dialog.getByRole('button', { name: 'Anuluj' })
    await expect(cancel).toHaveAttribute('aria-disabled', 'true')
    await expect(cancel).not.toHaveAttribute('disabled', /.*/) // Playwright traktuje aria-disabled jak disabled, więc sprawdzamy atrybut natywny
    await cancel.focus()
    await expect(cancel).toBeFocused()
    await cancel.click({ force: true }) // Playwright czeka na „enabled”, a aria-disabled uznaje za wyłączone
    await expect(dialog).toBeVisible() // kliknięcie w trakcie żądania nie zamyka okna
    release()
    await expect(p).toHaveURL(/\/login/)
  } finally {
    await other.close()
  }
})

test('Ustawienia: wylogowanie innej sesji unieważnia ją, a bieżąca zostaje', async ({ page, browser }) => {
  // Zaczynamy od czystej listy — wcześniejsze testy zostawiły własne sesje.
  const cleared = await page.request.post('/api/auth/sessions/revoke-others', { headers: ORIGIN })
  expect(cleared.ok()).toBe(true)

  const otherContext = await browser.newContext()
  try {
    const other = await otherContext.newPage()
    await loginWithPassword(other)

    await page.goto('/settings')
    const devices = page.getByRole('list', { name: 'Urządzenia' })
    await expect(devices.getByRole('listitem')).toHaveCount(2)
    await page.getByRole('button', { name: /^Wyloguj urządzenie:/ }).click()
    const dialog = page.getByRole('alertdialog', { name: 'Wylogować to urządzenie?' })
    await dialog.getByRole('button', { name: 'Anuluj' }).click()
    await expect(devices.getByRole('listitem')).toHaveCount(2)

    await page.getByRole('button', { name: /^Wyloguj urządzenie:/ }).click()
    await dialog.getByRole('button', { name: 'Wyloguj', exact: true }).click()
    await expect(page.getByText('Wylogowano urządzenie')).toBeVisible()
    await expect(devices.getByRole('listitem')).toHaveCount(1)
    await expect(page.getByText('Nie ma innych zalogowanych urządzeń.')).toBeVisible()

    expect((await other.request.get('/api/auth/me')).status()).toBe(401)
    await other.reload()
    await expect(other).toHaveURL(/\/login/)
    expect((await page.request.get('/api/auth/me')).status()).toBe(200)
  } finally {
    await otherContext.close()
  }
})

test('Ustawienia: „Wyloguj wszystkie inne” zostawia tylko to urządzenie', async ({ page, browser }) => {
  await page.request.post('/api/auth/sessions/revoke-others', { headers: ORIGIN })
  const contexts = [await browser.newContext(), await browser.newContext()]
  try {
    for (const context of contexts) await loginWithPassword(await context.newPage())
    await page.goto('/settings')
    await expect(page.getByRole('list', { name: 'Urządzenia' }).getByRole('listitem')).toHaveCount(3)
    await page.getByRole('button', { name: 'Wyloguj wszystkie inne' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Wyloguj wszystkie' }).click()
    await expect(page.getByRole('list', { name: 'Urządzenia' }).getByRole('listitem')).toHaveCount(1)
    await expect(page.getByRole('button', { name: 'Wyloguj wszystkie inne' })).toHaveCount(0)
  } finally {
    for (const context of contexts) await context.close()
  }
})

test('Ustawienia: błąd wczytania urządzeń z „Spróbuj ponownie”', async ({ page }) => {
  await page.route('**/api/auth/sessions', (route) =>
    route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":{"code":"INTERNAL","message":"Błąd"}}' }),
  )
  await page.goto('/settings')
  await expect(page.getByText('Nie udało się wczytać urządzeń.')).toBeVisible()
  await page.unroute('**/api/auth/sessions')
  await page.getByRole('button', { name: 'Spróbuj ponownie' }).first().click()
  await expect(page.getByRole('list', { name: 'Urządzenia' })).toBeVisible()
})

test('Ustawienia: zmiana hasła (walidacja, błędne obecne, sukces, logowanie nowym, inne sesje wylogowane)', async ({ page, browser }) => {
  const otherContext = await browser.newContext()
  try {
    const other = await otherContext.newPage()
    await loginWithPassword(other)

    await page.goto('/settings')
    const section = page.getByRole('region', { name: 'Zmiana hasła' })
    const submit = section.getByRole('button', { name: 'Zmień hasło' })

    await submit.click()
    await expect(section.getByText('Podaj obecne hasło.')).toBeVisible()

    await section.getByLabel('Obecne hasło').fill(E2E_PASSWORD)
    await section.getByLabel('Nowe hasło', { exact: true }).fill(NEW_PASSWORD)
    await section.getByLabel('Powtórz nowe hasło').fill('inne-haslo-inne-haslo')
    await submit.click()
    await expect(section.getByText('Hasła nie są takie same.')).toBeVisible()

    await section.getByLabel('Obecne hasło').fill('zle-obecne-haslo-123')
    await section.getByLabel('Powtórz nowe hasło').fill(NEW_PASSWORD)
    await submit.click()
    await expect(section.getByText('Obecne hasło jest nieprawidłowe.')).toBeVisible()

    try {
      await section.getByLabel('Obecne hasło').fill(E2E_PASSWORD)
      await submit.click()
      await expect(page.getByText('Hasło zmienione. Pozostałe urządzenia zostały wylogowane.')).toBeVisible()
      await expect(section.getByLabel('Obecne hasło')).toHaveValue('')

      // Inna sesja jest wylogowana, ta zostaje.
      expect((await other.request.get('/api/auth/me')).status()).toBe(401)
      expect((await page.request.get('/api/auth/me')).status()).toBe(200)

      // Nowe hasło działa, stare nie.
      const fresh = await browser.newContext()
      try {
        const freshPage = await fresh.newPage()
        await freshPage.goto('/login')
        await freshPage.getByLabel('Hasło', { exact: true }).fill(NEW_PASSWORD)
        await freshPage.getByRole('button', { name: 'Zaloguj się' }).click()
        await expect(freshPage).toHaveURL(/\/today$/)
      } finally {
        await fresh.close()
      }
    } finally {
      // Baza e2e jest wspólna — zawsze przywracamy hasło wykorzystywane przez pozostałe testy.
      const restore = await page.request.post('/api/auth/password', {
        headers: ORIGIN,
        data: { currentPassword: NEW_PASSWORD, newPassword: E2E_PASSWORD },
      })
      if (!restore.ok()) {
        // Zmiana mogła się nie udać — wtedy hasło jest nadal E2E_PASSWORD.
        expect((await page.request.post('/api/auth/password', { headers: ORIGIN, data: { currentPassword: E2E_PASSWORD, newPassword: NEW_PASSWORD } })).status()).toBe(400)
      }
    }
  } finally {
    await otherContext.close()
  }
})

test('Ustawienia: motyw ciemny — klasa na <html>, zapis i brak migania po przeładowaniu', async ({ page }, testInfo) => {
  await page.addInitScript(() => {
    // Zapisuje stan <html> w chwili, gdy parser dochodzi do #root — czyli przed pierwszym renderem Reacta.
    const observer = new MutationObserver(() => {
      if (document.getElementById('root')) {
        ;(window as unknown as Record<string, unknown>)['__darkAtRoot'] = document.documentElement.classList.contains('dark')
        observer.disconnect()
      }
    })
    observer.observe(document, { childList: true, subtree: true })
  })
  await page.goto('/settings')
  const html = page.locator('html')
  const group = page.getByRole('radiogroup', { name: 'Motyw aplikacji' })
  await expect(html).not.toHaveClass(/dark/)

  await group.getByRole('radio', { name: 'Ciemny' }).click()
  await expect(html).toHaveClass(/dark/)
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#121413')
  expect(await page.evaluate(() => localStorage.getItem('ht-theme'))).toBe('dark')
  if (testInfo.project.name === 'mobile') await shot(page, testInfo, 'settings-dark')

  await page.reload()
  await expect(group.getByRole('radio', { name: 'Ciemny' })).toBeChecked()
  expect(await page.evaluate(() => (window as unknown as Record<string, unknown>)['__darkAtRoot'])).toBe(true)

  await group.getByRole('radio', { name: 'Jasny' }).click()
  await expect(html).not.toHaveClass(/dark/)
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#F6F5F1')
  await page.reload()
  expect(await page.evaluate(() => (window as unknown as Record<string, unknown>)['__darkAtRoot'])).toBe(false)

  // „Systemowy” podąża za ustawieniem przeglądarki.
  await page.emulateMedia({ colorScheme: 'dark' })
  await group.getByRole('radio', { name: 'Systemowy' }).click()
  await expect(html).toHaveClass(/dark/)
  await page.emulateMedia({ colorScheme: 'light' })
  await expect(html).not.toHaveClass(/dark/)
})

test('Ustawienia: brak dostępu do localStorage nie psuje motywu', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('denied', 'SecurityError')
      },
    })
  })
  await page.context().clearCookies()
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/login')
  await expect(page.locator('html')).toHaveClass(/dark/)
  await expect(page.getByRole('heading', { name: 'Logowanie' })).toBeVisible()
})

test('Motyw ciemny: ekran Dziś', async ({ page }, testInfo) => {
  await clearActiveHabits(page)
  await clearTasks(page)
  await seedHabit(page, { name: testName(testInfo, 'Czytanie') })
  await seedHabit(page, { name: testName(testInfo, 'Woda'), type: 'quantity' })
  await seedTask(page, { title: testName(testInfo, 'Zadanie na dziś'), date: warsawToday() })
  await seedTask(page, { title: testName(testInfo, 'Zrobione zadanie'), date: warsawToday(), done: true })
  await page.evaluate(() => localStorage.setItem('ht-theme', 'dark'))
  await page.goto('/today')
  await expect(page.locator('html')).toHaveClass(/dark/)
  await expect(page.getByRole('heading', { name: 'Dziś', level: 1 })).toBeVisible()
  await expect(page.getByText(testName(testInfo, 'Zadanie na dziś'))).toBeVisible()
  if (testInfo.project.name === 'mobile') await shot(page, testInfo, 'today-dark')
  await clearActiveHabits(page)
  await clearTasks(page)
})

test('Ustawienia: eksport danych pobiera plik JSON bez sekretów', async ({ page }, testInfo) => {
  await clearActiveHabits(page)
  const name = testName(testInfo, 'Nawyk eksportowy')
  await seedHabit(page, { name })
  await page.goto('/settings')
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Pobierz dane (JSON)' }).click()])
  expect(download.suggestedFilename()).toBe(`habit-tracker-${warsawToday()}.json`)
  const path = await download.path()
  const { readFile } = await import('node:fs/promises')
  const text = await readFile(path, 'utf8')
  const data = JSON.parse(text) as Record<string, unknown[]>
  expect(JSON.stringify(data['habits'])).toContain(name)
  for (const key of ['habits', 'habitLogs', 'tasks', 'goals', 'journal', 'projects', 'milestones']) expect(Array.isArray(data[key]), key).toBe(true)
  for (const secret of ['password_hash', 'pbkdf2', 'ics_token', 'webauthn_user_id', 'p256dh']) expect(text).not.toContain(secret)
  await expect(page.getByText(/^Pobrano plik habit-tracker-/)).toBeVisible()
  await clearActiveHabits(page)
})

test('Ustawienia: błąd eksportu pokazuje komunikat, a przycisk wraca do stanu aktywnego', async ({ page }) => {
  await page.route('**/api/export?*', (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":{"code":"INTERNAL","message":"Błąd"}}' }))
  await page.goto('/settings')
  const button = page.getByRole('button', { name: 'Pobierz dane (JSON)' })
  await button.click()
  await expect(page.getByText('Nie udało się pobrać danych, spróbuj ponownie.')).toBeVisible()
  await expect(button).toBeEnabled()
})
