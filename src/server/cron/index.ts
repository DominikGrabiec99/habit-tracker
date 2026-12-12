import { getDb, type Db } from '@/db/client'
import {
  claimPushLogQuery,
  countOpenTasksForDayQuery,
  habitsWithReminderInWindowQuery,
  listSubscriptionsQuery,
  prunePushLogQuery,
} from '@/db/queries/push'
import { activeLogsInRangeQuery } from '@/db/queries/habitLogs'
import { settingsQuery } from '@/db/queries/settings'
import { addDays, nowIso, startOfWeek, weekdayIndex } from '@/shared/date'
import { isHabitDueToday } from '@/shared/habits'
import { NOTIFICATION_SETTINGS_KEY, parseNotificationSettings, pluralTasks, type PushPayload } from '@/shared/notifications'
import type { Env } from '../env'
import { staleThrottleQuery } from '../lib/throttle'
import { createSender, vapidFromEnv } from '../push/send'
import { inWindow, windowFor } from './window'

type Kind = 'habit' | 'morning' | 'evening' | 'weekly'

export interface CronSummary {
  /** Liczba wysłanych powiadomień (zdarzeń, nie urządzeń). */
  notifications: number
}

/**
 * Handler crona (co 15 minut, UTC). Wylicza okno czasu Warszawy i wysyła należne powiadomienia.
 * Idempotencja: wiersz w `push_log` rezerwowany PRZED wysyłką (at-most-once) — ponowne uruchomienie
 * w tym samym oknie niczego nie powtarza.
 * DST: okno liczone jest w czasie Warszawy; w dniu zmiany na czas letni doba nie ma godziny 02:00–02:59,
 * więc przypomnienia ustawione na ten przedział tego dnia nie zostaną wysłane.
 */
export async function runScheduled(env: Env, now: Date = new Date()): Promise<CronSummary> {
  const summary: CronSummary = { notifications: 0 }
  const db = getDb(env.DB)
  const win = windowFor(now)
  // Pierwsze okno doby: sprzątanie wygasłych wpisów throttle (niezależnie od konfiguracji push).
  if (win.fromMinutes === 0) await staleThrottleQuery(db, now.getTime())
  const vapid = vapidFromEnv(env)
  if (!vapid) return summary
  const [subs, settingRows] = await db.batch([listSubscriptionsQuery(db), settingsQuery(db, [NOTIFICATION_SETTINGS_KEY])])
  // Pierwsze okno doby: sprzątanie dziennika sprzed tygodnia.
  if (win.fromMinutes === 0) await prunePushLogQuery(db, addDays(win.day, -7))
  if (subs.length === 0) return summary

  const settings = parseNotificationSettings(settingRows[0]?.value)
  const send = createSender(db, vapid, subs)
  const claim = async (kind: Kind, habitId = 0) => (await claimPushLogQuery(db, kind, win.day, habitId, nowIso(now))).length > 0
  const notify = async (kind: Kind, habitId: number, payload: PushPayload) => {
    if (!(await claim(kind, habitId))) return
    await send(payload)
    summary.notifications++
  }

  try {
    if (settings.morning.enabled && inWindow(settings.morning.time, win)) {
      const [row] = await countOpenTasksForDayQuery(db, win.day)
      const n = Number(row?.n ?? 0)
      await notify('morning', 0, {
        title: 'Habit Tracker',
        body: n > 0 ? `Zaplanuj dzień — ${pluralTasks(n)} na dziś` : 'Zaplanuj dzień — nie masz jeszcze zadań na dziś',
        url: '/today',
        tag: 'morning',
      })
    }
    if (settings.evening.enabled && inWindow(settings.evening.time, win)) {
      await notify('evening', 0, { title: 'Habit Tracker', body: 'Podsumuj dzień', url: '/today?summary=1', tag: 'evening' })
    }
    if (settings.weekly.enabled && weekdayIndex(win.day) === 6 && inWindow(settings.weekly.time, win)) {
      await notify('weekly', 0, { title: 'Habit Tracker', body: 'Czas na przegląd tygodnia', url: '/review', tag: 'weekly' })
    }
    if (settings.habits.enabled) await habitReminders(db, win, notify)
  } finally {
    // Jeden batch ze stanem subskrypcji (sukces/porażka/usunięcie) na cały przebieg —
    // także gdy coś po drodze rzuci wyjątek, żeby nie zgubić usunięć 404/410.
    await send.flush()
  }
  return summary
}

async function habitReminders(
  db: Db,
  win: ReturnType<typeof windowFor>,
  notify: (kind: Kind, habitId: number, payload: PushPayload) => Promise<void>,
): Promise<void> {
  const candidates = await habitsWithReminderInWindowQuery(db, win.from, win.to)
  if (candidates.length === 0) return
  const logs = await activeLogsInRangeQuery(db, startOfWeek(win.day), win.day)
  const dow = weekdayIndex(win.day)
  for (const habit of candidates) {
    const own = logs.filter((l) => l.habitId === habit.id)
    // Dzisiejszy wpis (jakikolwiek status) = nic nie przypominamy.
    if (own.some((l) => l.date === win.day)) continue
    const weekDone = own.filter((l) => l.status === 'done' && l.date < win.day).length
    if (!isHabitDueToday(habit, dow, weekDone)) continue
    await notify('habit', habit.id, {
      title: 'Habit Tracker',
      body: `${habit.name} — czas na nawyk`,
      url: '/today',
      tag: `habit-${habit.id}`,
    })
  }
}
