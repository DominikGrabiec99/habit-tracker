import { X } from 'lucide-react'
import { useId, type ComponentProps, type ReactNode } from 'react'
import { Button } from '@/client/components/atoms/Button'
import { Icon } from '@/client/components/atoms/Icon'
import { Input } from '@/client/components/atoms/Input'
import { Label } from '@/client/components/atoms/Label'
import { cn } from '@/client/lib/utils'

export interface FormFieldProps extends Omit<ComponentProps<'input'>, 'children'> {
  label: string
  error?: string
  hint?: string
  /** Element po prawej stronie pola (np. przycisk „Pokaż hasło”). */
  trailing?: ReactNode
  /** Przycisk „wyczyść” obok pola, widoczny, gdy pole ma wartość (natywne pickery iOS nie pozwalają opróżnić daty/godziny). */
  onClear?: () => void
  clearLabel?: string
}

/** Label + Input + podpowiedź + błąd, połączone przez aria-describedby. */
export function FormField({ label, error, hint, trailing, onClear, clearLabel = 'Wyczyść', id, className, ...rest }: FormFieldProps) {
  const autoId = useId()
  const inputId = id ?? autoId
  const hintId = `${inputId}-hint`
  const errorId = `${inputId}-error`
  const describedBy = [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(' ') || undefined
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={inputId}>{label}</Label>
      <div className="flex items-center gap-1">
      <div className="relative min-w-0 flex-1">
        <Input
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(trailing && 'pr-24', className)}
          {...rest}
        />
        {trailing ? <div className="absolute inset-y-0 right-1 flex items-center">{trailing}</div> : null}
      </div>
        {onClear && rest.value ? (
          <Button variant="ghost" size="icon" aria-label={clearLabel} disabled={rest.disabled} onClick={onClear}>
            <Icon icon={X} />
          </Button>
        ) : null}
      </div>
      {error ? (
        <p id={errorId} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {hint ? (
        <p id={hintId} className="text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  )
}
