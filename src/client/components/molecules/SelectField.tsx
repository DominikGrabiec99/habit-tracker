import { useId, type ComponentProps } from 'react'
import { Label } from '@/client/components/atoms/Label'
import { cn } from '@/client/lib/utils'

export interface SelectFieldProps extends ComponentProps<'select'> {
  label: string
  error?: string
  hint?: string
}

/** Label + natywny `<select>` (stylowany jak Input) + podpowiedź + błąd. Opcje jako `children`. */
export function SelectField({ label, error, hint, id, className, children, ...rest }: SelectFieldProps) {
  const autoId = useId()
  const selectId = id ?? autoId
  const describedBy = [error ? `${selectId}-error` : null, hint ? `${selectId}-hint` : null].filter(Boolean).join(' ') || undefined
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={selectId}>{label}</Label>
      <select
        id={selectId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={cn(
          'h-[52px] w-full rounded-ctl border border-input bg-card px-3.5 text-base text-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-destructive',
          className,
        )}
        {...rest}
      >
        {children}
      </select>
      {error ? (
        <p id={`${selectId}-error`} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {hint ? (
        <p id={`${selectId}-hint`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  )
}
