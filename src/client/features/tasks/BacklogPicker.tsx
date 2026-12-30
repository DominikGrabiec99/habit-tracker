import { useQuery } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/client/components/atoms/Badge'
import { Button } from '@/client/components/atoms/Button'
import { Checkbox } from '@/client/components/atoms/Checkbox'
import { Input } from '@/client/components/atoms/Input'
import { Skeleton } from '@/client/components/atoms/Skeleton'
import { ErrorState } from '@/client/components/organisms/ErrorState'
import { projectsListQueryOptions } from '@/client/features/projects/queries'
import { addDays, todayInWarsaw } from '@/client/lib/date'
import type { TagDto, TaskDto } from '@/shared/schemas/tasks'
import { SCHEDULE_MANY_LIMIT } from '@/shared/tasks'
import type { ScheduleManyVars } from './backlog'
import { formatSubtasks, formatTaskDate, formatTasks } from './format'
import { useScheduleMany } from './hooks'
import { tasksBacklogQueryOptions } from './queries'
import { TagChip } from './TagChip'

/** Od ilu pozycji pokazujemy pole „Szukaj…”. */
const SEARCH_FROM = 7

function dayPhrase(date: string): string {
  const today = todayInWarsaw()
  if (date === today) return 'dziś'
  return date === addDays(today, 1) ? 'jutro' : formatTaskDate(date)
}

/**
 * Sekcja „Z listy bez daty” w arkuszu dodawania: wielokrotny wybór i zaplanowanie na `date`.
 * Po dodaniu arkusz się zamyka (toast z „Cofnij”), chyba że w formularzu jest wpisany tytuł (`keepOpen`) —
 * wtedy potwierdzenie i „Cofnij” są w sekcji, bo toast pod modalnym arkuszem nie przyjmuje dotknięć.
 */
export function BacklogPicker({ date, keepOpen, onClose }: { date: string; keepOpen: boolean; onClose: () => void }) {
  const headingId = useId()
  const backlog = useQuery(tasksBacklogQueryOptions)
  const projects = useQuery(projectsListQueryOptions)
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set())
  const [search, setSearch] = useState('')
  const [added, setAdded] = useState<{ text: string; undo: () => void } | null>(null)

  const schedule = useScheduleMany((result: ScheduleManyVars, undo) => {
    const count = result.tasks.length
    const text = count > 0 ? `Dodano ${formatTasks(count)} na ${dayPhrase(result.date ?? date)}` : 'Te zadania są już zaplanowane'
    const action = count > 0 ? { action: { label: 'Cofnij', onClick: undo } } : {}
    if (keepOpen) setAdded(count > 0 ? { text, undo } : null)
    if (!keepOpen || count === 0) toast.success(text, action)
  })

  const items = backlog.data?.items ?? []
  const tags = backlog.data?.tags ?? []
  const chosen = items.filter((t) => selected.has(t.id))
  const needle = search.trim().toLocaleLowerCase('pl')
  const searchable = items.length >= SEARCH_FROM
  const visible = searchable && needle ? items.filter((t) => t.title.toLocaleLowerCase('pl').includes(needle)) : items
  const full = chosen.length >= SCHEDULE_MANY_LIMIT

  const toggle = (id: number, checked: boolean) =>
    setSelected((previous) => {
      const next = new Set(previous)
      if (checked) next.add(id)
      else next.delete(id)
      return next
    })

  const confirm = () => {
    setSelected(new Set())
    setAdded(null)
    schedule.mutate({ tasks: chosen, date })
    if (!keepOpen) onClose()
  }

  let body
  if (!backlog.data) {
    body =
      backlog.isError || backlog.fetchStatus === 'paused' ? (
        <ErrorState
          message={backlog.fetchStatus === 'paused' ? 'Brak połączenia z internetem.' : 'Nie udało się wczytać listy.'}
          onRetry={() => void backlog.refetch()}
          retrying={backlog.isFetching && backlog.fetchStatus !== 'paused'}
        />
      ) : (
        <div role="status" aria-label="Wczytywanie zadań bez daty" className="flex flex-col gap-2">
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full" />
        </div>
      )
  } else if (items.length === 0) {
    body = <p className="text-sm text-muted-foreground">Zadania dodane jako „Bez daty” pojawią się tutaj do wybrania.</p>
  } else {
    body = (
      <>
        {searchable ? (
          <Input type="search" aria-label="Szukaj na liście bez daty" placeholder="Szukaj…" value={search} onChange={(e) => setSearch(e.target.value)} />
        ) : null}
        {visible.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nic nie pasuje do wyszukiwania.</p>
        ) : (
          <ul aria-labelledby={headingId} className="rounded-card border border-border bg-card">
            {visible.map((task) => (
              <BacklogRow
                key={task.id}
                task={task}
                tags={tags}
                project={projects.data?.items.find((p) => p.id === task.projectId)?.name}
                checked={selected.has(task.id)}
                disabled={full && !selected.has(task.id)}
                onCheckedChange={(checked) => toggle(task.id, checked)}
              />
            ))}
          </ul>
        )}
        {backlog.data.truncated ? <p className="text-sm text-muted-foreground">Pokazano pierwsze {items.length} zadań.</p> : null}
        {full ? <p className="text-sm text-muted-foreground">Naraz można dodać najwyżej {SCHEDULE_MANY_LIMIT} zadań.</p> : null}
        <div className="sticky bottom-0 bg-popover py-1">
          <Button size="lg" className="w-full" disabled={chosen.length === 0} onClick={confirm}>
            Dodaj na {dayPhrase(date)}
            {chosen.length > 0 ? ` (${chosen.length})` : ''}
          </Button>
        </div>
      </>
    )
  }

  return (
    <section aria-labelledby={headingId} className="flex min-w-0 flex-col gap-3 border-t border-line pt-4">
      <h3 id={headingId} className="font-display text-base font-semibold">
        Z listy bez daty
      </h3>
      {added ? (
        <div role="status" className="flex items-center justify-between gap-3">
          <p className="text-sm">{added.text}</p>
          <Button
            variant="ghost"
            onClick={() => {
              added.undo()
              setAdded(null)
            }}
          >
            Cofnij
          </Button>
        </div>
      ) : null}
      {body}
    </section>
  )
}

function BacklogRow({
  task,
  tags,
  project,
  checked,
  disabled,
  onCheckedChange,
}: {
  task: TaskDto
  tags: TagDto[]
  project: string | undefined
  checked: boolean
  disabled: boolean
  onCheckedChange: (checked: boolean) => void
}) {
  const taskTags = tags.filter((tag) => task.tagIds.includes(tag.id))
  const hasMeta = task.priority === 'high' || taskTags.length > 0 || project || task.subtaskCount.total > 0
  return (
    <li className="border-b border-line last:border-b-0">
      <label className="flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2">
        <Checkbox
          checked={checked}
          disabled={disabled}
          onCheckedChange={(c) => onCheckedChange(c === true)}
          aria-label={`Wybierz: ${task.title}`}
        />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="line-clamp-2 text-[15px] font-medium break-words">{task.title}</span>
          {hasMeta ? (
            <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
              {task.priority === 'high' ? <Badge variant="warning">Pilne</Badge> : null}
              {taskTags.map((tag) => (
                <TagChip key={tag.id} tag={tag} />
              ))}
              {project ? <span className="max-w-full truncate">{project}</span> : null}
              {task.subtaskCount.total > 0 ? <span>{formatSubtasks(task.subtaskCount.total)}</span> : null}
            </span>
          ) : null}
        </span>
      </label>
    </li>
  )
}
