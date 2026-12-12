import { isApiError } from './api'

export const MSG_SAVE_FAILED = 'Nie udało się zapisać, spróbuj ponownie.'
export const MSG_OFFLINE = 'Brak połączenia — nie zapisano zmian.'

/** Komunikat dla nieudanego zapisu: offline vs. błąd serwera. */
export function saveErrorMessage(error: unknown): string {
  return isApiError(error) && error.isNetwork ? MSG_OFFLINE : MSG_SAVE_FAILED
}
