import { NOTIFICATION_WINDOW_MINUTES } from '@/shared/notifications'
import { nowTimeInWarsaw, todayInWarsaw } from '@/shared/date'

export interface CronWindow {
  /** Dzień w Europe/Warsaw (YYYY-MM-DD). */
  day: string
  /** Początek okna „HH:MM” (włącznie) i koniec (wyłącznie; „24:00” dla ostatniego okna doby). */
  from: string
  to: string
  fromMinutes: number
}

const pad = (n: number) => String(n).padStart(2, '0')
const clock = (minutes: number) => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`

/** 15-minutowe okno czasu Warszawy (z DST), w którym leży `now`. Crony chodzą w UTC — tu przeliczamy. */
export function windowFor(now: Date): CronWindow {
  const [h, m] = nowTimeInWarsaw(now).split(':').map(Number)
  const minutes = (h ?? 0) * 60 + (m ?? 0)
  const fromMinutes = Math.floor(minutes / NOTIFICATION_WINDOW_MINUTES) * NOTIFICATION_WINDOW_MINUTES
  return { day: todayInWarsaw(now), from: clock(fromMinutes), to: clock(fromMinutes + NOTIFICATION_WINDOW_MINUTES), fromMinutes }
}

/** Czy godzina „HH:MM” wypada w oknie. */
export function inWindow(time: string, window: CronWindow): boolean {
  return time >= window.from && time < window.to
}
