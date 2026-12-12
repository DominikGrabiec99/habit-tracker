import { isApiError } from '@/client/lib/api'

/** Błąd serwera → `{ pole: komunikat }` do formularzy (offline → komunikat ogólny). */
export function formErrorsFrom(error: unknown): Partial<Record<string, string>> {
  if (!isApiError(error)) return {}
  if (error.isNetwork) return { form: 'Brak połączenia z internetem. Spróbuj ponownie.' }
  return { [error.field ?? 'form']: error.message }
}
