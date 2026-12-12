import { useInfiniteQuery } from '@tanstack/react-query'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/client/components/atoms/Button'
import { Icon } from '@/client/components/atoms/Icon'
import { Skeleton } from '@/client/components/atoms/Skeleton'
import type { TagDto, TaskDto } from '@/shared/schemas/tasks'
import { tasksDoneQueryOptions } from './queries'
import { TaskList } from './TaskList'

/** Zwinięta sekcja „Zrobione” z paginacją kursorem; ładuje dane dopiero po rozwinięciu. */
export function DoneTasks({ tagId, tags, onOpen }: { tagId: number | null; tags: TagDto[]; onOpen: (task: TaskDto) => void }) {
  const [open, setOpen] = useState(false)
  const query = useInfiniteQuery({ ...tasksDoneQueryOptions(tagId), enabled: open })
  const items = query.data?.pages.flatMap((p) => p.items) ?? []

  return (
    <section aria-labelledby="done-tasks-title" className="flex flex-col gap-2">
      <h2 id="done-tasks-title" className="font-display text-lg font-semibold">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="flex min-h-11 w-full items-center justify-between rounded-ctl text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          {open ? 'Zrobione' : 'Pokaż zrobione'}
          <Icon icon={open ? ChevronUp : ChevronDown} size={18} className="text-muted-foreground" />
        </button>
      </h2>
      {open ? (
        query.isPending ? (
          <div role="status" aria-label="Wczytywanie zrobionych zadań" className="flex flex-col gap-2">
            <Skeleton className="h-14 w-full rounded-card" />
            <Skeleton className="h-14 w-full rounded-card" />
          </div>
        ) : query.isError && items.length === 0 ? (
          <div role="alert" className="flex flex-col items-start gap-2 rounded-card border border-destructive/30 bg-warning-bg p-4">
            <p className="text-[15px]">Nie udało się wczytać zrobionych zadań.</p>
            <Button variant="outline" onClick={() => void query.refetch()} loading={query.isFetching} loadingText="Ponawianie…">
              Spróbuj ponownie
            </Button>
          </div>
        ) : items.length === 0 ? (
          <p className="rounded-card border border-line bg-card p-4 text-[15px] text-muted-foreground">Nie masz jeszcze zrobionych zadań.</p>
        ) : (
          <>
            <TaskList tasks={items} tags={tags} onOpen={onOpen} showDate aria-label="Zrobione zadania" />
            {query.hasNextPage ? (
              <Button variant="outline" onClick={() => void query.fetchNextPage()} loading={query.isFetchingNextPage} loadingText="Wczytywanie…">
                Pokaż więcej
              </Button>
            ) : null}
            {query.isError ? <p role="alert" className="text-sm text-destructive">Nie udało się wczytać kolejnych zadań.</p> : null}
          </>
        )
      ) : null}
    </section>
  )
}
