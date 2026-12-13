import { z } from 'zod'
import { pluralPl } from './plural'
import { timeSchema } from './schemas/common'

const slotSchema = z.object({ enabled: z.boolean(), time: timeSchema })

/** Ustawienia powiadomień (jeden klucz w tabeli `settings`). Godziny w Europe/Warsaw. */
export const notificationSettingsSchema = z.object({
  morning: slotSchema,
  evening: slotSchema,
  weekly: slotSchema,
  /** Przypomnienia nawyków — godzinę ustawia się przy nawyku (`reminder_time`). */
  habits: z.object({ enabled: z.boolean() }),
})
export type NotificationSettings = z.infer<typeof notificationSettingsSchema>

export const NOTIFICATION_SETTINGS_KEY = 'notifications'

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  morning: { enabled: true, time: '07:30' },
  evening: { enabled: true, time: '21:00' },
  weekly: { enabled: true, time: '19:00' },
  habits: { enabled: true },
}

/** Odczyt z JSON-a w bazie; uszkodzone/brakujące pola wracają do wartości domyślnych. */
export function parseNotificationSettings(raw: string | undefined): NotificationSettings {
  if (!raw) return DEFAULT_NOTIFICATION_SETTINGS
  try {
    const result = notificationSettingsSchema.safeParse(JSON.parse(raw))
    return result.success ? result.data : DEFAULT_NOTIFICATION_SETTINGS
  } catch {
    return DEFAULT_NOTIFICATION_SETTINGS
  }
}

export const NOTIFICATION_WINDOW_MINUTES = 15

export function pluralTasks(n: number): string {
  return `${n} ${pluralPl(n, 'zadanie', 'zadania', 'zadań')}`
}

export type PushPayload = {
  title: string
  body: string
  url: string
  tag?: string
}
