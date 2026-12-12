import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/client/components/atoms/Button'
import { Checkbox } from '@/client/components/atoms/Checkbox'
import { Icon } from '@/client/components/atoms/Icon'
import { Input } from '@/client/components/atoms/Input'
import { isApiError } from '@/client/lib/api'
import { saveErrorMessage } from '@/client/lib/messages'
import { cn } from '@/client/lib/utils'
import type { SubtaskDto } from '@/shared/schemas/tasks'
import { MAX_SUBTASKS } from '@/shared/tasks'
import { useAddSubtask, useDeleteSubtask, useSubtaskStatusMutation } from './hooks'

function SubtaskRow({ parentId, subtask }: { parentId: number; subtask: SubtaskDto }) {
  const status = useSubtaskStatusMutation(parentId, subtask.id)
  const remove = useDeleteSubtask()
  const done = subtask.status === 'done'
  return (
    <li className="flex min-h-11 items-center gap-3">
      <Checkbox
        className="size-5 after:-inset-3"
        checked={done}
        onCheckedChange={(c) => status.mutate({ status: c === true ? 'done' : 'todo' })}
        aria-label={`${done ? 'Oznacz jako niezrobione' : 'Oznacz jako zrobione'}: ${subtask.title}`}
      />
      <span className={cn('min-w-0 flex-1 text-[15px] break-words', done && 'text-muted-foreground line-through')}>{subtask.title}</span>
      <button
        type="button"
        aria-label={`Usuń podzadanie: ${subtask.title}`}
        disabled={remove.isPending}
        onClick={() => remove.mutate(subtask.id)}
        className="flex size-11 shrink-0 items-center justify-center rounded-ctl text-muted-foreground outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-60"
      >
        <Icon icon={Trash2} size={18} />
      </button>
    </li>
  )
}

/** Podzadania zadania: odhaczanie, usuwanie i dodawanie (zapis od razu, bez przycisku „Zapisz zmiany”). */
export function SubtaskList({ parentId, subtasks }: { parentId: number; subtasks: SubtaskDto[] }) {
  const add = useAddSubtask(parentId)
  const [title, setTitle] = useState('')
  const [error, setError] = useState<string | null>(null)
  const full = subtasks.length >= MAX_SUBTASKS

  const submit = () => {
    const value = title.trim()
    if (!value || add.isPending || full) return
    add.mutate(value, {
      onSuccess: () => {
        setTitle('')
        setError(null)
      },
      onError: (e) => {
        if (isApiError(e) && e.status === 400) setError(e.message)
        else toast.error(saveErrorMessage(e))
      },
    })
  }

  return (
    <fieldset className="flex min-w-0 flex-col gap-1">
      <legend className="mb-1.5 text-sm font-medium">Podzadania</legend>
      {subtasks.length > 0 ? (
        <ul aria-label="Lista podzadań" className="flex flex-col">
          {subtasks.map((s) => (
            <SubtaskRow key={s.id} parentId={parentId} subtask={s} />
          ))}
        </ul>
      ) : null}
      <div className="flex items-center gap-2">
        <Input
          aria-label="Dodaj podzadanie"
          placeholder="Dodaj podzadanie"
          maxLength={200}
          autoComplete="off"
          value={title}
          disabled={full}
          aria-invalid={error ? true : undefined}
          onChange={(e) => {
            setTitle(e.target.value)
            setError(null)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              submit()
            }
          }}
        />
        <Button variant="outline" size="icon" aria-label="Dodaj podzadanie do listy" disabled={!title.trim() || full} loading={add.isPending} onClick={submit}>
          <Icon icon={Plus} size={18} />
        </Button>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {full ? <p className="text-sm text-muted-foreground">Osiągnięto limit {MAX_SUBTASKS} podzadań.</p> : null}
    </fieldset>
  )
}
