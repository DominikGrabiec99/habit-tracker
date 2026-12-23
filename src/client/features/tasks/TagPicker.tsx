import { Plus } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/client/components/atoms/Button'
import { Icon } from '@/client/components/atoms/Icon'
import { Input } from '@/client/components/atoms/Input'
import { HABIT_COLOR_SWATCHES } from '@/client/features/habits/catalog'
import { isApiError } from '@/client/lib/api'
import { cn } from '@/client/lib/utils'
import type { HabitColorKey } from '@/shared/habits'
import type { TagDto } from '@/shared/schemas/tasks'
import { MAX_TAGS_PER_TASK, TAG_COLORS, TAG_NAME_MAX } from '@/shared/tasks'
import { useCreateTag } from './hooks'

export interface TagPickerProps {
  tags: TagDto[]
  selected: number[]
  onChange: (ids: number[]) => void
  error?: string
}

export function TagPicker({ tags, selected, onChange, error }: TagPickerProps) {
  const create = useCreateTag()
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [color, setColor] = useState<HabitColorKey>('blue')
  const [createError, setCreateError] = useState<string | null>(null)

  const toggle = (id: number) => onChange(selected.includes(id) ? selected.filter((t) => t !== id) : [...selected, id])

  const add = () => {
    if (create.isPending) return
    create.mutate(
      { name, color },
      {
        onSuccess: ({ tag }) => {
          if (selected.length < MAX_TAGS_PER_TASK) onChange([...selected, tag.id])
          setName('')
          setAdding(false)
          setCreateError(null)
        },
        onError: (e) => setCreateError(isApiError(e) ? (e.isNetwork ? 'Brak połączenia z internetem.' : e.message) : 'Nie udało się dodać tagu.'),
      },
    )
  }

  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className="mb-1.5 text-sm font-medium">Tagi</legend>
      <div className="flex flex-wrap gap-2">
        {tags.map((tag) => {
          const on = selected.includes(tag.id)
          return (
            <button
              key={tag.id}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(tag.id)}
              className={cn(
                'inline-flex min-h-11 items-center gap-2 rounded-full border px-3.5 text-[15px] outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
                on ? 'border-primary bg-secondary font-semibold text-secondary-foreground' : 'border-border bg-card text-foreground hover:bg-muted',
              )}
            >
              <span
                aria-hidden="true"
                className="size-2.5 rounded-full"
                style={{ backgroundColor: HABIT_COLOR_SWATCHES[tag.color as HabitColorKey]?.color ?? '#5C5F63' }}
              />
              {tag.name}
            </button>
          )
        })}
        {adding ? null : (
          <Button variant="outline" className="rounded-full" onClick={() => setAdding(true)}>
            <Icon icon={Plus} size={16} />
            Nowy tag
          </Button>
        )}
      </div>
      {adding ? (
        <div className="flex flex-col gap-2 rounded-ctl border border-line bg-card p-3">
          <Input
            aria-label="Nazwa nowego tagu"
            placeholder="Nazwa tagu"
            maxLength={TAG_NAME_MAX}
            autoComplete="off"
            value={name}
            onChange={(e) => {
              setName(e.target.value)
              setCreateError(null)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                add()
              }
            }}
          />
          <div role="group" aria-label="Kolor tagu" className="flex flex-wrap gap-1">
            {TAG_COLORS.map((key) => (
              <button
                key={key}
                type="button"
                aria-label={HABIT_COLOR_SWATCHES[key].label}
                aria-pressed={color === key}
                onClick={() => setColor(key)}
                className={cn(
                  'flex size-11 items-center justify-center rounded-full border-2 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
                  color === key ? 'border-foreground' : 'border-transparent',
                )}
              >
                <span className="size-6 rounded-full" style={{ backgroundColor: HABIT_COLOR_SWATCHES[key].color }} />
              </button>
            ))}
          </div>
          {createError ? (
            <p role="alert" className="text-sm text-destructive">
              {createError}
            </p>
          ) : null}
          <div className="flex gap-2">
            <Button onClick={add} loading={create.isPending} loadingText="Dodawanie…">
              Dodaj tag
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setAdding(false)
                setCreateError(null)
              }}
            >
              Anuluj
            </Button>
          </div>
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </fieldset>
  )
}
