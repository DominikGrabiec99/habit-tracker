import { Slot } from 'radix-ui'
import type { ComponentProps } from 'react'
import { cn } from '@/client/lib/utils'

export function Card({ className, asChild = false, ...props }: ComponentProps<'div'> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : 'div'
  return <Comp className={cn('flex flex-col gap-3 rounded-card border border-line bg-card p-4 text-card-foreground', className)} {...props} />
}

/** Domyślnie `h2` — nagłówek sekcji; zmień `asChild`/element, gdy poziom ma być inny. */
export function CardTitle({ className, ...props }: ComponentProps<'h2'>) {
  return <h2 className={cn('font-display text-lg font-semibold', className)} {...props} />
}

export function CardDescription({ className, ...props }: ComponentProps<'p'>) {
  return <p className={cn('text-[15px] text-muted-foreground', className)} {...props} />
}
