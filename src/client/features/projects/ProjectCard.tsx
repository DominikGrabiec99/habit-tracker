import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { Badge } from '@/client/components/atoms/Badge'
import { Icon } from '@/client/components/atoms/Icon'
import { Progress } from '@/client/components/atoms/Progress'
import type { ProjectDto } from '@/shared/schemas/projects'
import { formatDue, formatProjectCounts, PROJECT_STATUS_LABELS } from './format'

/** Karta projektu na liście: nazwa, status, termin, pasek postępu (zrobione / wszystkie zadania). */
export function ProjectCard({ project }: { project: ProjectDto }) {
  const due = formatDue(project.dueDate)
  return (
    <li>
      <Link
        to="/projects/$projectId"
        params={{ projectId: String(project.id) }}
        className="flex min-h-11 flex-col gap-2.5 rounded-card border border-line bg-card p-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <span className="flex items-start justify-between gap-2">
          <span className="min-w-0 text-base font-semibold break-words">{project.name}</span>
          <span className="flex shrink-0 items-center gap-1 text-[15px] font-semibold text-accent-dark tabular-nums">
            {project.progress}%
            <Icon icon={ChevronRight} className="text-muted-foreground" />
          </span>
        </span>
        <Progress value={project.progress} aria-label={`Postęp projektu: ${project.name}`} className="h-2" />
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
          <Badge variant={project.status === 'active' ? 'secondary' : 'outline'}>{PROJECT_STATUS_LABELS[project.status]}</Badge>
          <span>{formatProjectCounts(project)}</span>
          {project.milestonesTotal > 0 ? <span>Kamienie: {project.milestonesDone}/{project.milestonesTotal}</span> : null}
          {due ? <span>{due}</span> : null}
        </span>
      </Link>
    </li>
  )
}

