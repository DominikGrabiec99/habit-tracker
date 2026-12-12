import { ApiError } from '@/client/lib/api'
import { todayInWarsaw } from '@/client/lib/date'
import { ERROR_CODES } from '@/shared/api-error'

/** Pobiera `/api/export` i zapisuje jako `habit-tracker-YYYY-MM-DD.json`. Zwraca nazwę pliku. */
export async function downloadExport(): Promise<string> {
  let res: Response
  try {
    res = await fetch('/api/export', { credentials: 'same-origin' })
  } catch {
    throw new ApiError(0, ERROR_CODES.NETWORK, 'Brak połączenia z internetem.')
  }
  if (!res.ok) throw new ApiError(res.status, ERROR_CODES.INTERNAL, 'Nie udało się pobrać danych.')
  const blob = await res.blob()
  const filename = `habit-tracker-${todayInWarsaw()}.json`
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  // Zwolnienie po starcie pobierania.
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return filename
}
