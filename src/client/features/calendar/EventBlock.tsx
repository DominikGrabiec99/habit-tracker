import type { CSSProperties } from 'react'
import { cn } from '@/client/lib/utils'
import type { TagDto, TaskDto } from '@/shared/schemas/tasks'
import { TagChip } from '@/client/features/tasks/TagChip'
import type { BlockTone } from './colors'
import { minutesToTime } from './layout'

export interface EventBlockProps {
  task: TaskDto
  tone: BlockTone
  tags: TagDto[]
  startMin: number
  endMin: number
  style: CSSProperties
  /** Wąskie kolumny tygodnia: tylko skrócony tytuł. */
  compact: boolean
  dragging: boolean
  onOpen: () => void
  onPointerDown: (event: React.PointerEvent) => void
}

/** Blok zadania na siatce: pełny tytuł w aria-label, tekst skracany (`truncate`). */
export function EventBlock({ task, tone, tags, startMin, endMin, style, compact, dragging, onOpen, onPointerDown }: EventBlockProps) {
  const done = task.status === 'done'
  const range = `${minutesToTime(startMin)}–${minutesToTime(endMin)}`
  const taskTags = task.tagIds.map((id) => tags.find((t) => t.id === id)).filter((t): t is TagDto => t !== undefined)
  return (
    <button
      type="button"
      data-testid="calendar-block"
      data-task-id={task.id}
      aria-label={`${task.title}, ${range}${done ? ', zrobione' : ''}`}
      onClick={onOpen}
      onPointerDown={onPointerDown}
      onContextMenu={(e) => e.preventDefault()}
      style={{ ...style, backgroundColor: tone.background, color: tone.color, borderLeftColor: tone.accent }}
      className={cn(
        'absolute z-10 overflow-hidden rounded-md border-l-[3px] text-left leading-tight outline-none select-none [-webkit-touch-callout:none] focus-visible:ring-[3px] focus-visible:ring-ring/50',
        compact ? 'px-0.5 py-0.5 text-[10px]' : 'px-2 py-1 text-[13px]',
        done && 'line-through',
        dragging && 'opacity-40',
      )}
    >
      <span className="block truncate font-semibold">{task.title}</span>
      {!compact ? <span className="block truncate text-xs">{range}</span> : null}
      {!compact && taskTags.length > 0 ? (
        <span className="mt-0.5 flex flex-wrap gap-x-2">
          {taskTags.map((tag) => (
            <TagChip key={tag.id} tag={tag} />
          ))}
        </span>
      ) : null}
    </button>
  )
}
