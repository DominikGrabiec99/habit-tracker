import { ToggleGroup as ToggleGroupPrimitive } from 'radix-ui'
import type { ComponentProps } from 'react'
import { cn } from '@/client/lib/utils'
import { toggleVariants } from './toggleVariants'

/** Grupa przełączników (shadcn toggle-group na Radix): `type="single"` albo `type="multiple"`. */
export function ToggleGroup({ className, ...props }: ComponentProps<typeof ToggleGroupPrimitive.Root>) {
  return (
    <ToggleGroupPrimitive.Root
      className={cn('flex w-full items-stretch overflow-hidden rounded-ctl border border-border bg-card', className)}
      {...props}
    />
  )
}

export function ToggleGroupItem({ className, ...props }: ComponentProps<typeof ToggleGroupPrimitive.Item>) {
  return (
    <ToggleGroupPrimitive.Item
      className={cn(toggleVariants(), 'border-l border-border first:border-l-0', className)}
      {...props}
    />
  )
}
