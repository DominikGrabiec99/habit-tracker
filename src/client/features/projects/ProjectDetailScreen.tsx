import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { Flag, ListTodo, Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import { Badge } from '@/client/components/atoms/Badge'
import { Button } from '@/client/components/atoms/Button'
import { Icon } from '@/client/components/atoms/Icon'
import { Progress } from '@/client/components/atoms/Progress'
import { Skeleton } from '@/client/components/atoms/Skeleton'
import { Card } from '@/client/components/molecules/Card'
import { EmptyState } from '@/client/components/organisms/EmptyState'
import { ErrorState } from '@/client/components/organisms/ErrorState'
import { OfflineNotice } from '@/client/components/organisms/OfflineNotice'
import { ScreenHeader } from '@/client/components/organisms/ScreenHeader'
import { TaskList } from '@/client/features/tasks/TaskList'
import { TaskSheet } from '@/client/features/tasks/TaskSheet'
import { useCurrentDay } from '@/client/features/today/useCurrentDay'
import { isApiError } from '@/client/lib/api'
import { useOnline } from '@/client/lib/useOnline'
import type { MilestoneDto } from '@/shared/schemas/projects'
import { formatDue, formatProjectCounts, PROJECT_STATUS_LABELS } from './format'
import { MilestoneList } from './MilestoneList'
import { MilestoneSheet } from './MilestoneSheet'
import { ProjectFormSheet } from './ProjectFormSheet'
import { projectDetailQueryOptions } from './queries'

function DetailSkeleton() {
  return (
    <div role="status" aria-label="Wczytywanie projektu" className="flex flex-col gap-4">
      <Skeleton className="h-[96px] w-full rounded-card" />
      <Skeleton className="h-[132px] w-full rounded-card" />
      <Skeleton className="h-[176px] w-full rounded-card" />
    </div>
  )
}

export function ProjectDetailScreen({ projectId }: { projectId: number }) {
  const today = useCurrentDay()
  const online = useOnline()
  const navigate = useNavigate()
  const query = useQuery(projectDetailQueryOptions(projectId))
  const [editOpen, setEditOpen] = useState(false)
  const [milestoneSheet, setMilestoneSheet] = useState<{ open: boolean; milestone?: MilestoneDto }>({ open: false })
  const [taskSheet, setTaskSheet] = useState<{ open: boolean; taskId?: number }>({ open: false })
  const data = query.data
  const offline = !online || query.fetchStatus === 'paused' || (query.isError && isApiError(query.error) && query.error.isNetwork)
  const notFound = query.isError && isApiError(query.error) && query.error.status === 404
  const project = data?.project

  let body
  if (notFound) {
    body = (
      <EmptyState
        title="Nie znaleziono projektu"
        description="Projekt został usunięty albo adres jest nieprawidłowy."
        action={
          <Button asChild>
            <Link to="/projects">Wróć do projektów</Link>
          </Button>
        }
      />
    )
  } else if (!data && offline) {
    body = <ErrorState message="Brak połączenia z internetem." onRetry={() => void query.refetch()} retrying={query.isFetching} />
  } else if (query.isPending) {
    body = <DetailSkeleton />
  } else if (!data || !project) {
    body = <ErrorState message="Nie udało się wczytać projektu." onRetry={() => void query.refetch()} retrying={query.isFetching} />
  } else {
    const due = formatDue(project.dueDate)
    body = (
      <>
        {offline ? <OfflineNotice /> : null}
        <Card>
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <Badge variant={project.status === 'active' ? 'secondary' : 'outline'}>{PROJECT_STATUS_LABELS[project.status]}</Badge>
            {due ? <span>{due}</span> : null}
          </div>
          {project.description ? <p className="text-[15px] break-words whitespace-pre-line">{project.description}</p> : null}
          <div className="flex items-center gap-3">
            <Progress value={project.progress} aria-label="Postęp projektu" className="h-2" />
            <span className="text-[15px] font-semibold text-accent-dark tabular-nums">{project.progress}%</span>
          </div>
          <p className="text-sm text-muted-foreground">{formatProjectCounts(project)}</p>
        </Card>

        <section aria-labelledby="milestones-heading" className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 id="milestones-heading" className="font-display text-lg font-semibold">
              Kamienie milowe
            </h2>
            <Button variant="ghost" onClick={() => setMilestoneSheet({ open: true })}>
              <Icon icon={Plus} size={18} />
              Dodaj kamień milowy
            </Button>
          </div>
          {data.milestones.length > 0 ? (
            <MilestoneList
              projectId={project.id}
              milestones={data.milestones}
              today={today}
              onOpen={(milestone) => setMilestoneSheet({ open: true, milestone })}
            />
          ) : (
            <EmptyState
              title="Brak kamieni milowych"
              description="Podziel projekt na etapy z terminami i odhaczaj je po drodze."
              icon={<Icon icon={Flag} size={24} />}
            />
          )}
        </section>

        <section aria-labelledby="project-tasks-heading" className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 id="project-tasks-heading" className="font-display text-lg font-semibold">
              Zadania
            </h2>
            <Button variant="ghost" onClick={() => setTaskSheet({ open: true })}>
              <Icon icon={Plus} size={18} />
              Dodaj zadanie
            </Button>
          </div>
          {data.tasks.length > 0 ? (
            <TaskList
              tasks={data.tasks}
              tags={data.tags}
              showDate
              aria-label="Zadania projektu"
              onOpen={(task) => setTaskSheet({ open: true, taskId: task.id })}
            />
          ) : (
            <EmptyState
              title="Brak zadań w projekcie"
              description="Dodaj zadanie tutaj albo przypisz istniejące w jego formularzu (pole „Projekt”)."
              icon={<Icon icon={ListTodo} size={24} />}
            />
          )}
          {data.truncated ? <p className="text-sm text-muted-foreground">Pokazano pierwsze 200 zadań projektu.</p> : null}
        </section>
      </>
    )
  }

  return (
    <>
      <ScreenHeader
        title={project?.name ?? 'Projekt'}
        action={
          project ? (
            <Button size="icon" variant="outline" aria-label="Edytuj projekt" onClick={() => setEditOpen(true)}>
              <Icon icon={Pencil} size={20} />
            </Button>
          ) : undefined
        }
      />
      <div className="flex flex-col gap-4 pb-4">
        {body}
        <Button asChild variant="ghost" className="self-center">
          <Link to="/projects">Wróć do projektów</Link>
        </Button>
      </div>
      <ProjectFormSheet
        open={editOpen}
        onOpenChange={setEditOpen}
        project={project}
        onDeleted={() => void navigate({ to: '/projects', replace: true })}
      />
      <MilestoneSheet
        key={milestoneSheet.milestone?.id ?? 'new'}
        open={milestoneSheet.open}
        onOpenChange={(open) => setMilestoneSheet((s) => ({ ...s, open }))}
        projectId={projectId}
        milestone={milestoneSheet.milestone}
      />
      <TaskSheet
        open={taskSheet.open}
        onOpenChange={(open) => setTaskSheet((s) => ({ ...s, open }))}
        taskId={taskSheet.taskId}
        draft={{ projectId: String(projectId) }}
      />
    </>
  )
}
