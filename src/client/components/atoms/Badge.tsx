import { Slot } from 'radix-ui'
import type { ComponentProps } from 'react'
import { cn } from '@/client/lib/utils'
import { badgeVariants, type BadgeVariantProps } from './badgeVariants'

export function Badge({
  className,
  variant,
  asChild = false,
  ...props
}: ComponentProps<'span'> & BadgeVariantProps & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : 'span'
  return <Comp className={cn(badgeVariants({ variant }), className)} {...props} />
}
