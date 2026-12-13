import { addVirtualAuthenticator, E2E_PASSWORD, E2E_SETUP_CODE, expect, shot, test } from './fixtures'


// Przed właściwą konfiguracją (konto jeszcze nie istnieje): bez WebAuthn karta „Krok 2” w ogóle się nie pokazuje.
test('bez obsługi WebAuthn formularz konfiguracji nie obiecuje klucza dostępu', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'PublicKeyCredential', { value: undefined, configurable: true })
  })
  await page.goto('/setup')
  await expect(page.getByRole('heading', { name: 'Konfiguracja konta' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Utwórz konto' })).toBeVisible()
  await expect(page.getByText('Krok 2: klucz dostępu (opcjonalnie)')).toHaveCount(0)
  await expect(page.getByText('Face ID')).toHaveCount(0)
})

// Konfiguracja konta jest jednorazowa, więc cały przepływ to jeden test z krokami.
// Zostawia w bazie konto z hasłem E2E_PASSWORD i jednym kluczem dostępu.
test('konfiguracja → klucz dostępu → Dziś → wylogowanie → logowanie kluczem', async ({ page, context }, testInfo) => {
  await addVirtualAuthenticator(context, page)

  await test.step('świeża instancja przekierowuje na /setup', async () => {
    await page.goto('/')
    await expect(page).toHaveURL(/\/setup$/)
    await expect(page.getByRole('heading', { name: 'Konfiguracja konta' })).toBeVisible()
    await expect(page.getByText('Co najmniej 12 znaków')).toBeVisible()
    await expect(page.getByRole('progressbar', { name: 'Postęp konfiguracji' })).toHaveAttribute('aria-valuenow', '1')
    await expect(page.getByText('Krok 2: klucz dostępu (opcjonalnie)')).toBeVisible()
    // karta Face ID nie nakłada się na przycisk i mieści się w szerokości ekranu
    const card = await page.getByText('Krok 2: klucz dostępu (opcjonalnie)').boundingBox()
    const btn = await page.getByRole('button', { name: 'Utwórz konto' }).boundingBox()
    expect(card && btn && card.y + card.height <= btn.y).toBe(true)
    expect(await page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')).toBe(true)
    await shot(page, testInfo, 'setup-form')
  })

  const code = page.getByLabel('Kod konfiguracji')
  const password = page.getByLabel('Hasło', { exact: true })
  const confirm = page.getByLabel('Powtórz hasło')
  const submit = page.getByRole('button', { name: 'Utwórz konto' })

  await test.step('walidacja na żywo: licznik, za krótkie po opuszczeniu pola, niezgodność przy powtórzeniu', async () => {
    await password.fill('krotkie')
    await expect(password).toHaveAccessibleDescription(/Co najmniej 12 znaków · 7\/12/)
    await password.blur()
    await expect(password).toHaveAttribute('aria-invalid', 'true')
    await expect(password).toHaveAccessibleDescription(/co najmniej 12 znaków \(masz 7\)/)
    await password.fill(E2E_PASSWORD)
    await expect(password).not.toHaveAttribute('aria-invalid', 'true')
    await confirm.fill(`${E2E_PASSWORD}x`)
    await expect(confirm).toHaveAttribute('aria-invalid', 'true')
    await expect(confirm).toHaveAccessibleDescription(/Hasła nie są takie same\./)
    await confirm.fill(E2E_PASSWORD)
    await expect(confirm).toHaveAccessibleDescription(/Hasła są takie same\./)
    await password.fill('')
    await confirm.fill('')
  })

  await test.step('za krótkie hasło → komunikat przy polu', async () => {
    await code.fill(E2E_SETUP_CODE)
    await password.fill('krotkie')
    await confirm.fill('krotkie')
    await submit.click()
    await expect(password).toHaveAccessibleDescription(/Hasło musi mieć co najmniej 12 znaków/)
    await expect(password).toHaveAttribute('aria-invalid', 'true')
    await shot(page, testInfo, 'setup-error')
  })

  await test.step('niezgodne hasła → komunikat przy polu', async () => {
    await password.fill(E2E_PASSWORD)
    await confirm.fill(`${E2E_PASSWORD}-inne`)
    await submit.click()
    await expect(confirm).toHaveAccessibleDescription(/Hasła nie są takie same\./)
  })

  await test.step('zły kod → komunikat przy polu kodu, formularz zostaje', async () => {
    await confirm.fill(E2E_PASSWORD)
    await code.fill('zly-kod-konfiguracji')
    await submit.click()
    await expect(code).toHaveAccessibleDescription(/Nieprawidłowy kod konfiguracji\./)
    await expect(page).toHaveURL(/\/setup$/)
    await expect(submit).toBeEnabled()
  })

  await test.step('poprawne dane → krok klucza dostępu', async () => {
    await code.fill(E2E_SETUP_CODE)
    await submit.click()
    await expect(page.getByRole('heading', { name: 'Klucz dostępu' })).toBeVisible()
    await expect(page.getByRole('progressbar', { name: 'Postęp konfiguracji' })).toHaveAttribute('aria-valuenow', '2')
    await shot(page, testInfo, 'setup-passkey')
  })

  await test.step('dodanie klucza → /today', async () => {
    await page.getByRole('button', { name: 'Dodaj klucz dostępu' }).click()
    await expect(page).toHaveURL(/\/today$/)
    await expect(page.getByRole('heading', { name: 'Dziś', level: 1 })).toBeVisible()
    await expect(page.getByText('Klucz dostępu dodany.')).toBeVisible()
    await shot(page, testInfo, 'today-after-setup')
  })

  await test.step('Więcej → Ustawienia → Wyloguj (z potwierdzeniem)', async () => {
    const nav = page.getByRole('navigation', { name: 'Nawigacja główna' })
    await nav.getByRole('link', { name: 'Więcej' }).click()
    await page.getByRole('navigation', { name: 'Więcej' }).getByRole('link', { name: 'Ustawienia' }).click()
    await expect(page.getByRole('heading', { name: 'Ustawienia', level: 1 })).toBeVisible()
    await expect(page.getByText('Masz już dodany klucz dostępu.')).toBeVisible()
    await shot(page, testInfo, 'settings')

    await page.getByRole('button', { name: 'Wyloguj', exact: true }).click()
    await expect(page.getByText('Na pewno chcesz się wylogować z tego urządzenia?')).toBeVisible()
    await shot(page, testInfo, 'settings-logout-confirm')
    await page.getByRole('alertdialog').getByRole('button', { name: 'Wyloguj', exact: true }).click()
    await expect(page).toHaveURL(/\/login/)
    await expect(page.getByRole('heading', { name: 'Logowanie' })).toBeVisible()
    await shot(page, testInfo, 'login')
  })

  await test.step('po wylogowaniu /today wymaga logowania', async () => {
    await page.goto('/today')
    await expect(page).toHaveURL(/\/login\?redirect=%2Ftoday$/)
  })

  await test.step('logowanie kluczem dostępu → /today', async () => {
    await page.getByRole('button', { name: 'Zaloguj kluczem dostępu' }).click()
    await expect(page).toHaveURL(/\/today$/)
    await expect(page.getByRole('heading', { name: 'Dziś', level: 1 })).toBeVisible()
  })

  await test.step('/setup po konfiguracji przekierowuje (zalogowany → /today)', async () => {
    await page.goto('/setup')
    await expect(page).toHaveURL(/\/today$/)
  })

  await test.step('/setup po konfiguracji przekierowuje (niezalogowany → /login)', async () => {
    await context.clearCookies()
    await page.goto('/setup')
    await expect(page).toHaveURL(/\/login/)
    await expect(page.getByRole('heading', { name: 'Logowanie' })).toBeVisible()
  })
})
