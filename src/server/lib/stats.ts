import { addDays, dayNumber, startOfWeek, weekdayIndex } from '@/shared/date'
import { ALL_DAYS_MASK, countDueDays } from '@/shared/habits'
import type { StatsResponse } from '@/shared/schemas/stats'
import { effectiveEnd, percent, STATS_TOP_STREAKS, type Period, type StatsRange } from '@/shared/stats'

export interface StatsHabit {
  id: number
  name: string
  scheduleType: 'daily' | 'weekdays' | 'per_week'
  scheduleDays: number | null
  perWeek: number | null
  startDate: string
  type: 'bool' | 'quantity'
  target: number | null
  unit: string | null
}

export interface StatsInput {
  range: StatsRange
  period: Period
  prev: Period
  today: string
  habits: StatsHabit[]
  /** Sumy `done`/`freeze` na dniach należnych (nawyki dzienne i wybranych dni), z SQL. */
  perDay: { date: string; done: number; fr: number }[]
  /** Sumy `done`/`freeze` nawyków „X razy w tygodniu” per tydzień (nr = dni od 2000-01-03 / 7), z SQL. */
  perWeek: { habitId: number; w: number; done: number; fr: number }[]
  loggedToday: number[]
  /** Nawyki ilościowe: sumy wartości z SQL w okresie (bez „per_week”). */
  quantityTotals: { habitId: number; total: number; excl: number; todayLogged: number }[]
  streaks: { habitId: number; unit: 'days' | 'weeks'; length: number }[]
  tasks: { done: number; onTime: number; late: number; open: number }
  journal: { avgMood: number | null; avgEnergy: number | null; entries: number }
  moods: { date: string; mood: number }[]
}

interface Tally {
  done: number
  den: number
}

const add = (a: Tally, done: number, den: number) => {
  a.done += done
  a.den += den
}
const rateOf = (t: Tally) => percent(t.done, t.den)
const round1 = (n: number) => Math.round(n * 10) / 10

/** Pierwszy poniedziałek >= `day`. */
function firstMondayFrom(day: string): string {
  const monday = startOfWeek(day)
  return monday === day ? day : addDays(monday, 7)
}

/** Poniedziałki tygodni przypisanych do okresu (tydzień należy do okresu, w którym wypada jego poniedziałek). */
function mondaysIn(period: Period, today: string): string[] {
  const out: string[] = []
  const end = effectiveEnd(period, today)
  for (let m = firstMondayFrom(period.from); m <= end; m = addDays(m, 7)) out.push(m)
  return out
}

/** Zakres dat logów potrzebny do pokrycia tygodni (pn–nd) przypisanych do okresów prev + bieżącego. */
export function perWeekLogRange(prev: Period, cur: Period, today: string): { from: string; to: string } {
  const first = firstMondayFrom(prev.from)
  const lastMonday = mondaysIn(cur, today).at(-1) ?? first
  return { from: first, to: addDays(lastMonday, 6) }
}

/** Pojedyncze obliczenie statystyk z surowych agregatów SQL; czyste (bez I/O), więc testowalne. */
export function buildStats(input: StatsInput): StatsResponse {
  const { range, period, prev, today, habits } = input
  const daily = habits.filter((h) => h.scheduleType !== 'per_week')
  const weekly = habits.filter((h) => h.scheduleType === 'per_week')
  const logged = new Set(input.loggedToday)
  const perDay = new Map(input.perDay.map((r) => [r.date, r]))
  const dayCache = new Map<string, Tally & { rate: number | null }>()

  // Mianownik: dla każdego dnia tygodnia posortowane daty startu nawyków, które w ten dzień są należne.
  // Liczba należnych w dniu = liczba dat startu <= dzień (wyszukiwanie binarne), zamiast pętli po nawykach
  // dla każdego z ~730 dni (zmierzone: ~8 ms → <1 ms przy 50 nawykach; limit CPU Workera to 10 ms).
  const startsByDow: string[][] = Array.from({ length: 7 }, (_, dow) =>
    daily.filter((h) => (((h.scheduleDays ?? ALL_DAYS_MASK) >> dow) & 1) === 1).map((h) => h.startDate).sort(),
  )
  const dueOn = (day: string, dow: number): number => {
    const starts = startsByDow[dow] ?? []
    let lo = 0
    let hi = starts.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if ((starts[mid] ?? '') <= day) lo = mid + 1
      else hi = mid
    }
    return lo
  }

  /** Wynik dnia: done z SQL, mianownik = nawyki należne tego dnia − freeze; dziś tylko nawyki z wpisem. */
  const dayResult = (day: string) => {
    const cached = dayCache.get(day)
    if (cached) return cached
    const dow = weekdayIndex(day)
    let due = dueOn(day, dow)
    if (day === today) {
      for (const h of daily) {
        if (h.startDate <= day && (((h.scheduleDays ?? ALL_DAYS_MASK) >> dow) & 1) === 1 && !logged.has(h.id)) due--
      }
    }
    const row = perDay.get(day)
    const done = row?.done ?? 0
    const den = due - (row?.fr ?? 0)
    const result = { done: den > 0 ? done : 0, den: Math.max(den, 0), rate: den > 0 ? percent(done, den) : null }
    dayCache.set(day, result)
    return result
  }

  const weekIndex = (monday: string) => Math.floor(dayNumber(monday) / 7)
  // Tydzień startu liczony raz na nawyk (nie przy każdym z ~100 tygodni).
  const weeklyStartWeek = new Map(weekly.map((h) => [h.id, weekIndex(startOfWeek(h.startDate))]))
  const weekRows = new Map(input.perWeek.map((r) => [`${r.habitId}:${r.w}`, r]))
  /** Udział nawyku „X razy w tygodniu” w tygodniu: sloty = cel − freeze; w toku (lub tydzień startu) liczą się tylko zaliczone. */
  const weekTally = (monday: string): Tally => {
    const t: Tally = { done: 0, den: 0 }
    const w = weekIndex(monday)
    const ended = addDays(monday, 6) < today
    for (const h of weekly) {
      const sw = weeklyStartWeek.get(h.id) ?? 0
      if (w < sw) continue
      const row = weekRows.get(`${h.id}:${w}`)
      const slots = Math.max((h.perWeek ?? 1) - (row?.fr ?? 0), 0)
      const credit = Math.min(row?.done ?? 0, slots)
      add(t, credit, ended && w > sw ? slots : credit)
    }
    return t
  }

  const periodTally = (p: Period): Tally => {
    const t: Tally = { done: 0, den: 0 }
    const end = effectiveEnd(p, today)
    for (let d = p.from; d <= end; d = addDays(d, 1)) {
      const r = dayResult(d)
      add(t, r.done, r.den)
    }
    for (const m of mondaysIn(p, today)) {
      const w = weekTally(m)
      add(t, w.done, w.den)
    }
    return t
  }

  const cur = periodTally(period)
  const before = periodTally(prev)
  const rate = rateOf(cur)
  const prevRate = rateOf(before)

  // Realizacja wg dnia tygodnia (tylko nawyki dzienne i wybranych dni — „X razy w tygodniu” nie ma dnia).
  const byWeekday: Tally[] = Array.from({ length: 7 }, () => ({ done: 0, den: 0 }))
  const end = effectiveEnd(period, today)
  const series: { date: string; rate: number | null }[] = []
  const weekBuckets = new Map<string, Tally>()
  for (let d = period.from; d <= end; d = addDays(d, 1)) {
    const r = dayResult(d)
    const slot = byWeekday[weekdayIndex(d)]
    if (slot) add(slot, r.done, r.den)
    if (range === 'year') {
      const key = startOfWeek(d)
      const bucket = weekBuckets.get(key) ?? { done: 0, den: 0 }
      add(bucket, r.done, r.den)
      weekBuckets.set(key, bucket)
    } else {
      series.push({ date: d, rate: r.rate })
    }
  }
  if (range === 'year') {
    for (const m of mondaysIn(period, today)) {
      const w = weekTally(m)
      const bucket = weekBuckets.get(m) ?? { done: 0, den: 0 }
      add(bucket, w.done, w.den)
      weekBuckets.set(m, bucket)
    }
    for (const key of [...weekBuckets.keys()].sort()) series.push({ date: key, rate: rateOf(weekBuckets.get(key) ?? { done: 0, den: 0 }) })
  }

  // Nastrój a realizacja: dla dni z nastrojem 1–5 średnia dziennej realizacji.
  const moodDays = new Map<number, { days: number; rates: number[] }>()
  for (const m of input.moods) {
    const slot = moodDays.get(m.mood) ?? { days: 0, rates: [] }
    slot.days++
    const r = m.date <= today ? dayResult(m.date).rate : null
    if (r !== null) slot.rates.push(r)
    moodDays.set(m.mood, slot)
  }
  const byMood = [1, 2, 3, 4, 5].map((mood) => {
    const slot = moodDays.get(mood) ?? { days: 0, rates: [] }
    const avg = slot.rates.length === 0 ? null : Math.round(slot.rates.reduce((s, r) => s + r, 0) / slot.rates.length)
    return { mood, days: slot.days, avgRate: avg }
  })

  const names = new Map(habits.map((h) => [h.id, h.name]))
  const streaks = input.streaks
    .filter((s) => s.length > 0 && names.has(s.habitId))
    .sort((a, b) => (b.unit === 'weeks' ? b.length * 7 : b.length) - (a.unit === 'weeks' ? a.length * 7 : a.length) || a.habitId - b.habitId)
    .slice(0, STATS_TOP_STREAKS)
    .map((s) => ({ habitId: s.habitId, name: names.get(s.habitId) ?? '', unit: s.unit, length: s.length }))

  const totals = new Map(input.quantityTotals.map((r) => [r.habitId, r]))
  const quantity = habits.flatMap((h) => {
    if (h.type !== 'quantity' || h.target === null || h.scheduleType === 'per_week') return []
    const t = totals.get(h.id)
    // Dziś bez wpisu jeszcze trwa — nie liczy się jako 0.
    const to = effectiveEnd(period, today) === today && !t?.todayLogged ? addDays(today, -1) : effectiveEnd(period, today)
    const days = Math.max(countDueDays(h.startDate > period.from ? h.startDate : period.from, to, h.scheduleDays ?? ALL_DAYS_MASK) - (t?.excl ?? 0), 0)
    const average = days > 0 ? Math.round(((t?.total ?? 0) / days) * 1000) / 1000 : null
    return [{ habitId: h.id, name: h.name, unit: h.unit ?? '', target: h.target, average, percent: average === null ? null : percent(average, h.target), days }]
  })

  return {
    range,
    from: period.from,
    to: period.to,
    prevFrom: prev.from,
    prevTo: prev.to,
    hasData: rate !== null || input.tasks.done > 0 || input.journal.entries > 0,
    habits: { rate, prevRate, delta: rate !== null && prevRate !== null ? rate - prevRate : null },
    weekdays: byWeekday.map(rateOf),
    series: { unit: range === 'year' ? 'week' : 'day', points: series },
    tasks: input.tasks,
    streaks,
    quantity,
    mood: {
      avgMood: input.journal.avgMood === null ? null : round1(input.journal.avgMood),
      avgEnergy: input.journal.avgEnergy === null ? null : round1(input.journal.avgEnergy),
      entries: input.journal.entries,
      byMood,
    },
  }
}
