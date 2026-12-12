import { cn } from '@/client/lib/utils'
import type { TagDto } from '@/shared/schemas/tasks'
import { TagChip } from './TagChip'

/** Poziomy rząd chipów: „Wszystkie” + tagi. */
export function TagFilter({ tags, selected, onSelect }: { tags: TagDto[]; selected: number | null; onSelect: (id: number | null) => void }) {
  if (tags.length === 0) return null
  const item = (active: boolean) =>
    cn(
      'inline-flex min-h-11 shrink-0 items-center rounded-full border px-3.5 text-[15px] outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
      active ? 'border-primary bg-secondary font-semibold text-secondary-foreground' : 'border-border bg-card text-foreground hover:bg-muted',
    )
  return (
    <div role="group" aria-label="Filtr tagów" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
      <button type="button" aria-pressed={selected === null} onClick={() => onSelect(null)} className={item(selected === null)}>
        Wszystkie
      </button>
      {tags.map((tag) => (
        <button key={tag.id} type="button" aria-pressed={selected === tag.id} onClick={() => onSelect(tag.id)} className={item(selected === tag.id)}>
          <TagChip tag={tag} />
        </button>
      ))}
    </div>
  )
}
