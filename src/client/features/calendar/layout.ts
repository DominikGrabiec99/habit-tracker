// Czysta logika układu kalendarza (bez React): pozycje bloków, nakładanie, zakresy, siatka miesiąca.
import { addDays, startOfWeek } from '@/client/lib/date'

export type CalendarView = 'day' | 'week' | 'month'

export const GRID_START_HOUR = 6
/** Siatka pokazuje godziny 06:00–23:00, czyli kończy się o 24:00. */
export const GRID_END_HOUR = 24
export const GRID_START_MIN = GRID_START_HOUR * 60
export const GRID_END_MIN = GRID_END_HOUR * 60
export const HOUR_HEIGHT = 56
export const PX_PER_MIN = HOUR_HEIGHT / 60
export const GRID_HEIGHT = (GRID_END_MIN - GRID_START_MIN) * PX_PER_MIN
/** Zadanie bez czasu trwania zajmuje 30 minut. */
export const DEFAULT_DURATION_MIN = 30
/** Najmniejsza wysokość bloku (min), żeby krótkie zadanie dało się dotknąć i przeczytać. */
export const MIN_VISUAL_MIN = 25
export const DRAG_STEP_MIN = 15
export const QUICK_ADD_STEP_MIN = 30

export function timeToMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number)
  return (h ?? 0) * 60 + (m ?? 0)
}

export function minutesToTime(minutes: number): string {
  const m = Math.max(0, Math.min(1439, Math.round(minutes)))
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

export function snapMinutes(minutes: number, step: number, mode: 'round' | 'floor' = 'round'): number {
  return (mode === 'floor' ? Math.floor(minutes / step) : Math.round(minutes / step)) * step
}

/** Odległość od góry siatki (px) → minuty od północy. */
export function offsetToMinutes(offsetPx: number): number {
  return GRID_START_MIN + offsetPx / PX_PER_MIN
}

export function minutesToOffset(minutes: number): number {
  return (minutes - GRID_START_MIN) * PX_PER_MIN
}

/** Początek zadania po przeciągnięciu: krok 15 min, w granicach siatki (z zapasem na ostatni krok). */
export function clampStart(minutes: number): number {
  return Math.max(GRID_START_MIN, Math.min(GRID_END_MIN - DRAG_STEP_MIN, snapMinutes(minutes, DRAG_STEP_MIN)))
}

export interface TimedLike {
  id: number
  startTime: string | null
  durationMin: number | null
}

export interface BlockLayout<T extends TimedLike> {
  task: T
  startMin: number
  endMin: number
  /** Pozycja i wysokość w px względem góry siatki. */
  top: number
  height: number
  /** Kolumna w klastrze nakładających się bloków i liczba kolumn tego klastra. */
  column: number
  columns: number
}

/** Rzeczywisty przedział zadania (min od północy); domyślnie 30 min. */
export function taskInterval(task: TimedLike): { start: number; end: number } {
  const start = timeToMinutes(task.startTime ?? '00:00')
  return { start, end: start + (task.durationMin ?? DEFAULT_DURATION_MIN) }
}

/** Układa bloki jednego dnia: pozycje z godziny i czasu trwania, nakładające się dzielą szerokość kolumny. */
export function layoutBlocks<T extends TimedLike>(tasks: readonly T[]): BlockLayout<T>[] {
  const items = tasks
    .filter((t) => t.startTime !== null)
    .map((task) => {
      const { start, end } = taskInterval(task)
      const startMin = Math.max(GRID_START_MIN, Math.min(start, GRID_END_MIN - MIN_VISUAL_MIN))
      const endMin = Math.min(GRID_END_MIN, Math.max(end, startMin + MIN_VISUAL_MIN))
      return { task, startMin, endMin, column: 0, columns: 1 }
    })
    .sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin || a.task.id - b.task.id)

  let cluster: typeof items = []
  let clusterEnd = -1
  const columnEnds: number[] = []
  const flush = () => {
    for (const item of cluster) item.columns = columnEnds.length
    cluster = []
    columnEnds.length = 0
  }
  for (const item of items) {
    if (cluster.length > 0 && item.startMin >= clusterEnd) flush()
    let column = columnEnds.findIndex((end) => end <= item.startMin)
    if (column === -1) column = columnEnds.length
    columnEnds[column] = item.endMin
    item.column = column
    cluster.push(item)
    clusterEnd = Math.max(clusterEnd, item.endMin)
  }
  flush()

  return items.map((i) => ({ ...i, top: minutesToOffset(i.startMin), height: (i.endMin - i.startMin) * PX_PER_MIN }))
}

/** Dni (YYYY-MM-DD) pn–nd tygodnia zawierającego `date`. */
export function weekDays(date: string): string[] {
  const monday = startOfWeek(date)
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i))
}

export interface MonthCell {
  day: string
  inMonth: boolean
}

/** Siatka miesiąca 6 × 7 od poniedziałku tygodnia, w którym wypada 1. dzień miesiąca. */
export function monthGrid(date: string): MonthCell[] {
  const first = `${date.slice(0, 7)}-01`
  const start = startOfWeek(first)
  return Array.from({ length: 42 }, (_, i) => {
    const day = addDays(start, i)
    return { day, inMonth: day.slice(0, 7) === first.slice(0, 7) }
  })
}

/** Zakres danych do pobrania dla widoku. */
export function rangeFor(view: CalendarView, date: string): { from: string; to: string } {
  if (view === 'day') return { from: date, to: date }
  if (view === 'week') {
    const monday = startOfWeek(date)
    return { from: monday, to: addDays(monday, 6) }
  }
  const grid = monthGrid(date)
  return { from: grid[0]?.day ?? date, to: grid[41]?.day ?? date }
}

/** Przesunięcie o jeden okres: dzień, tydzień albo miesiąc (miesiąc → 1. dzień sąsiedniego miesiąca). */
export function shiftDate(view: CalendarView, date: string, delta: -1 | 1): string {
  if (view === 'day') return addDays(date, delta)
  if (view === 'week') return addDays(date, delta * 7)
  let year = Number(date.slice(0, 4))
  let month = Number(date.slice(5, 7)) + delta
  if (month < 1) {
    month = 12
    year -= 1
  } else if (month > 12) {
    month = 1
    year += 1
  }
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-01`
}
