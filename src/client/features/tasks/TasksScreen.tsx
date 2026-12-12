import { useQuery } from '@tanstack/react-query'
import { ListTodo, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button } from '@/client/components/atoms/Button'
import { Icon } from '@/client/components/atoms/Icon'
import { EmptyState } from '@/client/components/organisms/EmptyState'
import { ErrorState } from '@/client/components/organisms/ErrorState'
import { OfflineNotice } from '@/client/components/organisms/OfflineNotice'
import { ScreenHeader } from '@/client/components/organisms/ScreenHeader'
import { isApiError } from '@/client/lib/api'
import { useCurrentDay } from '@/client/features/today/useCurrentDay'
import { useOnline } from '@/client/lib/useOnline'
import { AddTaskFlow } from './AddTaskFlow'
import { DoneTasks } from './DoneTasks'
import { groupTasks } from './group'
import { tasksOpenQueryOptions } from './queries'
import { TagFilter } from './TagFilter'
import { TaskList } from './TaskList'
import { TaskSheet } from './TaskSheet'
import { TasksSkeleton } from './TasksSkeleton'
import { OPEN_TASKS_LIMIT } from '@/shared/tasks'

export function TasksScreen() {
  const currentDay = useCurrentDay()
  const online = useOnline()
  const query = useQuery(tasksOpenQueryOptions)
  const [tagId, setTagId] = useState<number | null>(null)
  const [addOpen, setAddOpen] = useState(false)
  const [openId, setOpenId] = useState<number | null>(null)

  const data = query.data
  const today = data?.today ?? currentDay
  const tags = data?.tags ?? []
  const selectedTag = tags.find((t) => t.id === tagId) ?? null
  const filtered = useMemo(
    () => (data ? data.items.filter((t) => selectedTag === null || t.tagIds.includes(selectedTag.id)) : []),
    [data, selectedTag],
  )
  const sections = useMemo(() => groupTasks(filtered, today), [filtered, today])

  const offline = !online || query.fetchStatus === 'paused' || (query.isError && isApiError(query.error) && query.error.isNetwork)

  let body
  if (!data && offline) {
    body = <ErrorState message="Brak połączenia z internetem." onRetry={() => void query.refetch()} retrying={query.isFetching} />
  } else if (query.isPending) {
    body = <TasksSkeleton />
  } else if (!data) {
    body = <ErrorState message="Nie udało się wczytać zadań." onRetry={() => void query.refetch()} retrying={query.isFetching} />
  } else {
    body = (
      <div className="flex flex-col gap-5">
        {offline ? <OfflineNotice /> : null}
        <TagFilter tags={tags} selected={selectedTag?.id ?? null} onSelect={setTagId} />
        {data.items.length === 0 ? (
          <EmptyState
            title="Nie masz zadań"
            description="Dodaj pierwsze zadanie — z terminem albo bez."
            icon={<Icon icon={ListTodo} size={24} />}
            action={<Button onClick={() => setAddOpen(true)}>Dodaj zadanie</Button>}
          />
        ) : filtered.length === 0 ? (
          <EmptyState title={`Brak zadań z tagiem ${selectedTag?.name ?? ''}`} description="Wybierz inny tag albo pokaż wszystkie zadania." action={<Button variant="outline" onClick={() => setTagId(null)}>Pokaż wszystkie</Button>} />
        ) : (
          sections.map((section) => (
            <section key={section.key} aria-labelledby={`tasks-section-${section.key}`} className="flex flex-col gap-2">
              <h2
                id={`tasks-section-${section.key}`}
                className={section.key === 'overdue' ? 'font-display text-lg font-semibold text-warning' : 'font-display text-lg font-semibold'}
              >
                {section.title}
              </h2>
              <TaskList
                tasks={section.items}
                tags={tags}
                onOpen={(t) => setOpenId(t.id)}
                showDate={section.key === 'overdue' || section.key === 'later'}
                undoToast
                aria-label={section.title}
              />
            </section>
          ))
        )}
        {data.truncated ? <p className="text-sm text-muted-foreground">Pokazano pierwsze {OPEN_TASKS_LIMIT} zadań.</p> : null}
        <DoneTasks tagId={selectedTag?.id ?? null} tags={tags} onOpen={(t) => setOpenId(t.id)} />
      </div>
    )
  }

  return (
    <>
      <ScreenHeader
        title="Zadania"
        action={
          <Button variant="dark" onClick={() => setAddOpen(true)}>
            <Icon icon={Plus} size={18} />
            Nowe zadanie
          </Button>
        }
      />
      {body}
      <AddTaskFlow open={addOpen} onOpenChange={setAddOpen} />
      <TaskSheet open={openId !== null} onOpenChange={(o) => !o && setOpenId(null)} taskId={openId ?? undefined} />
    </>
  )
}
