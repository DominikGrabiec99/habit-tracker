import { E2E_PASSWORD, E2E_SETUP_CODE, expect, test } from './fixtures'

// Smoke test: świeża baza e2e + SETUP_CODE dociera do Workera.
test('świeża instancja przekierowuje na /setup i przyjmuje kod e2e', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveURL(/\/setup$/)
  await expect(page.getByRole('heading', { name: 'Konfiguracja' })).toBeVisible()

  await page.getByLabel('Kod konfiguracji').fill(E2E_SETUP_CODE)
  await page.getByLabel('Hasło', { exact: true }).fill(E2E_PASSWORD)
  await page.getByLabel('Powtórz hasło').fill(E2E_PASSWORD)
  await page.getByRole('button', { name: 'Utwórz konto' }).click()

  await expect(page.getByRole('heading', { name: 'Klucz dostępu' })).toBeVisible()
})
