import { useLayoutEffect, useMemo, useRef, type MouseEvent } from 'react'
import { cn } from '@/client/lib/utils'
import type { TagDto, TaskDto } from '@/shared/schemas/tasks'
import { EventBlock } from './EventBlock'
import { toneFor } from './colors'
import { dayLabel, dayOfMonth, weekdayAbbr } from './format'
import {
  clampStart,
  GRID_END_HOUR,
  GRID_END_MIN,
  GRID_HEIGHT,
  GRID_START_HOUR,
  GRID_START_MIN,
  HOUR_HEIGHT,
  layoutBlocks,
  minutesToOffset,
  minutesToTime,
  offsetToMinutes,
  QUICK_ADD_STEP_MIN,
  snapMinutes,
  taskInterval,
  timeToMinutes,
} from './layout'
import { useBlockDrag } from './useBlockDrag'
import { useNowTime } from './useNowTime'

const HOURS = Array.from({ length: GRID_END_HOUR - GRID_START_HOUR }, (_, i) => GRID_START_HOUR + i)
const LINE_BACKGROUND = `repeating-linear-gradient(to bottom, transparent 0, transparent ${HOUR_HEIGHT - 1}px, var(--color-line) ${HOUR_HEIGHT - 1}px, var(--color-line) ${HOUR_HEIGHT}px)`

export interface TimeGridProps {
  /** Jeden dzień (widok dnia) albo 7 dni (tydzień). */
  days: string[]
  tasks: TaskDto[]
  tags: TagDto[]
  onOpenTask: (task: TaskDto) => void
  onEmptyClick: (day: string, startTime: string) => void
  onMoveTask: (task: TaskDto, day: string, startTime: string) => void
  /** Tylko tydzień: dotknięcie nagłówka dnia otwiera widok dnia. */
  onSelectDay?: (day: string) => void
}

/** Siatka godzinowa 06:00–23:00 dla jednego lub siedmiu dni; przewijana pionowo, nagłówki dni „przyklejone”. */
export function TimeGrid({ days, tasks, tags, onOpenTask, onEmptyClick, onMoveTask, onSelectDay }: TimeGridProps) {
  const now = useNowTime()
  const scrollRef = useRef<HTMLDivElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const compact = days.length > 1
  const todayIndex = days.indexOf(now.day)

  // Start: bieżąca godzina (gdy dzisiaj jest w zakresie), inaczej ok. 08:00.
  useLayoutEffect(() => {
    const scroller = scrollRef.current
    if (!scroller) return
    const target = todayIndex >= 0 ? timeToMinutes(now.time) - 60 : 8 * 60 - 30
    scroller.scrollTop = Math.max(0, minutesToOffset(Math.max(GRID_START_MIN, target)))
    // tylko przy montowaniu: później użytkownik przewija sam
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const columns = useMemo(
    () => days.map((day) => layoutBlocks(tasks.filter((t) => t.date === day && t.startTime !== null))),
    [days, tasks],
  )

  const { drag, onBlockPointerDown, shouldIgnoreClick } = useBlockDrag({
    bodyRef,
    scrollRef,
    dayCount: days.length,
    onDrop: (source, target) => {
      const task = tasks.find((t) => t.id === source.id)
      const day = days[target.dayIndex]
      if (task && day) onMoveTask(task, day, minutesToTime(target.startMin))
    },
  })
  const dragged = drag ? tasks.find((t) => t.id === drag.id) : undefined

  const emptyClick = (day: string) => (event: MouseEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return
    const rect = event.currentTarget.getBoundingClientRect()
    const minutes = snapMinutes(offsetToMinutes(event.clientY - rect.top), QUICK_ADD_STEP_MIN, 'floor')
    onEmptyClick(day, minutesToTime(Math.max(GRID_START_MIN, Math.min(GRID_END_MIN - QUICK_ADD_STEP_MIN, minutes))))
  }

  const nowOffset = minutesToOffset(timeToMinutes(now.time))
  const colWidth = 100 / days.length

  return (
    <div
      ref={scrollRef}
      data-testid="time-grid"
      className="relative h-[calc(100dvh-24rem)] min-h-[320px] overflow-y-auto overscroll-contain rounded-card border border-line bg-card"
    >
      <div className="sticky top-0 z-20 flex border-b border-line bg-card">
        <div className="w-10 shrink-0" aria-hidden="true" />
        <div className="grid flex-1" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}>
          {days.map((day) => {
            const isToday = day === now.day
            const content = (
              <>
                <span className="text-[11px] font-medium uppercase text-muted-foreground">{weekdayAbbr(day)}</span>
                <span
                  className={cn(
                    'flex size-7 items-center justify-center rounded-full font-display text-[15px] font-bold',
                    isToday && 'bg-primary text-primary-foreground',
                  )}
                >
                  {dayOfMonth(day)}
                </span>
              </>
            )
            const classes = cn('flex flex-col items-center gap-0.5 py-1.5', isToday && 'bg-accent-light/60')
            return onSelectDay ? (
              <button
                key={day}
                type="button"
                aria-label={`${dayLabel(day)}${isToday ? ' (dzisiaj)' : ''}`}
                aria-current={isToday ? 'date' : undefined}
                onClick={() => onSelectDay(day)}
                className={cn(classes, 'min-h-11 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50')}
              >
                {content}
              </button>
            ) : (
              <div key={day} aria-current={isToday ? 'date' : undefined} className={classes}>
                {content}
              </div>
            )
          })}
        </div>
      </div>

      <div className="flex" style={{ height: GRID_HEIGHT }}>
        <div className="relative w-10 shrink-0" aria-hidden="true">
          {HOURS.map((hour) => (
            <span
              key={hour}
              className="absolute right-1 text-[10px] leading-none text-muted-foreground"
              style={{ top: (hour - GRID_START_HOUR) * HOUR_HEIGHT + 3 }}
            >
              {String(hour).padStart(2, '0')}:00
            </span>
          ))}
        </div>
        <div ref={bodyRef} className="relative grid flex-1" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}>
          {days.map((day, dayIndex) => (
            <div
              key={day}
              data-testid="calendar-column"
              data-day={day}
              onClick={emptyClick(day)}
              className={cn('relative border-l border-line', day === now.day && 'bg-accent-light/40')}
              style={{ backgroundImage: LINE_BACKGROUND }}
            >
              {columns[dayIndex]?.map((block) => {
                const task = block.task
                return (
                  <EventBlock
                    key={task.id}
                    task={task}
                    tone={toneFor(task.tagIds, tags, task.status === 'done')}
                    tags={tags}
                    startMin={timeToMinutes(task.startTime ?? '00:00')}
                    endMin={taskInterval(task).end}
                    compact={compact}
                    dragging={drag?.id === task.id}
                    style={{
                      top: block.top,
                      height: block.height,
                      left: `calc(${(block.column / block.columns) * 100}% + 1px)`,
                      width: `calc(${100 / block.columns}% - 2px)`,
                    }}
                    onOpen={() => {
                      if (!shouldIgnoreClick()) onOpenTask(task)
                    }}
                    onPointerDown={(event) => onBlockPointerDown(event, { id: task.id, dayIndex, startMin: block.startMin })}
                  />
                )
              })}
              {dayIndex === todayIndex && nowOffset >= 0 && nowOffset <= GRID_HEIGHT ? (
                <div data-testid="now-line" aria-hidden="true" className="pointer-events-none absolute inset-x-0 z-10 h-0.5 bg-destructive" style={{ top: nowOffset }}>
                  <span className="absolute -left-1 -top-[3px] size-2 rounded-full bg-destructive" />
                </div>
              ) : null}
            </div>
          ))}
          {drag && dragged ? (
            <div
              data-testid="drag-ghost"
              aria-hidden="true"
              className="pointer-events-none absolute z-30 rounded-md border-2 border-primary bg-card/90 px-1 text-[11px] font-semibold shadow-lg"
              style={{
                top: minutesToOffset(drag.startMin),
                height: Math.max(24, (taskInterval(dragged).end - taskInterval(dragged).start) * (HOUR_HEIGHT / 60)),
                left: `${drag.dayIndex * colWidth}%`,
                width: `${colWidth}%`,
              }}
            >
              {minutesToTime(clampStart(drag.startMin))}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}
