import { addDays, dayNumber, startOfWeek } from './date'

export const HABIT_ICONS = [
  'check',
  'dumbbell',
  'footprints',
  'droplet',
  'glass-water',
  'apple',
  'salad',
  'book-open',
  'brain',
  'moon',
  'bed-double',
  'sun',
  'pill',
  'leaf',
  'sprout',
  'pen-line',
  'languages',
  'code-xml',
  'heart',
  'cigarette-off',
  'bike',
  'waves',
  'mountain',
  'timer',
  'alarm-clock',
  'sunrise',
  'shower-head',
  'utensils',
  'carrot',
  'cup-soda',
  'candy-off',
  'wine-off',
  'phone-off',
  'tv',
  'music',
  'guitar',
  'palette',
  'camera',
  'graduation-cap',
  'notebook-pen',
  'wallet',
  'piggy-bank',
  'house',
  'brush-cleaning',
  'smile',
  'flower',
  'dog',
  'baby',
  'users',
  'hand-heart',
  'sparkles',
] as const
export type HabitIconKey = (typeof HABIT_ICONS)[number]

export const HABIT_COLORS = ['green', 'blue', 'teal', 'purple', 'pink', 'red', 'orange', 'graphite', 'amber', 'lime', 'emerald', 'cyan', 'indigo', 'violet', 'rose', 'brown'] as const
export type HabitColorKey = (typeof HABIT_COLORS)[number]

/** Jedna sekwencja emoji: piktogram (z wariantem, tonem skóry, tagami; łączony ZWJ), flaga albo keycap. */
const PICTOGRAPH = String.raw`\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?[\u{E0020}-\u{E007F}]*`
const SINGLE_EMOJI = new RegExp(String.raw`^(?:${PICTOGRAPH}(?:\u200D${PICTOGRAPH})*|\p{Regional_Indicator}{2}|[#*0-9]\uFE0F?\u20E3)$`, 'u')
/** Limit długości emoji (jednostki UTF-16) — mieści m.in. rodziny i pary z tonami skóry. */
const EMOJI_MAX_LENGTH = 16

export function isSingleEmoji(value: string): boolean {
  return value.length <= EMOJI_MAX_LENGTH && SINGLE_EMOJI.test(value)
}

const HEATMAP_WEEKS = 12
export const HEATMAP_DAYS = HEATMAP_WEEKS * 7
/** Ile dni wstecz (od dziś) można zapisać/poprawić wpis. */
export const LOG_BACKFILL_DAYS = 30
/** Okno liczenia serii na liście i na ekranie Dziś (szczegół liczy bez okna); dłuższe serie → `currentStreakCapped`. */
export const STREAK_WINDOW_DAYS = 120
export const MAX_ACTIVE_HABITS = 50
export const ALL_DAYS_MASK = 127

export type LogStatus = 'done' | 'partial' | 'skipped' | 'freeze'

export function daysToMask(days: readonly number[]): number {
  let mask = 0
  for (const d of days) mask |= 1 << d
  return mask
}

/** Maska dni należnych dla harmonogramu: `weekdays` → wybrane dni, pozostałe (daily, per_week) → wszystkie dni. */
export function scheduleToMask(schedule: { type: 'weekdays'; days: readonly number[] } | { type: 'daily' | 'per_week' }): number {
  return schedule.type === 'weekdays' ? daysToMask(schedule.days) : ALL_DAYS_MASK
}

export function maskToDays(mask: number): number[] {
  const days: number[] = []
  for (let i = 0; i < 7; i++) if ((mask >> i) & 1) days.push(i)
  return days
}

export function popcount7(mask: number): number {
  let n = 0
  for (let i = 0; i < 7; i++) n += (mask >> i) & 1
  return n
}

/** Czy `day` (YYYY-MM-DD) jest dniem należnym dla maski dni. */
export function isDueOn(day: string, mask: number): boolean {
  return ((mask >> (((dayNumber(day) % 7) + 7) % 7)) & 1) === 1
}

/** Liczba dni należnych (wg maski) o numerze <= `d` — odpowiednik SQL `ord(d, m)`. */
export function dueOrdinal(d: number, mask: number): number {
  const weeks = Math.floor(d / 7)
  const dow = ((d % 7) + 7) % 7
  return weeks * popcount7(mask) + popcount7(mask & ((2 << dow) - 1))
}

/** Liczba dni należnych w przedziale [from, to] (YYYY-MM-DD, włącznie). */
export function countDueDays(from: string, to: string, mask: number): number {
  const a = dayNumber(from)
  const b = dayNumber(to)
  if (b < a) return 0
  return dueOrdinal(b, mask) - dueOrdinal(a - 1, mask)
}

/** round do 3 miejsc — kroki ilościowe typu 0,1 nie mogą się rozjeżdżać (0.1 + 0.2). */
export function round3(value: number): number {
  return Math.round(value * 1000) / 1000
}

/** Pierwszy dzień (poniedziałek) okna heatmapy/%: 12 tygodni kończących się na bieżącym. */
export function heatmapFrom(today: string): string {
  return addDays(startOfWeek(today), -(HEATMAP_DAYS - 7))
}

/**
 * Czy nawyk jest dziś należny. `weekDone` = liczba „done” w tym tygodniu przed dzisiejszym dniem
 * (dla `per_week`); `dow` = 0 (pn) … 6 (nd).
 */
export function isHabitDueToday(
  habit: { scheduleType: 'daily' | 'weekdays' | 'per_week'; scheduleDays: number | null; perWeek: number | null },
  dow: number,
  weekDone: number,
): boolean {
  if (habit.scheduleType === 'per_week') return weekDone < (habit.perWeek ?? 1)
  return (((habit.scheduleDays ?? ALL_DAYS_MASK) >> dow) & 1) === 1
}
