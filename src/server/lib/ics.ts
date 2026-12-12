// Generator iCalendar (RFC 5545) — czyste funkcje, bez zależności. Zadania powtarzane: tylko istniejące wystąpienia (bez RRULE).
import { addDays, APP_TIME_ZONE } from '@/shared/date'

export interface IcsTask {
  id: number
  title: string
  notes: string | null
  /** YYYY-MM-DD (Europe/Warsaw). */
  date: string
  /** HH:MM albo null (zdarzenie całodniowe). */
  startTime: string | null
  durationMin: number | null
  status: 'todo' | 'done'
  /** ISO UTC. */
  updatedAt: string
}

export const ICS_DEFAULT_DURATION_MIN = 30
export const ICS_MAX_EVENTS = 1000
/** Notatki dłuższe niż tyle znaków są przycinane (wielkość pliku i limity klientów kalendarza). */
export const ICS_NOTES_MAX = 500

export function truncateNotes(notes: string): string {
  const chars = Array.from(notes)
  return chars.length <= ICS_NOTES_MAX ? notes : `${chars.slice(0, ICS_NOTES_MAX - 1).join('').trimEnd()}…`
}

/** Escapowanie wartości TEXT: `\`, `;`, `,` i nowe linie. */
export function escapeIcsText(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n|\r|\n/g, '\\n')
}

const encoder = new TextEncoder()
const MAX_OCTETS = 75

/** Zawija linię do 75 oktetów (UTF-8) — kontynuacja zaczyna się spacją; nie dzieli znaków wielobajtowych. */
export function foldIcsLine(line: string): string {
  if (line.length * 3 <= MAX_OCTETS || encoder.encode(line).length <= MAX_OCTETS) return line
  const parts: string[] = []
  let current = ''
  let bytes = 0
  let limit = MAX_OCTETS
  for (const char of line) {
    const size = encoder.encode(char).length
    if (bytes + size > limit) {
      parts.push(current)
      current = ''
      bytes = 0
      limit = MAX_OCTETS - 1 // spacja kontynuacji liczy się do limitu
    }
    current += char
    bytes += size
  }
  parts.push(current)
  return parts.join('\r\n ')
}

function compactDay(day: string): string {
  return day.replaceAll('-', '')
}

function compactLocal(day: string, minutes: number): string {
  const hh = String(Math.floor(minutes / 60)).padStart(2, '0')
  const mm = String(minutes % 60).padStart(2, '0')
  return `${compactDay(day)}T${hh}${mm}00`
}

function compactUtc(iso: string): string {
  return iso.replace(/[-:]/g, '').replace(/\.\d+/, '')
}

/** Europe/Warsaw: CET (+01:00) i CEST (+02:00), przełączanie w ostatnią niedzielę marca i października. */
export const VTIMEZONE_WARSAW = [
  'BEGIN:VTIMEZONE',
  `TZID:${APP_TIME_ZONE}`,
  'BEGIN:DAYLIGHT',
  'TZOFFSETFROM:+0100',
  'TZOFFSETTO:+0200',
  'TZNAME:CEST',
  'DTSTART:19700329T020000',
  'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU',
  'END:DAYLIGHT',
  'BEGIN:STANDARD',
  'TZOFFSETFROM:+0200',
  'TZOFFSETTO:+0100',
  'TZNAME:CET',
  'DTSTART:19701025T030000',
  'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU',
  'END:STANDARD',
  'END:VTIMEZONE',
]

export function eventLines(task: IcsTask): string[] {
  const summary = escapeIcsText(task.status === 'done' ? `✓ ${task.title}` : task.title)
  const lines = ['BEGIN:VEVENT', `UID:task-${task.id}@habit-tracker`, `DTSTAMP:${compactUtc(task.updatedAt)}`]
  if (task.startTime) {
    const [h, m] = task.startTime.split(':').map(Number)
    const start = (h ?? 0) * 60 + (m ?? 0)
    const end = start + (task.durationMin ?? ICS_DEFAULT_DURATION_MIN)
    const endDay = addDays(task.date, Math.floor(end / 1440))
    lines.push(
      `DTSTART;TZID=${APP_TIME_ZONE}:${compactLocal(task.date, start)}`,
      `DTEND;TZID=${APP_TIME_ZONE}:${compactLocal(endDay, end % 1440)}`,
    )
  } else {
    lines.push(`DTSTART;VALUE=DATE:${compactDay(task.date)}`, `DTEND;VALUE=DATE:${compactDay(addDays(task.date, 1))}`)
  }
  lines.push(`SUMMARY:${summary}`)
  if (task.notes) lines.push(`DESCRIPTION:${escapeIcsText(truncateNotes(task.notes))}`)
  lines.push('END:VEVENT')
  return lines
}

/** Pełny plik .ics (CRLF, linie zawinięte). */
export function buildIcs(tasks: readonly IcsTask[]): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Habit Tracker//PL',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Habit Tracker',
    `X-WR-TIMEZONE:${APP_TIME_ZONE}`,
    ...VTIMEZONE_WARSAW,
  ]
  for (const task of tasks) lines.push(...eventLines(task))
  lines.push('END:VCALENDAR')
  return lines.map(foldIcsLine).join('\r\n') + '\r\n'
}
