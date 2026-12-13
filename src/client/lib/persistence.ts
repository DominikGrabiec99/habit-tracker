import type { PersistQueryClientOptions } from '@tanstack/react-query-persist-client'
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister'
import { del, get, set } from 'idb-keyval'
import { shouldPersistQuery } from './persistWhitelist'

/** Cache zapytań trzymamy w IndexedDB do 7 dni (odczyt offline). */
export const PERSIST_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000
const PERSIST_KEY = 'ht-query-cache'
const THROTTLE_MS = 1000
/** Gdy true, zapisy do IndexedDB są pomijane (trwa czyszczenie po wylogowaniu). */
let writesBlocked = false

const persister = createAsyncStoragePersister({
  key: PERSIST_KEY,
  throttleTime: THROTTLE_MS,
  storage: {
    getItem: (key) => get<string>(key).then((v) => v ?? null),
    setItem: async (key, value) => {
      if (!writesBlocked) await set(key, value)
    },
    removeItem: (key) => del(key),
  },
})

export const persistOptions: Omit<PersistQueryClientOptions, 'queryClient'> = {
  persister,
  maxAge: PERSIST_MAX_AGE_MS,
  // Nowy build = świeży cache (kształt danych mógł się zmienić).
  buster: __APP_VERSION__,
  dehydrateOptions: {
    shouldDehydrateQuery: (query) => query.state.status === 'success' && shouldPersistQuery(query.queryKey),
    // Mutacji nie persystujemy (odhaczenia offline nie są kolejkowane).
    shouldDehydrateMutation: () => false,
  },
}

/**
 * Usuwa zapisany cache (wylogowanie / wygasła sesja). Najpierw blokujemy zapisy i od razu usuwamy klienta —
 * przeładowanie tuż po wylogowaniu nie odtworzy danych. Blokada trwa jeszcze jedno okno `throttleTime`,
 * żeby oczekujący (opóźniony) zapis ze starymi danymi nie nadpisał czyszczenia; po oknie usuwamy jeszcze raz
 * na wypadek zapisu, który zdążył przejść przez blokadę tuż przed jej założeniem.
 */
export async function clearPersistedCache(): Promise<void> {
  writesBlocked = true
  try {
    await persister.removeClient()
    await new Promise((resolve) => setTimeout(resolve, THROTTLE_MS + 100))
    await persister.removeClient()
  } catch {
    // IndexedDB niedostępne — nie ma czego czyścić.
  } finally {
    writesBlocked = false
  }
}
