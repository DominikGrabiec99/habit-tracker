import { toast } from 'sonner'

export const UPDATE_EVENT = 'ht:update-available'
const UPDATE_TOAST_ID = 'sw-update'

/** Toast „Dostępna nowa wersja” z akcją „Odśwież” (`apply` aktywuje czekającego Service Workera). */
export function showUpdateToast(apply: () => void): void {
  toast('Dostępna nowa wersja', {
    id: UPDATE_TOAST_ID,
    duration: Infinity,
    action: { label: 'Odśwież', onClick: apply },
  })
}

/** Rejestruje Service Workera (tylko build produkcyjny; w `vite dev` SW jest wyłączony). */
export async function registerServiceWorker(): Promise<void> {
  // Szew testowy: e2e wywołuje zdarzenie, żeby sprawdzić wygląd toasta bez realnej nowej wersji.
  window.addEventListener(UPDATE_EVENT, () => showUpdateToast(() => window.location.reload()))
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  const { registerSW } = await import('virtual:pwa-register')
  const update = registerSW({
    onNeedRefresh: () => showUpdateToast(() => void update(true)),
  })
}
