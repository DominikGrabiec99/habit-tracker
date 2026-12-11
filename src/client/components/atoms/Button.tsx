import { LoaderCircle } from 'lucide-react'
import { Slot } from 'radix-ui'
import type { ComponentProps } from 'react'
import { cn } from '@/client/lib/utils'
import { buttonVariants, type ButtonVariantProps } from './buttonVariants'

export interface ButtonProps extends ComponentProps<'button'>, ButtonVariantProps {
  asChild?: boolean
  loading?: boolean
  /** Tekst widoczny w trakcie ładowania (np. „Logowanie…”). */
  loadingText?: string
}

export function Button({
  className,
  variant,
  size,
  asChild = false,
  loading = false,
  loadingText,
  disabled,
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  const classes = cn(buttonVariants({ variant, size }), className)
  if (asChild) {
    return (
      <Slot.Root className={classes} {...rest}>
        {children}
      </Slot.Root>
    )
  }
  return (
    <button type={type} disabled={disabled || loading} aria-busy={loading || undefined} className={classes} {...rest}>
      {loading ? (
        <>
          <LoaderCircle aria-hidden="true" focusable="false" size={16} strokeWidth={2} className="animate-spin" />
          {loadingText ?? children}
        </>
      ) : (
        children
      )}
    </button>
  )
}
