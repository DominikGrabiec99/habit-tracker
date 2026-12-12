import { test as base, expect, type BrowserContext, type Page, type TestInfo } from '@playwright/test'
import { E2E_PASSWORD } from './constants'

export { E2E_PASSWORD, E2E_SETUP_CODE } from './constants'
export const test = base
export { expect }

/** Wirtualny autentykator WebAuthn (CDP) – tylko Chromium. Zwraca id autentykatora. */
export async function addVirtualAuthenticator(context: BrowserContext, page: Page): Promise<string> {
  const cdp = await context.newCDPSession(page)
  await cdp.send('WebAuthn.enable')
  const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  })
  return authenticatorId
}

/** Zrzut ekranu do porównania z makietami: tests/e2e/screenshots/<projekt>-<nazwa>.png */
export async function shot(page: Page, testInfo: TestInfo, name: string): Promise<void> {
  await page.screenshot({
    path: `tests/e2e/screenshots/${testInfo.project.name}-${name}.png`,
    fullPage: false,
    animations: 'disabled',
  })
}

/** Logowanie hasłem przez UI; kończy się na /today (lub podanym adresie). */
export async function loginWithPassword(page: Page, expectedUrl: RegExp = /\/today$/): Promise<void> {
  await page.goto('/login')
  await page.getByLabel('Hasło', { exact: true }).fill(E2E_PASSWORD)
  await page.getByRole('button', { name: 'Zaloguj się' }).click()
  await expect(page).toHaveURL(expectedUrl)
}

/** Nazwa danych testowych unikalna dla projektu (baza e2e jest wspólna): `base` w `mobile`, `base desktop` w `desktop`. */
export function testName(testInfo: TestInfo, base: string): string {
  return testInfo.project.name === 'desktop' ? `${base} desktop` : base
}
