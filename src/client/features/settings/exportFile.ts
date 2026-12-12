import { ApiError } from '@/client/lib/api'
import { todayInWarsaw } from '@/client/lib/date'
import { ERROR_CODES } from '@/shared/api-error'

async function fetchPart<T>(params: string): Promise<T> {
  let res: Response
  try {
    res = await fetch(`/api/export?${params}`, { credentials: 'same-origin' })
  } catch {
    throw new ApiError(0, ERROR_CODES.NETWORK, 'Brak połączenia z internetem.')
  }
  if (!res.ok) throw new ApiError(res.status, ERROR_CODES.INTERNAL, 'Nie udało się pobrać danych.')
  return (await res.json()) as T
}

/** Składa plik z porcji: `core` + historia nawyków stronicowana kursorem (limit CPU Workera). */
export async function collectExport(): Promise<Record<string, unknown>> {
  const core = await fetchPart<Record<string, unknown>>('part=core')
  const habitLogs: unknown[] = []
  let after: string | null = null
  do {
    const page: { items: unknown[]; next: string | null } = await fetchPart(after ? `part=habitLogs&after=${encodeURIComponent(after)}` : 'part=habitLogs')
    for (const item of page.items) habitLogs.push(item)
    after = page.next
  } while (after)
  return { app: 'habit-tracker', version: 1, exportedAt: new Date().toISOString(), ...core, habitLogs }
}

/** Pobiera eksport porcjami i zapisuje jako `habit-tracker-YYYY-MM-DD.json`. Zwraca nazwę pliku. */
export async function downloadExport(): Promise<string> {
  const blob = new Blob([JSON.stringify(await collectExport())], { type: 'application/json' })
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
