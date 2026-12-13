import { expect, type Locator, type Page } from '@playwright/test'

export const MSG_SAVE_FAILED = 'Nie udało się zapisać, spróbuj ponownie.'
export const MSG_OFFLINE = 'Brak połączenia — nie zapisano zmian.'

/** Minimalna wysokość i szerokość celu dotyku (CLAUDE.md: 44 px). */
export async function expectTouchTarget(locator: Locator, label: string): Promise<void> {
  const box = await locator.boundingBox()
  expect(box, label).not.toBeNull()
  expect(box!.height, `${label} wysokość`).toBeGreaterThanOrEqual(43.5)
  expect(box!.width, `${label} szerokość`).toBeGreaterThanOrEqual(43.5)
}

/** Pasek „Postęp dnia” na ekranie Dziś. */
export function dayProgress(page: Page) {
  return page.getByRole('region', { name: 'Postęp dnia' })
}

export function top3(page: Page) {
  return page.getByRole('region', { name: 'Top 3 na dziś' })
}

/** Główny przycisk karty tak/nie (nie „Więcej opcji: …”). */
export function boolCard(page: Page, name: string) {
  return page.getByRole('button', { name: new RegExp(`^${name}(,|$)`) })
}

/** Wiersz listy z danym tytułem. */
export function listRow(page: Page, title: string) {
  return page.getByRole('listitem').filter({ hasText: title })
}
