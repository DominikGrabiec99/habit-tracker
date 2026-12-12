import { z } from 'zod'

const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Podaj godzinę w formacie GG:MM.')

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
  if (n === 1) return '1 zadanie'
  const last = n % 10
  const lastTwo = n % 100
  if (last >= 2 && last <= 4 && !(lastTwo >= 12 && lastTwo <= 14)) return `${n} zadania`
  return `${n} zadań`
}

export type PushPayload = {
  title: string
  body: string
  url: string
  tag?: string
}
